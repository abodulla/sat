import {permissionHistory} from "@/lib/server/permission-history";
import type {PermissionEvent} from "@/lib/domain/permissions";
import {deniedPromotions} from "@/lib/server/admin-lifecycle";
import {loggedInAccount,kvGet} from "@/lib/cloud";
import {listAdminAccounts} from "@/lib/server/account-directory";
import {summarizeAdminActivity} from "@/lib/domain/admin-activity";
import {isPrimaryAdminId} from "@/lib/domain/admin-access";
import type {Account} from "@/lib/server/auth/accounts";
import {fail,json} from "@/lib/http";
export const runtime="nodejs";
export const dynamic="force-dynamic";

/** Bounded, non-exhaustive operational history of indexed accounts only.
 * Not a complete security-event log. Never include credentials or grades.
 */
export async function GET(){
  try{
    const actor=await loggedInAccount();
    if(!actor)return fail("Sign in required.",401);
    if(actor.role!=="admin")return fail("Administrator access required.",403);
    const primary=isPrimaryAdminId(
      actor.id,process.env.SAT_ADMIN_ACCOUNT_IDS,process.env.SAT_PRIMARY_ADMIN_ACCOUNT_ID);
    const directory=await listAdminAccounts(0,25);
    const records=await Promise.all(directory.users.map(user=>kvGet<Account>("user:"+user.id)));
    const denials=(await deniedPromotions()).map(entry=>({id:entry.actorId,name:records.find(r=>r?.id===entry.actorId)?.name??"Account "+entry.actorId.slice(0,8),adminAudit:[entry]}));
    const activity=summarizeAdminActivity([...records.flatMap(account=>account?[account]:[]),...denials],primary);
    const history=await permissionHistory();
    for(const record of [...records,...denials]){
      if(!record)continue;
      if("staffExpiresAt" in record && record.staffExpiresAt && record.staffExpiresAt<=Date.now()&&(primary||record.role!=="admin")){
        history.push({id:"expiry-"+record.id.slice(0,12),at:record.staffExpiresAt,actor:"System",record:"Account "+record.id.slice(0,12),action:"Temporary role",reason:"Permission deadline reached",outcome:"Expired"});
      }
      for(const change of record.adminAudit??[]){
        if(!primary&&(change.beforeRole==="admin"||change.afterRole==="admin"))continue;
        const field=change.changedFields[0];
        const outcome:PermissionEvent["outcome"]=field==="denied-promotion"?"Denied":["suspend","signout","extended-time-revoked","delete"].includes(field)?"Revoked":field==="extended-time-approved"||field==="reinstate"?"Approved":"Modified";
        history.push({id:change.id,at:Date.parse(change.at),actor:change.actorId.slice(0,12),record:"Account "+record.id.slice(0,12),action:"Account access",reason:field==="role"?change.beforeRole+" to "+change.afterRole:field.replaceAll("-"," "),outcome});
      }
    }
    history.sort((a,b)=>b.at-a.at);
    return json({history,partial:true,
      ...activity,accountsInspected:records.length,hasMore:directory.hasMore,
      note:"Recent indexed-account changes only. Older accounts and earlier changes may not be included.",
    });
  }catch{return fail("Administrative activity is temporarily unavailable.",503);}
}
