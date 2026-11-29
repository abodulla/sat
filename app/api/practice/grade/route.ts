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
    return json(
      gradePractice(
        questions,
        input.answers as Parameters<typeof gradePractice>[1],
      ),
    );
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Invalid submission.");
  }
}
