import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import {
  accountContextConflict,
  body,
  fail,
  json,
  sameOrigin,
} from "@/lib/http";
import { ApplicationError } from "@/lib/server/errors";
import {
  getManagedClassroom,
  mutateManagedClassroom,
} from "@/lib/server/center-management";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
function failure(error: unknown) {
  return error instanceof ApplicationError
    ? fail(error.message, error.status)
    : fail("Center classroom records are temporarily unavailable.", 503);
}
export async function GET(req: NextRequest, context: Context) {
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    const conflict = accountContextConflict(req, actor.id);
    if (conflict) return conflict;
    return json(await getManagedClassroom(actor, (await context.params).id));
  } catch (error) {
    return failure(error);
  }
}
export async function POST(req: NextRequest, context: Context) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    const input = await body(req, 4096);
    const expected = req.headers.get("x-sat-account");
    if (
      (expected !== null || input.action === "staff") &&
      expected !== actor.id
    )
      return fail("Account changed.", 409);
    return json(
      await mutateManagedClassroom(actor, (await context.params).id, input),
    );
  } catch (error) {
    return failure(error);
  }
}
