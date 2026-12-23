import { miniHolds } from "@/lib/server/active-mini-exams";
import { catalogExclusions } from "@/lib/server/catalog-review";
import {
  entitlementFailure,
  requireFeature,
  verifyMeteredRead,
} from "@/lib/server/entitlements/http";
import { loggedInAccount } from "@/lib/cloud";
import { accountContextConflict, fail, json } from "@/lib/http";
import { activeQuestions } from "@/lib/questions";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to review an explanation.", 401);
    if (user.role !== "student") return fail("Student access required.", 403);
    const conflict = accountContextConflict(request, user.id);
    if (conflict) return conflict;
    const { id } = await params;
    const question = activeQuestions.find((item) => item.id === id);
    if (!question || (await miniHolds.questions(user.id)).has(id) || (await catalogExclusions()).has("question:"+id))
      return fail("This question is no longer in the active bank.", 404);
    verifyMeteredRead(request);
    await requireFeature(user, "questions.bank", true);
    return json({
      correct: question.correct,
      explanation: question.explanation,
    });
  } catch (error) {
    return (
      entitlementFailure(error) ??
      fail("The explanation is temporarily unavailable.", 503)
    );
  }
}
