import type { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/server/auth/sessions";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { coverage } from "@/lib/server/administrative-duties";
import { appendDecision } from "@/lib/server/permission-history";
import { permissionEvent } from "@/lib/domain/permissions";
import { ApplicationError } from "@/lib/server/errors";
export const dynamic = "force-dynamic";
async function handle(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Account changed.", 409);
    const input = req.method === "POST" ? await body(req, 4096) : undefined;
    try {
      return json(await coverage(actor, input));
    } catch (e) {
      if (input && e instanceof ApplicationError && e.status === 403) {
        const id =
          typeof input.grantId === "string" &&
          /^[a-f0-9-]{36}$/.test(input.grantId)
            ? input.grantId.slice(0, 12)
            : "unknown";
        const action =
          [
            "preview",
            "confirm",
            "review",
            "withdraw",
            "prioritize",
            "export",
          ].find((a) => a === input.action) ?? "access";
        await appendDecision(
          permissionEvent(
            actor.id,
            "Administration " + id,
            "Coverage " + action,
            "Denied",
            "Missing, expired or revoked responsibility",
          ),
        );
      }
      throw e;
    }
  } catch (e) {
    return e instanceof ApplicationError
      ? fail(e.message, e.status)
      : fail("Administrative coverage unavailable.", 503);
  }
}
export { handle as GET, handle as POST };
