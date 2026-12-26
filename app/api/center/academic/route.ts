import type { NextRequest } from "next/server";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { loggedInAccount } from "@/lib/server/auth/sessions";
import { centerAcademic, reviewCalendar } from "@/lib/server/center-academic";
import { ApplicationError } from "@/lib/server/errors";
import { entitlementFailure } from "@/lib/server/entitlements/http";
export const dynamic = "force-dynamic";
async function handle(req: NextRequest) {
  if (req.method === "POST" && !sameOrigin(req))
    return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Reopen your account.", 409);
    if (req.method === "GET" && req.nextUrl.searchParams.has("calendar"))
      return json(await reviewCalendar(actor));
    const input =
      req.method === "POST"
        ? await body(req, 4096)
        : Object.fromEntries(req.nextUrl.searchParams);
    if (req.method === "GET" && input.action !== undefined)
      return fail("Submit a verified request.", 400);
    const result = await centerAcademic(actor, input);
    return json(
      req.nextUrl.searchParams.has("calendar")
        ? await reviewCalendar(actor)
        : result,
    );
  } catch (error) {
    return (
      entitlementFailure(error) ??
      (error instanceof ApplicationError
        ? fail(error.message, error.status)
        : fail("Classroom reporting is temporarily unavailable.", 503))
    );
  }
}
export { handle as GET, handle as POST };
