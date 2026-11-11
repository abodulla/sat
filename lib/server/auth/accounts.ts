import "server-only";
import { kvGet, kvSet } from "../storage";
import { legacyRole, type AccountRole } from "../../roles";
import { isProvisionedAdminId } from "../../domain/admin-access";
export type Account = {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  createdAt: string;
  role?: AccountRole;
};
export type PublicAccount = Omit<Account, "passwordHash"> & {
  role: AccountRole;
};
export function publicAccount(account: Account): PublicAccount {
  const { passwordHash: _hash, ...safe } = account;
  return {
    ...safe,
    role: isProvisionedAdminId(account.id,process.env.SAT_ADMIN_ACCOUNT_IDS)
      ? "admin" : account.role ?? "student",
  };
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
