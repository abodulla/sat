import type { NextRequest } from "next/server";
import { loggedInAccount, kvGet, rateLimited, type Account } from "@/lib/cloud";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { ApplicationError } from "@/lib/server/errors";
import {
  invitationSummary,
  inviteAdministrator,
} from "@/lib/server/admin-invitations";
export const dynamic = "force-dynamic";

function failure(error: unknown) {
  return error instanceof ApplicationError
    ? fail(error.message, error.status)
    : fail("Could not update the internal invitation.", 503);
}
async function context(req: NextRequest, actor: Account) {
  if (req.headers.get("x-sat-account") !== actor.id)
    return fail("Reopen your account.", 409);
  const id = req.nextUrl.searchParams.get("target") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("Choose a valid account.", 400);
  const target = await kvGet<Account>("user:" + id);
  if (!target || target.id !== id) return fail("Account unavailable.", 404);
  return target;
}
export async function GET(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor || actor.role !== "admin")
      return fail("Administrator access required.", 403);
    const target = await context(req, actor);
    if (target instanceof Response) return target;
    return json(invitationSummary(target, actor.id));
  } catch (error) {
    return failure(error);
  }
}
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor || actor.role !== "admin")
      return fail("Administrator access required.", 403);
    const target = await context(req, actor);
    if (target instanceof Response) return target;
    if (await rateLimited("internal-admin:" + actor.id, 30, 3600))
      return fail("Try again later.", 429);
    return json(
      await inviteAdministrator(actor, target, await body(req, 1024)),
    );
  } catch (error) {
    return failure(error);
  }
}
