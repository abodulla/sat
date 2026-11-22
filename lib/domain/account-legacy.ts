import type { AccountRole } from "../roles.ts";

/** Determine whether an old account still needs a role upgrade.
 * The returned next record is used only in an atomic compare-and-set.
 * An admin's newer role decision always wins over a stale login migration.
 */
export function upgradeLegacyAccountRole<T extends { role?: AccountRole }>(
  account: T | null,
  inferredRole: "student" | "instructor",
): { result: T; next?: T } {
  if (!account) throw new Error("This account no longer exists.");
  if (account.role === "student" || account.role === "instructor" ||
      account.role === "parent" || account.role === "center")
    return { result: account };
  // Old persisted "admin" flags have no authority; administrative grants
  // are resolved independently from trusted server-side records.
  const next = { ...account, role: inferredRole };
  return { result: next, next };
}
