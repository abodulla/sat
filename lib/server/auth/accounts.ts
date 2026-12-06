import "server-only";
import { kvGet, kvCompareAndSet } from "../storage";
import { retryAtomicUpdate } from "../../domain/atomic-update";
import { upgradeLegacyAccountRole } from "../../domain/account-legacy";
import { legacyRole, parseExamTrack, type AccountRole, type ExamTrack } from "../../roles";
import { effectiveAccountRole } from "../../domain/admin-access";
import type { AdminAuditEntry } from "../../domain/admin-audit";
export type Account = {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  createdAt: string;
  role?: AccountRole;
  preferredExam?: ExamTrack;
  adminAudit?: AdminAuditEntry[];
  /** Matches the currently issued admin grant; a revocation invalidates old grants. */
  adminGrantNonce?: string;
  /** Incremented on password reset to invalidate previously issued sessions. */
  sessionVersion?: number;
  /** New public registrations cannot sign in until their email is verified. */
  emailVerificationRequired?: boolean;
  emailVerifiedAt?: string;
  /** Deferred until email verification so unverified users cannot enter the staff queue. */
  requestedAccessRole?: "instructor";
};
export type PublicAccount = Omit<Account, "passwordHash" | "role" | "preferredExam" | "adminAudit" | "adminGrantNonce" | "sessionVersion" | "emailVerificationRequired" | "emailVerifiedAt" | "requestedAccessRole"> & {
  role: AccountRole;
  preferredExam: ExamTrack | null;
};
export function publicAccount(account: Account, verifiedRole?: AccountRole): PublicAccount {
  const { passwordHash: _hash, role: _role, preferredExam: _exam, adminAudit: _audit,
    adminGrantNonce: _grantNonce, sessionVersion: _sessionVersion,
    emailVerificationRequired: _verificationRequired, emailVerifiedAt: _verifiedAt,
    requestedAccessRole: _requestedAccessRole, ...safe } = account;
  return {
    ...safe,
    role: verifiedRole ?? effectiveAccountRole(account.id, account.role, process.env.SAT_ADMIN_ACCOUNT_IDS),
    preferredExam: parseExamTrack(account.preferredExam),
  };
}
/** Always revalidate a stored admin grant; an account's mutable role field alone cannot confer admin. */
export async function resolvedAccountRole(account: Account): Promise<AccountRole> {
  // Each new promotion writes a fresh, nonce-scoped grant. Concurrent
  // promotions cannot overwrite each other's proof; only the nonce stored
  // by the winning account CAS is used. Older accounts keep legacy keys.
  const grantKey = account.adminGrantNonce
    ? `admin-grant:${account.id}:${account.adminGrantNonce}`
    : `admin-grant:${account.id}`;
  const grant = await kvGet<unknown>(grantKey);
  return effectiveAccountRole(account.id, account.role,
    process.env.SAT_ADMIN_ACCOUNT_IDS, grant, account.adminGrantNonce);
}
/** Upgrade pre-role accounts in place. All existing scores and class records remain untouched. */
export async function ensureAccountRole(account: Account): Promise<Account> {
  if (account.role === "student" || account.role === "instructor" ||
      account.role === "parent" || account.role === "center")
    return account;
  const ids = (await kvGet<string[]>(`academy-index:${account.id}`)) ?? [];
  const rooms = await Promise.all(
    ids.map((id) => kvGet<{ teacherId: string }>(`academy-room:${id}`)),
  );
  const role = legacyRole(rooms.some((room) => room?.teacherId === account.id));
  // Re-read before each conditional write. An administrator may promote or
  // rename the account while a legacy sign-in is discovering owned rooms.
  // Never put an old account snapshot back over a newer change.
  return retryAtomicUpdate<Account,Account>(
    () => kvGet<Account>(`user:${account.id}`),
    current => upgradeLegacyAccountRole(current,role),
    (previous,next) => previous === null
      ? Promise.resolve(false)
      : kvCompareAndSet(`user:${account.id}`,previous,next),
  );
}
