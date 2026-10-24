import { NextRequest } from "next/server";
import { createTutorReply } from "@/lib/server/tutor";
import {
  normalizeTutorInput,
  findSavedTutorReview,
  TutorMemoryLimiter,
  type TutorInput,
  type TutorQuestion,
} from "@/lib/server/tutor-guidance";
import { questions } from "@/lib/questions";
import { fail, json, body, sameOrigin } from "@/lib/http";
import {
  cloudEnabled,
  loggedInAccount,
  rateLimited,
  hashToken,
  getWorkspace,
} from "@/lib/cloud";
import type { ReviewItem } from "@/lib/core";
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
    const ip =
      req.headers.get("x-real-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "anonymous";
    const key = hashToken(user?.id ?? ip);
    const limited = cloudEnabled
      ? await rateLimited(`tutor:${key}`, 30, 3600)
      : localLimiter.consume(key);
    if (limited)
      return fail("Tutor limit reached for now. Please try again later.", 429);

    let savedReview: ReviewItem | undefined;
    if (input.questionId && user) {
      // A saved review is the user's own already-visible snapshot, never an answer-key lookup.
      const workspace = await getWorkspace(user.id);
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
    return json(await createTutorReply(input, question, savedReview));
  } catch {
    return fail(
      "Tutor is temporarily unavailable. Your study progress is safe.",
      503,
    );
  }
}
