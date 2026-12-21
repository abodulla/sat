import { json } from "@/lib/http";
import { getWorkspace, loggedInAccount } from "@/lib/cloud";
import { getUserCoachFollowup } from "@/lib/server/agent-followup";
import { canUseStudyAgent } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user=await loggedInAccount();
  if (!user) return json({error:"Sign in to view your own coaching follow-up."},401);
  if (!canUseStudyAgent(user.role))
    return json({error:"Student or instructor workspace required."},403);
  try {
    const workspace=await getWorkspace(user.id);
    const report=await getUserCoachFollowup(user.id,workspace);
    return json({report});
  } catch {
    return json({error:"Unable to check saved practice progress right now."},503);
  }
}
