import "server-only";
import { resolvedAccountRole, type Account } from "../auth/accounts";
import { loggedInAccount } from "../auth/sessions";
import { storage } from "../storage";
import { createEntitlementService } from "./engine";
import { EntitlementFailure } from "./policy";

export const entitlements = createEntitlementService(
  storage,
  async (id) => {
    const account = await storage.get<Account>(`user:${id}`);
    return account &&
      account.id === id &&
      !account.deletedAt &&
      !account.suspended
      ? { id: account.id, role: await resolvedAccountRole(account) }
      : null;
  },
  Date.now,
  async (id) => {
    const current = await loggedInAccount();
    return current?.id === id && current.role === "admin";
  },
);

/** Session roles have already been resolved by loggedInAccount. */
export function entitlementActor(account: Account) {
  if (!account.role)
    throw new EntitlementFailure(
      "role_forbidden",
      "A verified account role is required.",
      403,
    );
  return { id: account.id, role: account.role };
}
