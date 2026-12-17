import { entitlementFailure, requireFeature, verifyMeteredRead } from "@/lib/server/entitlements/http";
import { json } from "@/lib/http";
import { getWorkspace, loggedInAccount } from "@/lib/cloud";
import { questions, masteryQuestions } from "@/lib/questions";
import { buildAdaptiveLearningPath } from "@/lib/domain/agent-learning-path";
import { canUseStudyAgent } from "@/lib/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The source of truth is the currently signed-in learner's cloud workspace.
 * No model key is required to inspect real, independently saved progress. */
export async function GET(request: Request) {
  const user=await loggedInAccount();
  if(!user)return json({error:"Sign in to view your personalized learning path."},401);
  if(!canUseStudyAgent(user.role))
    return json({error:"Student or instructor workspace required."},403);
  try {
    verifyMeteredRead(request);
    await requireFeature(user, "study.adaptive", true);
    const workspace=await getWorkspace(user.id);
    return json({path:buildAdaptiveLearningPath(workspace,[...questions,...masteryQuestions])});
  }catch(error){
    return entitlementFailure(error) ?? json({error:"Could not load your current learning path."},503);
  }
}
