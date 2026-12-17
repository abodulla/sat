import {
  entitlementFailure,
  requireFeature,
} from "@/lib/server/entitlements/http";
import { kvGet, kvSetNX, kvCompareAndSet } from "@/lib/server/storage";
import {practiceReceiptKey} from "@/lib/server/practice-receipts";
import {matchesDraw} from "@/lib/server/practice-draw";
import { hashToken } from "@/lib/server/auth/credentials";
import { NextRequest } from "next/server";
import { studyQuestions, legacyQuestions } from "@/lib/questions";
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
    const stale = accountContextConflict(req, user.id);
    if (stale) return stale;
    const input = await body(req);
    const result = gradePractice(
      [...studyQuestions, ...legacyQuestions],
      input.answers as Parameters<typeof gradePractice>[1],
    );
    if(result.review.some(q=>q.id.startsWith("mastery-")) &&
      !await matchesDraw(user.id,input.sessionId,result.review.map(q=>q.id)))return fail("Begin this independent check before grading.",403);
    const submittedAt=Date.now();
    if (input.sessionId !== undefined) {
      if (
        typeof input.sessionId !== "string" ||
        !/^[a-f0-9-]{36}$/i.test(input.sessionId)
      )
        return fail("Invalid session.", 400);
      const key = practiceReceiptKey(user.id,input.sessionId);
      const fingerprint = hashToken(JSON.stringify(result.review));
      const pending = { fingerprint, ready: false,submittedAt };
      if (!(await kvSetNX(key, pending, 90))) {
        const prior = await kvGet<typeof pending>(key);
        if (!prior?.ready || prior.fingerprint !== fingerprint)
          return fail(
            "This session is being graded or already has different answers. Reload before resubmitting.",
            409,
          );
        await requireFeature(user, "practice.sets");
        return json({...result,submittedAt:prior.submittedAt??submittedAt});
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
          { fingerprint, ready: true, submittedAt },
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
    return json({...result,submittedAt});
  } catch (e) {
    return (
      entitlementFailure(e) ??
      fail(e instanceof Error ? e.message : "Invalid submission.")
    );
  }
}
