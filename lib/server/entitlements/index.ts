import "server-only";
import { resolvedAccountRole, type Account } from "../auth/accounts";
import { storage } from "../storage";
import { createEntitlementService } from "./engine";
import { EntitlementFailure } from "./policy";

export const entitlements = createEntitlementService(storage, async (id) => {
  const account = await storage.get<Account>(`user:${id}`);
  return account
    ? { id: account.id, role: await resolvedAccountRole(account) }
    : null;
});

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
