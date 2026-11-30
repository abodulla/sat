import { NextRequest } from "next/server";
import { questions } from "@/lib/questions";
import { gradePractice } from "@/lib/scoring";
import { fail, json, sameOrigin, body } from "@/lib/http";
import { loggedInAccount } from "@/lib/cloud";
import { recordPlatformActivity } from "@/lib/server/platform-activity";
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const input = await body(req);
    const result = gradePractice(
      questions,
      input.answers as Parameters<typeof gradePractice>[1],
    );
    try {
      const user = await loggedInAccount();
      if (user?.role === "student") {
        await recordPlatformActivity("practice-grade");
      }
    } catch {
      // Optional telemetry must never make a valid practice result unavailable.
      console.warn("Platform activity counter unavailable for practice grading.");
    }
    return json(result);
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Invalid submission.");
  }
}
