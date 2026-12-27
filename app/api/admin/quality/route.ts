import type { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/server/auth/sessions";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { qualityDesk } from "@/lib/server/admin-quality";
import { ApplicationError } from "@/lib/server/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(req: NextRequest, actor: string, write = false) {
  if (req.headers.get("x-sat-account") !== actor)
    return fail("Reopen the correct workspace.", 409);
  try {
    const input = write
      ? await body(req, 16000).catch(() => {
          throw new ApplicationError(
            "Check the size and format of the review.",
          );
        })
      : undefined;
    return json(await qualityDesk(actor, input));
  } catch (e) {
    return e instanceof ApplicationError
      ? fail(e.message, e.status)
      : fail("The review service is unavailable. Refresh to retry.", 503);
  }
}
export async function GET(req: NextRequest) {
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (actor.role !== "admin")
      return fail("Administrator access required.", 403);
    return handle(req, actor.id);
  } catch {
    return fail("Sign-in verification unavailable.", 503);
  }
}
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (actor.role !== "admin")
      return fail("Administrator access required.", 403);
    return handle(req, actor.id, true);
  } catch {
    return fail("Sign-in verification unavailable.", 503);
  }
}
