/**
 * Administrative access is based on an authenticated, server-created account ID,
 * never on a client-supplied role, unverified email address, or invitation code.
 */
export function isProvisionedAdminId(id:unknown, configured:unknown):boolean {
  if(typeof id!=="string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))
    return false;
  if(typeof configured!=="string" || configured.length>4096)return false;
  return configured.split(",").map(value=>value.trim().toLowerCase())
    .includes(id.toLowerCase());
}