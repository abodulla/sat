import { loggedInAccount } from "@/lib/cloud";
import { isPrimaryAdminId } from "@/lib/domain/admin-access";
import { cloudEnabled,cloudProvider,checkStorage } from "@/lib/server/storage";
import { studyAgentProvider } from "@/lib/server/study-agent";
import { fail,json } from "@/lib/http";
export const runtime="nodejs";
export const dynamic="force-dynamic";
/** Administrative operational status only. Never enumerate learner records. */
export async function GET(){
  try{
    const user=await loggedInAccount();
    if(!user)return fail("Sign in to access administration.",401);
    if(user.role!=="admin")
      return fail("Administrator access required.",403);
    let storageConnected=false;
    const started = performance.now();
    try{storageConnected=await checkStorage();}catch{}
    return json({
      accountRole:"admin",
      canManageAdmins:isPrimaryAdminId(user.id,process.env.SAT_ADMIN_ACCOUNT_IDS,process.env.SAT_PRIMARY_ADMIN_ACCOUNT_ID),
      services:{
        accountsConfigured:cloudEnabled,
        storageConnected,
        storageLatencyMs: storageConnected ? Math.round(performance.now() - started) : null,
        checkedAt: new Date().toISOString(),
        storageProvider:cloudProvider,
        // A local Node worker's age does not measure hosted service availability.
        ...(cloudProvider === "local-file-dev" ? { localProcessSeconds: Math.floor(process.uptime()) } : {}),
        aiAgentConfigured:Boolean(studyAgentProvider()),
      },
      permissions:{
        administrator:"Operational oversight",
        instructor:"Own classrooms, assignments, and bank only",
        student:"Own progress and approved classroom activities only",
      },
      note:"No student emails, class rosters, private grades, credentials, or storage keys are exposed by this endpoint.",
    });
  }catch{
    return fail("Administration status is temporarily unavailable.",503);
  }
}
