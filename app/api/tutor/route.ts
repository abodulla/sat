import { miniHolds } from "@/lib/server/active-mini-exams";
import { observeGeneration, claimGeneration, confirmActor, checkStudyWindow } from "@/lib/server/ai-requests";
import {
  entitlementFailure,
  requireFeature,
} from "@/lib/server/entitlements/http";
import { NextRequest } from "next/server";
import { requestAddress } from "@/lib/server/request-address";
import { createTutorReply } from "@/lib/server/tutor";
import { tutorChatProvider } from "@/lib/domain/ai-provider";
import { ApplicationError } from "@/lib/server/errors";
import { authorizeStudyFeature } from "@/lib/server/student-entitlements";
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

export async function POST(req:NextRequest) {
  return observeGeneration("tutor",generate(req));
}

async function generate(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  let input: TutorInput;
  let requestId:unknown;
  try {
    const raw=await body(req);
    requestId=raw.requestId;
    input=normalizeTutorInput(raw);
  } catch (error) {
    return fail(
      error instanceof Error ? error.message : "Invalid tutor message.",
    );
  }
  try {
    const user = await loggedInAccount();
    if (user) {
      const conflict = accountContextConflict(req, user.id);
      if (conflict) return conflict;
    }
    const learner = user && canUseStudyAgent(user.role) ? user : null;
    if(learner)await checkStudyWindow(learner);
    const ip = requestAddress(req);
    const key = hashToken(user?.id ?? ip);
    const limited = cloudEnabled
      ? await rateLimited(`tutor:${key}`, learner ? 120 : 30, 3600)
      : localLimiter.consume(key);
    if (limited)
      return fail("Tutor limit reached for now. Please try again later.", 429);

    let savedReview: ReviewItem | undefined;
    if (input.questionId && learner) {
      if ((await miniHolds.questions(learner.id)).has(input.questionId))
        return fail("Finish your mini exam before asking about this question.", 409);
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
    const feature = input.questionId ? "ai.explanations" : "ai.tutoring";
    await requireFeature(learner, feature);
    let confirmAllowance: (()=>Promise<void>)|undefined;
    if (tutorChatProvider(process.env)) {
      try {
        const access = await authorizeStudyFeature(learner, "tutor", feature);
        await claimGeneration(learner,"tutor",requestId);
        await access.consume();
        confirmAllowance=access.confirm;
      } catch (error) {
        if (entitlementFailure(error)) throw error;
        if (
          !(error instanceof ApplicationError) ||
          ![403, 429].includes(error.status)
        )
          throw error;
        return json({
          mode: "guided",
          reason: error.status === 403 ? "plan-required" : "plan-limit",
          message: guidedTutorReply(input, question, savedReview),
        });
      }
    }
    const reply=await createTutorReply(input, question, savedReview);
    const current=await confirmActor(learner);
    if(reply.mode==="ai") {await confirmAllowance?.();await requireFeature(current, feature, true);}
    return json(reply);
  } catch (error) {
    const denied = entitlementFailure(error);
    if (denied) return denied;
    if(error instanceof ApplicationError)return fail(error.message,error.status);
    return fail(
      "Tutor is temporarily unavailable. Your study progress is safe.",
      503,
    );
  }
}
