import {
  entitlementFailure,
  requireFeature,
} from "@/lib/server/entitlements/http";
import { NextRequest } from "next/server";
import { requestAddress } from "@/lib/server/request-address";
import { createTutorReply } from "@/lib/server/tutor";
import {
  normalizeTutorInput,
  findSavedTutorReview,
  guidedTutorReply,
  TutorMemoryLimiter,
  type TutorInput,
  type TutorQuestion,
} from "@/lib/server/tutor-guidance";
import { questions } from "@/lib/questions";
import {
  accountContextConflict,
  fail,
  json,
  body,
  sameOrigin,
} from "@/lib/http";
import {
  cloudEnabled,
  loggedInAccount,
  rateLimited,
  hashToken,
  getWorkspace,
} from "@/lib/cloud";
import type { ReviewItem } from "@/lib/core";
import { canUseStudyAgent } from "@/lib/roles";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const localLimiter = new TutorMemoryLimiter();

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  let input: TutorInput;
  try {
    input = normalizeTutorInput(await body(req));
  } catch (error) {
    return fail(
      error instanceof Error ? error.message : "Invalid tutor message.",
    );
  }
  try {
    const user = await loggedInAccount();
    const learner = user && canUseStudyAgent(user.role) ? user : null;
    if (user) {
      const stale = accountContextConflict(req, user.id);
      if (stale) return stale;
    }
    const ip = requestAddress(req);
    const key = hashToken(user?.id ?? ip);
    const limited = cloudEnabled
      ? await rateLimited(`tutor:${key}`, 30, 3600)
      : localLimiter.consume(key);
    if (limited)
      return fail("Tutor limit reached for now. Please try again later.", 429);

    let savedReview: ReviewItem | undefined;
    if (input.questionId && learner) {
      // A saved review is the user's own already-visible snapshot, never an answer-key lookup.
      const workspace = await getWorkspace(learner.id);
      savedReview = findSavedTutorReview(workspace, input.questionId);
    }
    let question: TutorQuestion | undefined;
    if (input.questionId) {
      const source =
        savedReview ?? questions.find((item) => item.id === input.questionId);
      if (source) {
        // Explicitly omit correct/explanation before constructing any model context.
        question = {
          id: source.id,
          category: source.category,
          passage: source.passage,
          prompt: source.prompt,
          options: source.options,
        };
      }
      // Teacher-written questions remain discussable in a general chat when no saved cloud review exists.
      if (!question && !input.questionId.startsWith("teacher-"))
        return fail(
          "Choose a valid practice question or start a general chat.",
        );
    }
    if (!learner)
      return json({
        mode: "guided",
        reason: "learner-account-required",
        message: guidedTutorReply(input, question),
      });
    await requireFeature(
      learner,
      input.questionId ? "ai.explanations" : "ai.tutoring",
      true,
    );
    return json(await createTutorReply(input, question, savedReview));
  } catch (error) {
    return (
      entitlementFailure(error) ??
      fail(
        "Tutor is temporarily unavailable. Your study progress is safe.",
        503,
      )
    );
  }
}
