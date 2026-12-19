import type { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { sameOrigin, body, fail, json } from "@/lib/http";
import { ApplicationError } from "@/lib/server/errors";
import { permissions } from "@/lib/server/permissions";
import { appendDecision } from "@/lib/server/permission-history";
import { permissionEvent } from "@/lib/domain/permissions";

export const dynamic = "force-dynamic";
async function handle(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Account changed.", 409);
    const input = req.method === "POST" ? await body(req, 8192) : undefined;
    try {
      return json(await permissions(actor, input));
    } catch (e) {
      if (input && e instanceof ApplicationError && e.status === 403) {
        const ref =
          typeof input.roomId === "string" &&
          /^[\da-f-]{36}$/i.test(input.roomId)
            ? input.roomId.slice(0, 12)
            : "unknown";
        await appendDecision(
          permissionEvent(
            actor.id,
            "Class " + ref,
            "Permission check",
            "Denied",
            "Missing or expired authority",
          ),
        );
      }
      throw e;
    }
  } catch (e) {
    return e instanceof ApplicationError
      ? fail(e.message, e.status)
      : fail(
          "Permission records unavailable. Reload to check your access.",
          503,
        );
  }
}
export { handle as GET, handle as POST };
