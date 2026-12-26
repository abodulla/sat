import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { accountContextConflict, body, fail, json, sameOrigin } from "@/lib/http";
import { ApplicationError } from "@/lib/server/errors";
import {
  listCenterProposals,
  proposeCenterClassroom,
  withdrawCenterProposal,
} from "@/lib/server/center-management";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
function failure(error: unknown) {
  return error instanceof ApplicationError
    ? fail(error.message, error.status)
    : fail("Center classroom records are temporarily unavailable.", 503);
}
export async function GET(req: NextRequest) {
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    const conflict=accountContextConflict(req,actor.id);
    if(conflict)return conflict;
    if (actor.role !== "center")
      return fail("Only learning centers can open this workspace.", 403);
    return json(await listCenterProposals(actor));
  } catch (error) {
    return failure(error);
  }
}
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    const conflict=accountContextConflict(req,actor.id);
    if(conflict)return conflict;
    if (actor.role !== "center")
      return fail("Only learning centers can manage classroom proposals.", 403);
    const input = await body(req, 4096);
    if (input.action === "propose")
      return json(await proposeCenterClassroom(actor, input), 201);
    if (input.action === "withdraw")
      return json(await withdrawCenterProposal(actor, input.proposalId));
    return fail("Unsupported classroom proposal action.", 400);
  } catch (error) {
    return failure(error);
  }
}
