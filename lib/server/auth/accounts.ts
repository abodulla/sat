import "server-only";
import { hashToken } from "./credentials";
import { kvGet, kvCompareAndSet } from "../storage";
import { retryAtomicUpdate } from "../../domain/atomic-update";
import { upgradeLegacyAccountRole } from "../../domain/account-legacy";
import { legacyRole, parseExamTrack, type AccountRole, type ExamTrack } from "../../roles";
import { effectiveAccountRole } from "../../domain/admin-access";
import type { AdminAuditEntry } from "../../domain/admin-audit";
import type { StaffAccessRequest } from "../../domain/staff-requests";
import { effectiveWorkspaceExperience, type WorkspaceExperience } from "../../domain/workspace-experience";
import type { WorkspaceAppearanceSnapshot } from "../../domain/workspace-appearance";
import { sessionSetup, type AccountSetup } from "../../domain/account-setup";
export type Account = {
  googleSubject?: string;
  setup?: AccountSetup;
  centerReview?:import("../../domain/center-review").CenterReview;
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  /** Administrator-approved practice timing. Never restored from student backups. */
  extendedPracticeTime?: boolean;
  createdAt: string;
  role?: AccountRole;
  preferredExam?: ExamTrack;
  workspaceExperience?: WorkspaceExperience;
  roleExperiences?:Partial<Record<Exclude<AccountRole,"student">,WorkspaceExperience>>;
  workspaceAppearance?: WorkspaceAppearanceSnapshot;
  adminAudit?: AdminAuditEntry[];
  staffDecisions?: {primaryOnly:boolean;event:import("../../domain/permissions").PermissionEvent}[];
  /** Matches the currently issued admin grant; a revocation invalidates old grants. */
  adminGrantNonce?: string;
  adminInvitation?: import("../admin-invitations").InternalInvitation;
  /** Incremented on password reset to invalidate previously issued sessions. */
  sessionVersion?: number;
  suspended?: boolean;
  deletedAt?:string;
  staffExpiresAt?: number;
  /** New public registrations cannot sign in until their email is verified. */
  emailVerificationRequired?: boolean;
  emailVerifiedAt?: string;
  /** Deferred until email verification so unverified users cannot enter the staff queue. */
  requestedAccessRole?: "instructor";
  /** Stored with the role so a staff decision and its access change commit together. */
  staffRequest?: StaffAccessRequest;
};
export type PublicAccount = Pick<Account, "id" | "email" | "name" | "createdAt"> & {
  role: AccountRole;
  preferredExam: ExamTrack | null;
};
export function publicAccount(account: Account, verifiedRole?: AccountRole): PublicAccount {
  const { id, email, name, createdAt } = account;
  return {
    id, email, name, createdAt,
    role: verifiedRole ?? effectiveAccountRole(account.id, account.role, process.env.SAT_ADMIN_ACCOUNT_IDS),
    preferredExam: parseExamTrack(account.preferredExam),
  };
}

/** The signed-in student's presentation preference is private to self-service APIs. */
export function publicSessionAccount(account: Account, verifiedRole?: AccountRole) {
  const user = publicAccount(account, verifiedRole);
  return {
    ...user,
    ...(account.setup ? { setup: sessionSetup(account.setup) } : {}),
    ...((user.role==="instructor" || user.role==="admin") && account.staffExpiresAt!==undefined
      ? {staffExpiresAt:account.staffExpiresAt,serverTime:Date.now()} : {}),
    googleLinked:Boolean(account.googleSubject),
    emailVerified:Boolean(account.emailVerifiedAt && !account.emailVerificationRequired),
    ...(user.role === "student"
      ? { workspaceExperience: effectiveWorkspaceExperience(account.workspaceExperience) }
      : {roleExperience:effectiveWorkspaceExperience(account.roleExperiences?.[user.role])}),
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
  // Expired staff return to their personal student workspace. Provisioned
  // operators still derive authority only from server configuration.
  if(account.staffExpiresAt!==undefined && !(account.staffExpiresAt>Date.now()))
    return effectiveAccountRole(account.id,"student",process.env.SAT_ADMIN_ACCOUNT_IDS);
  const grant = await kvGet<unknown>(grantKey);
  if(account.staffExpiresAt!==undefined && !(account.staffExpiresAt>Date.now()))
    return effectiveAccountRole(account.id,"student",process.env.SAT_ADMIN_ACCOUNT_IDS);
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

/** A reserved or retired address must never resolve to a different current mailbox. */
export async function accountForEmail(email: string) {
  const id = await kvGet<string>("email:" + hashToken(email));
  const account = id ? await kvGet<Account>("user:" + id) : null;
  return account && !account.deletedAt && account.email === email ? account : null;
}
