import type { NextRequest } from "next/server";
import { sameOrigin, fail, json, body } from "@/lib/http";
import { loggedInAccount } from "@/lib/server/auth/sessions";
import { resolvedAccountRole } from "@/lib/server/auth/accounts";
import { ApplicationError } from "@/lib/server/errors";
import { storage, rateLimited } from "@/lib/server/storage";
import { saveWorkspaceExperience } from "@/lib/server/workspace-experience-store";
import { effectiveWorkspaceExperience } from "@/lib/domain/workspace-experience";

export const dynamic = "force-dynamic";
async function handle(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Account changed.", 409);
    if (!actor.role || actor.role === "student")
      return fail("Use the student workspace selector.", 403);
    if (req.nextUrl.searchParams.get("role") !== actor.role)
      return fail("Role changed. Reload your workspace.", 409);
    if (req.method === "GET")
      return json({
        workspaceExperience: effectiveWorkspaceExperience(
          actor.roleExperiences?.[actor.role],
        ),
      });
    if (await rateLimited("role-experience:" + actor.id, 60, 300))
      return fail("Try again shortly.", 429);
    return json({
      workspaceExperience: await saveWorkspaceExperience(
        storage,
        actor,
        await body(req, 2048),
        resolvedAccountRole,
        actor.role,
      ),
    });
  } catch (e) {
    return e instanceof ApplicationError
      ? fail(e.message, e.status)
      : fail("Could not confirm this workspace.", 503);
  }
}
export { handle as GET, handle as PUT };
