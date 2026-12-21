import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { ApplicationError } from "@/lib/server/errors";
import {
  decideCenterProposal,
  listCenterProposals,
  setCenterClassroomManagement,
} from "@/lib/server/center-management";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
function failure(error: unknown) {
  return error instanceof ApplicationError
    ? fail(error.message, error.status)
    : fail(
        "Institutional classroom requests are temporarily unavailable.",
        503,
      );
}
export async function GET() {
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (actor.role !== "instructor")
      return fail("Only instructors can review teaching proposals.", 403);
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
    if (actor.role !== "instructor")
      return fail(
        "Only instructors can decide classroom management permissions.",
        403,
      );
    const input = await body(req, 2048);
    if (input.action === "approve" || input.action === "decline")
      return json(await decideCenterProposal(actor, input));
    if (input.action === "set-management")
      return json(await setCenterClassroomManagement(actor, input));
    return fail("Unsupported teaching proposal action.", 400);
  } catch (error) {
    return failure(error);
  }
}
