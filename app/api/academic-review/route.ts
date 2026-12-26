import type { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { sameOrigin, fail, json, body } from "@/lib/http";
import { academicReview } from "@/lib/server/academic-review";
import { ApplicationError } from "@/lib/server/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
async function review(req: NextRequest) {
  try {
    if (req.method === "POST" && !sameOrigin(req))
      return fail("Request verification failed.", 403);
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in to continue.", 401);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Refresh the current account.", 409);
    const input =
      req.method === "GET"
        ? { scope: req.nextUrl.searchParams.get("scope") }
        : await body(req, 8000);
    return json(await academicReview(actor, input));
  } catch (e) {
    if (e instanceof ApplicationError) return fail(e.message, e.status);
    return fail("Review unavailable. Refresh and retry the same request.", 503);
  }
}
export { review as GET, review as POST };
