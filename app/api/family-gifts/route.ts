import type { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { ApplicationError } from "@/lib/server/errors";
import { familyGifts } from "@/lib/server/family-gifts";

export const dynamic = "force-dynamic";
async function handle(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Account changed.", 409);
    let input;
    if (req.method === "POST") {
      try {
        input = await body(req, 4096);
      } catch {
        return fail("Invalid gift request.", 400);
      }
    }
    return json(
      await familyGifts(
        actor,
        req.nextUrl.searchParams.get("learner") ?? "",
        input,
      ),
    );
  } catch (error) {
    return error instanceof ApplicationError
      ? fail(error.message, error.status)
      : fail("Gift service unavailable. Try again.", 503);
  }
}
export { handle as GET, handle as POST };
