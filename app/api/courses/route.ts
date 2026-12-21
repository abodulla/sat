import type { NextRequest } from "next/server";
import { loggedInAccount, rateLimited } from "@/lib/cloud";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { courseDesk } from "@/lib/server/courses";
import { ApplicationError } from "@/lib/server/errors";

export const dynamic = "force-dynamic";

async function handle(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in to access courses.", 401);
    if (actor.role !== "student" && actor.role !== "instructor")
      return fail("No course access.", 403);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Reopen the correct account.", 409);
    if (
      req.method === "POST" &&
      (await rateLimited("course-edit:" + actor.id, 120, 600))
    )
      return fail("Too many changes. Try again later.", 429);
    const input =
      req.method === "POST"
        ? await body(req, 32000).catch(() => null)
        : undefined;
    if (input === null) return fail("Submit a valid course update.");
    const view = await courseDesk(actor, input);
    const current = await loggedInAccount();
    if (current?.id !== actor.id || current.role !== actor.role)
      return fail("Account changed.", 403);
    return json(view);
  } catch (e) {
    if (e instanceof ApplicationError) return fail(e.message, e.status);
    if (
      e instanceof Error &&
      ["Invalid classroom.", "Classroom not found."].includes(e.message)
    )
      return fail("This classroom is unavailable.", 403);
    return fail(
      "Courses are unavailable. Reload to check your saved work.",
      503,
    );
  }
}
export { handle as GET, handle as POST };
