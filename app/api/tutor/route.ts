import { createTutorReply } from "@/lib/server/tutor";
import { NextRequest } from "next/server";
import { questions } from "@/lib/questions";
import { fail, json, body, sameOrigin } from "@/lib/http";
import { loggedInAccount, rateLimited, hashToken } from "@/lib/cloud";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const input = await body(req),
      id = String(input.questionId ?? ""),
      query = String(input.message ?? "")
        .trim()
        .slice(0, 600);
    if (query.length < 2) return fail("Enter a question for the tutor.");
    const q = questions.find((x) => x.id === id);
    if (!q) return fail("Choose a practice question to discuss.");
    const user = await loggedInAccount();
    const key = hashToken(
      user?.id ?? req.headers.get("x-forwarded-for") ?? "anon",
    );
    if (await rateLimited(`tutor:${key}`, 30, 3600))
      return fail("Tutor limit reached for now.", 429);
    const userHasAttempted = input.attempted === true;
    return json(await createTutorReply(q, query, userHasAttempted));
  } catch {
    return fail("Tutor is temporarily unavailable.", 503);
  }
}
