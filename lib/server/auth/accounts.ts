import "server-only";
import { kvGet, kvSet } from "../storage";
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
};
export type PublicAccount = Omit<Account, "passwordHash" | "role" | "preferredExam" | "adminAudit"> & {
  role: AccountRole;
  preferredExam: ExamTrack | null;
};
export function publicAccount(account: Account, verifiedRole?: AccountRole): PublicAccount {
  const { passwordHash: _hash, role: _role, preferredExam: _exam, adminAudit: _audit, ...safe } = account;
  return {
    ...safe,
    role: verifiedRole ?? effectiveAccountRole(account.id, account.role, process.env.SAT_ADMIN_ACCOUNT_IDS),
    preferredExam: parseExamTrack(account.preferredExam),
  };
}
/** Always revalidate a stored admin grant; an account's mutable role field alone cannot confer admin. */
export async function resolvedAccountRole(account: Account): Promise<AccountRole> {
  const grant = await kvGet<unknown>(`admin-grant:${account.id}`);
  return effectiveAccountRole(account.id, account.role, process.env.SAT_ADMIN_ACCOUNT_IDS, grant);
}
/** Upgrade pre-role accounts in place. All existing scores and class records remain untouched. */
export async function ensureAccountRole(account: Account): Promise<Account> {
  if (account.role === "student" || account.role === "instructor")
    return account;
  const ids = (await kvGet<string[]>(`academy-index:${account.id}`)) ?? [];
  const rooms = await Promise.all(
    ids.map((id) => kvGet<{ teacherId: string }>(`academy-room:${id}`)),
  );
  const role = legacyRole(rooms.some((room) => room?.teacherId === account.id));
  const updated = { ...account, role };
  await kvSet(`user:${account.id}`, updated);
  return updated;
}
