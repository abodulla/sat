import type { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { fail, json, sameOrigin, body } from "@/lib/http";
import { loadDesk, updateDesk } from "@/lib/server/lesson-desk";
import { ApplicationError } from "@/lib/server/errors";
export const dynamic = "force-dynamic";
async function handle(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Refresh this page.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in to continue.", 401);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Account changed.", 409);
    if (req.method === "POST") await updateDesk(actor, await body(req, 32000));
    return json(await loadDesk(actor));
  } catch (e) {
    return e instanceof ApplicationError
      ? fail(e.message, e.status)
      : fail("Unable to refresh the lesson. Check your inputs and retry.", 400);
  }
}
export { handle as GET, handle as POST };
