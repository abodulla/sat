import type { NextRequest } from "next/server";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { loggedInAccount, rateLimited } from "@/lib/cloud";
import { ApplicationError } from "@/lib/server/errors";
import { AtomicConflictError } from "@/lib/domain/atomic-update";
import { personalLibrary, saveLibrary } from "@/lib/server/personal-library";

async function handle(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (actor.role !== "student" && actor.role !== "instructor")
      return fail("Personal library unavailable for this role.", 403);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Reopen the correct account.", 409);
    let entries;
    if (req.method === "POST") {
      if (await rateLimited("library:" + actor.id, 90, 300))
        return fail("Too many saves. Try again shortly.", 429);
      const input = await body(req, 210000).catch(() => null);
      if (!input) return fail("Check the entry size and format.");
      entries = await saveLibrary(actor.id, input);
    } else entries = await personalLibrary(actor.id);
    const current = await loggedInAccount();
    if (current?.id !== actor.id || current.role !== actor.role)
      return fail("Account changed.", 403);
    return json({ entries });
  } catch (error) {
    if (error instanceof ApplicationError)
      return fail(error.message, error.status);
    if (error instanceof AtomicConflictError) return fail(error.message, 409);
    return fail("Library unavailable. Try again shortly.", 503);
  }
}
export { handle as GET, handle as POST };
