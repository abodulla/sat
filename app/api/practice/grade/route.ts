import { miniHolds } from "@/lib/server/active-mini-exams";
import {
  entitlementFailure,
  requireFeature,
} from "@/lib/server/entitlements/http";
import { kvGet, kvSetNX, kvCompareAndSet } from "@/lib/server/storage";
import { practiceReceiptKey } from "@/lib/server/practice-receipts";
import { matchesDraw } from "@/lib/server/practice-draw";
import { hashToken } from "@/lib/server/auth/credentials";
import { NextRequest } from "next/server";
import { studyQuestions, legacyQuestions } from "@/lib/questions";
import { getWorkspaceVersioned } from "@/lib/server/workspaces";
import { readReflections, retainsPracticeHints } from "@/lib/domain/practice-reflection";
import { gradePractice } from "@/lib/scoring";
import {
  accountContextConflict,
  fail,
  json,
  sameOrigin,
  body,
} from "@/lib/http";
import { loggedInAccount } from "@/lib/cloud";
import { recordPlatformActivity } from "@/lib/server/platform-activity";
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to grade practice.", 401);
    if (user.role !== "student") return fail("Student access required.", 403);
    const stale = accountContextConflict(req, user.id);
    if (stale) return stale;
    const input = await body(req);
    if (input.offline !== undefined && typeof input.offline !== "boolean")
      return fail("Invalid practice mode.", 400);
    const held = await miniHolds.questions(user.id);
    if (Array.isArray(input.answers) && input.answers.some(item => held.has(item?.id)))
      return fail("Finish your mini exam before grading these questions.", 409);
    const reflections = readReflections(
      input.reflections,
      Array.isArray(input.answers)
        ? input.answers.map((answer) => answer?.id)
        : [],
    );
    if (input.sessionId === undefined && Object.values(reflections ?? {}).some(row => row.confidence))
      return fail("Start a practice session to record confidence.", 400);
    const result = gradePractice(
      [...studyQuestions, ...legacyQuestions],
      input.answers as Parameters<typeof gradePractice>[1],
      reflections,
    );
    if (
      input.offline === true &&
      !(await matchesDraw(
        user.id,
        input.sessionId,
        result.review.map((q) => q.id),
        false,
        "offline",
      ))
    )
      return fail(
        "This offline set belongs to another account or has expired.",
        403,
      );
    if (
      result.review.some((q) => q.id.startsWith("mastery-")) &&
      !(await matchesDraw(
        user.id,
        input.sessionId,
        result.review.map((q) => q.id),
      ))
    )
      return fail("Begin this independent check before grading.", 403);
    const submittedAt = Date.now();
    if (input.sessionId !== undefined) {
      if (
        typeof input.sessionId !== "string" ||
        !/^[a-f0-9-]{36}$/i.test(input.sessionId)
      )
        return fail("Invalid session.", 400);
      // Reject stale tabs before reserving a receipt. Otherwise the first
      // grade can permanently conflict with the saved draft on every retry.
      if (input.offline !== true) {
        const draft = (await getWorkspaceVersioned(user.id)).data.activePractice;
        if (draft && draft.id === input.sessionId &&
          (!retainsPracticeHints(draft, { id: input.sessionId, reflections }) ||
            draft.questionIds.length !== result.review.length ||
            result.review.some((row, index) =>
              row.id !== draft.questionIds[index] ||
              (draft.guesses.includes(row.id) && !row.guessed))))
          return fail("Saved practice changed. Reload before grading.", 409);
      }
      const key = practiceReceiptKey(user.id, input.sessionId);
      const fingerprint = hashToken(JSON.stringify(result.review));
      // Keep the original notes and timing even if a retry happens minutes later.
      const pending = { fingerprint, ready: false, submittedAt, reflections };
      if (!(await kvSetNX(key, pending, 90))) {
        const prior = await kvGet<typeof pending>(key);
        if (!prior?.ready || prior.fingerprint !== fingerprint)
          return fail(
            "This session is being graded or already has different answers. Reload before resubmitting.",
            409,
          );
        await requireFeature(user, "practice.sets");
        return json({
          ...result,
          reflections: prior.reflections,
          submittedAt: prior.submittedAt ?? submittedAt,
        });
      }
      try {
        await requireFeature(user, "practice.sets", true);
      } catch (error) {
        await kvCompareAndSet(key, pending, pending, 1);
        throw error;
      }
      if (
        !(await kvCompareAndSet(
          key,
          pending,
          { ...pending, ready: true },
          30 * 86400,
        ))
      )
        return fail("Grading could not be confirmed. Retry shortly.", 503);
    } else await requireFeature(user, "practice.sets", true);
    try {
      await recordPlatformActivity("practice-grade");
    } catch {
      // Optional telemetry must never make a valid practice result unavailable.
      console.warn(
        "Platform activity counter unavailable for practice grading.",
      );
    }
    return json({ ...result, reflections, submittedAt });
  } catch (e) {
    return (
      entitlementFailure(e) ??
      fail(e instanceof Error ? e.message : "Invalid submission.")
    );
  }
}
