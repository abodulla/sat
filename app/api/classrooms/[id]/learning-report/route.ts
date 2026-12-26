import { getRoomForUser, safeRoom } from "@/lib/classrooms";
import { loggedInAccount } from "@/lib/cloud";
import { accountContextConflict, fail, json } from "@/lib/http";
import {
  entitlementFailure,
  requireFeature,
} from "@/lib/server/entitlements/http";
import { classLearningReport } from "@/lib/domain/class-learning-report";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in to view this report.", 401);
    if (!request.headers.has("x-sat-account") || actor.role !== "instructor")
      return fail("Open the classroom as its instructor.", 403);
    const conflict = accountContextConflict(request, actor.id);
    if (conflict) return conflict;
    const { id } = await params;
    const detailed = new URL(request.url).searchParams.get("attempts") === "1";
    await requireFeature(actor, "analytics.advanced");
    if (detailed) await requireFeature(actor, "reports.detailed");
    // An attendance, announcement or rubric grant never includes class analytics.
    const { room, role } = await getRoomForUser(id, actor);
    if (role !== "teacher")
      return fail("Only the classroom owner may review this report.", 403);
    const { attempts, ...summary } = classLearningReport(
      safeRoom(room, role, actor.id),
    );
    return json({
      ...summary,
      attempts: detailed ? attempts : [],
      mode: actor.roleExperiences?.instructor ?? "ai",
    });
  } catch (error) {
    return (
      entitlementFailure(error) ??
      fail(
        "The classroom report is unavailable. Check your classroom access.",
        403,
      )
    );
  }
}
