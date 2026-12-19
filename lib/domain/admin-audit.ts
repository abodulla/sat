/** Audit entries are kept with the account record for atomic profile/role changes. */
import type {AccountRole} from "../roles.ts";
export type AdminAuditEntry={
  reason?:string;outcome?:string;expiresAt?:number;
  id:string;at:string;actorId:string;beforeRole:AccountRole;afterRole:AccountRole;
  changedFields:("denied-promotion"|"export"|"delete"|"suspend"|"reinstate"|"recovery"|"signout"|"name"|"role"|"extended-time-approved"|"extended-time-revoked")[];
};
export function makeAdminAuditEntry(
  id:string,at:string,actorId:string,beforeRole:AccountRole,afterRole:AccountRole,
  changedFields:("denied-promotion"|"export"|"delete"|"suspend"|"reinstate"|"recovery"|"signout"|"name"|"role"|"extended-time-approved"|"extended-time-revoked")[],
):AdminAuditEntry {
  if(!id||!actorId||!Number.isFinite(Date.parse(at))||
    changedFields.length===0||!changedFields.every(x=>x==="denied-promotion"||x==="export"||x==="delete"||x==="suspend"||x==="reinstate"||x==="signout"||x==="recovery"||x==="name"||x==="role"||x==="extended-time-approved"||x==="extended-time-revoked"))
    throw new TypeError("Invalid audit event.");
  return {id,at,actorId,beforeRole,afterRole,changedFields:[...changedFields]};
}
export function appendAdminAudit(
  history:readonly AdminAuditEntry[]|undefined,event:AdminAuditEntry,
):AdminAuditEntry[]{
  return [event,...(history??[])].slice(0,40);
}
