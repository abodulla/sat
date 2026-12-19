import type {AccountRole} from "../roles.ts";

export type RoleAuditChange={
  id:string;at:string;actorId:string;beforeRole:AccountRole;afterRole:AccountRole;
  changedFields:readonly ("denied-promotion"|"export"|"delete"|"suspend"|"reinstate"|"signout"|"recovery"|"role"|"name"|"extended-time-approved"|"extended-time-revoked")[];
};
export type ActivityAccount={
  id:string;name:string;adminAudit?:readonly RoleAuditChange[];
};
export type AdminActivityEvent={
  id:string;at:string;targetName:string;actorRef:string;
  beforeRole:AccountRole;afterRole:AccountRole;
  changedFields:("denied-promotion"|"export"|"delete"|"suspend"|"reinstate"|"signout"|"recovery"|"role"|"name"|"extended-time-approved"|"extended-time-revoked")[];
};
/** Only use persisted server-created audit records. The UI never derives role
 * changes from user-controlled flags or guesses about account activity.
 */
export function summarizeAdminActivity(
  accounts:readonly ActivityAccount[],canManageAdmins:boolean,limit=8,
){
  const validRoles:AccountRole[]=["student","instructor","admin","center","parent"];
  const events:AdminActivityEvent[]=accounts.flatMap(account=>
    (account.adminAudit??[]).flatMap(change=>{
      if(!change||typeof change.id!=="string"||typeof change.at!=="string"||
        !Number.isFinite(Date.parse(change.at))||
        typeof change.actorId!=="string"||
        !validRoles.includes(change.beforeRole)||!validRoles.includes(change.afterRole)||
        !Array.isArray(change.changedFields))return [];
      if(!canManageAdmins&&(change.beforeRole==="admin"||change.afterRole==="admin"))return [];
      const changedFields=change.changedFields.filter((field):field is "denied-promotion"|"export"|"delete"|"suspend"|"reinstate"|"signout"|"recovery"|"role"|"name"|"extended-time-approved"|"extended-time-revoked"=>
        field==="denied-promotion"||field==="export"||field==="delete"||field==="suspend"||field==="reinstate"||field==="signout"||field==="recovery"||field==="role"||field==="name"||field==="extended-time-approved"||field==="extended-time-revoked");
      if(!changedFields.length)return [];
      return [{id:change.id,at:change.at,targetName:account.name,
        actorRef:change.actorId.slice(0,8),beforeRole:change.beforeRole,
        afterRole:change.afterRole,changedFields}];
    }));
  events.sort((a,b)=>b.at.localeCompare(a.at)||a.id.localeCompare(b.id));
  const max=Math.max(0,Math.min(30,Math.trunc(limit)));
  return {events:events.slice(0,max),scannedChangeCount:events.length};
}

export function accessEventLabel(field:string) {
  switch(field){
    case "denied-promotion":return "Self-promotion denied";
    case "export":return "Account export generated";
    case "delete":return "Account identity deleted";
    case "suspend":return "Access suspended";
    case "reinstate":return "Access restored";
    case "signout":return "Sessions revoked";
    case "recovery":return "Recovery requested";
  }
}
