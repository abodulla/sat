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
    return json({
      ...activity,accountsInspected:records.length,hasMore:directory.hasMore,
      note:"Recent indexed-account changes only. Older accounts and earlier changes may not be included.",
    });
  }catch{return fail("Administrative activity is temporarily unavailable.",503);}
}
