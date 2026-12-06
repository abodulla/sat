/**
 * Administrative access is based on an authenticated, server-created account ID,
 * never on a client-supplied role, unverified email address, or invitation code.
 */
import type { AccountRole } from "../roles.ts";

/** Resolve permissions on every authenticated request, not just on page render.
 * Any legacy/stale 'admin' database value must NOT confer authority.
 * Provisioned admins are never also students/instructors in the same session.
 */
export function effectiveAccountRole(
  accountId: string,
  persistedRole: AccountRole | undefined,
  allowlist: unknown,
  grant?: unknown,
  accountGrantNonce?: string,
): AccountRole {
  if (isProvisionedAdminId(accountId, allowlist)) return "admin";
  if (isAuthorizedAdminGrant(grant) && adminGrantMatchesAccount(grant, accountGrantNonce))
    return "admin";
  if (persistedRole === "instructor" || persistedRole === "parent" || persistedRole === "center")
    return persistedRole;
  return "student";
}

export function isProvisionedAdminId(id:unknown, configured:unknown):boolean {
  if(typeof id!=="string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))
    return false;
  if(typeof configured!=="string" || configured.length>4096)return false;
  return configured.split(",").map(value=>value.trim().toLowerCase())
    .includes(id.toLowerCase());
}
/** A grant is created only by authenticated administrators in server storage. */
export function isAuthorizedAdminGrant(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const grant = value as Record<string, unknown>;
  return grant.role === "admin" &&
    typeof grant.grantedBy === "string" &&
    /^[0-9a-f]{8}-[0-9a-f-]{27,36}$/i.test(grant.grantedBy) &&
    typeof grant.createdAt === "string" &&
    Number.isFinite(Date.parse(grant.createdAt));
}

/** Only the server-provisioned original administrator can approve admins.
 * With multiple bootstrap IDs an explicit SAT_PRIMARY_ADMIN_ACCOUNT_ID is required.
 */
export function isPrimaryAdminId(
  id: unknown, allowlist: unknown, configuredPrimary: unknown,
): boolean {
  if (!isProvisionedAdminId(id,allowlist)) return false;
  if (typeof configuredPrimary === "string" && configuredPrimary.trim()) {
    const primary=configuredPrimary.trim().toLowerCase();
    return isProvisionedAdminId(primary,allowlist) && (id as string).toLowerCase()===primary;
  }
  if (typeof allowlist !== "string") return false;
  const ids=[...new Set(allowlist.split(",").map(v=>v.trim().toLowerCase()).filter(Boolean))];
  return ids.length===1 && ids[0]===(id as string).toLowerCase();
}

/**
 * New administrator grants are bound to a one-time nonce in the current
 * account record. A delayed grant write cannot restore access after a revoke
 * changes the account nonce. Existing grant records with no nonce continue to
 * work for accounts that predate this upgrade.
 */
export function adminGrantMatchesAccount(
  grant: unknown,
  currentNonce: unknown,
): boolean {
  if (!isAuthorizedAdminGrant(grant)) return false;
  if (typeof currentNonce === "string")
    return currentNonce.length > 0 &&
      (grant as Record<string,unknown>).grantNonce === currentNonce;
  if (currentNonce !== undefined) return false;
  return !Object.hasOwn(grant as Record<string,unknown>, "grantNonce");
}
