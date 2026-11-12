/** Audit entries are kept with the account record for atomic profile/role changes. */
import type {AccountRole} from "../roles.ts";
export type AdminAuditEntry={
  id:string;at:string;actorId:string;beforeRole:AccountRole;afterRole:AccountRole;
  changedFields:("name"|"role")[];
};
export function makeAdminAuditEntry(
  id:string,at:string,actorId:string,beforeRole:AccountRole,afterRole:AccountRole,
  changedFields:("name"|"role")[],
):AdminAuditEntry {
  if(!id||!actorId||!Number.isFinite(Date.parse(at))||
    changedFields.length===0||!changedFields.every(x=>x==="name"||x==="role"))
    throw new TypeError("Invalid audit event.");
  return {id,at,actorId,beforeRole,afterRole,changedFields:[...changedFields]};
}
export function appendAdminAudit(
  history:readonly AdminAuditEntry[]|undefined,event:AdminAuditEntry,
):AdminAuditEntry[]{
  return [event,...(history??[])].slice(0,40);
}
