import type { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { sameOrigin, body, fail, json } from "@/lib/http";
import { ApplicationError } from "@/lib/server/errors";
import { preferences, orientation, notices } from "@/lib/server/center-updates";
export const dynamic = "force-dynamic";
async function handle(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Account changed.", 409);
    const query = req.nextUrl.searchParams;
    const input = req.method === "POST" ? await body(req, 4096) : undefined;
    if (query.has("preferences")) return json(await preferences(actor, input));
    if (query.has("student"))
      return json(await orientation(actor, query.get("student")!, input));
    return json(await notices(actor, query.get("room") ?? "", input));
  } catch (e) {
    return e instanceof ApplicationError
      ? fail(e.message, e.status)
      : fail("Center updates unavailable. Try again.", 503);
  }
}
export { handle as GET, handle as POST };
