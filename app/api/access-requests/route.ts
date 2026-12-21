import {
  candidateInvitation,
  approvalRequired,
} from "@/lib/server/admin-invitations";
import { NextRequest } from "next/server";
import { loggedInAccount, rateLimited } from "@/lib/cloud";
import {
  canRequestStaffRole,
  parseStaffRequestReview,
} from "@/lib/domain/staff-requests";
import {
  readStaffRequest,
  submitStaffRequest,
  markStaffRequest,
} from "@/lib/server/staff-requests";
import { accountContextConflict, body, fail, json, sameOrigin } from "@/lib/http";
import { ApplicationError } from "@/lib/server/errors";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const account = await loggedInAccount();
    if (!account) return fail("Sign in required.", 401);
    const conflict = accountContextConflict(req, account.id);
    if (conflict) return conflict;
    return json({
      role: account.role,
      accountId: account.id,
      invitationRequired: approvalRequired(account),
      invitation: await candidateInvitation(account),
      request: await readStaffRequest(account.id),
    });
  } catch {
    return fail("Could not load staff access status.", 503);
  }
}
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const account = await loggedInAccount();
    if (!account) return fail("Sign in required.", 401);
    const input = await body(req, 2048);
    if (!canRequestStaffRole(account.role ?? "student", input.role))
      return fail(
        "This role cannot be requested from your current account.",
        403,
      );
    const context = req.headers.get("x-sat-account");
    if (
      (context !== null ||
        (input.role === "admin" && approvalRequired(account))) &&
      context !== account.id
    )
      return fail("Reopen your account.", 409);
    const prior = await readStaffRequest(account.id);
    if (prior?.status === "pending") return json({ request: prior });
    if (await rateLimited("staff-access:" + account.id, 3, 86400))
      return fail("Too many access requests. Please try again later.", 429);
    return json({
      request: await submitStaffRequest(account.id, input.role, {
        invitation: input.invitation,
        revision: input.revision, response: input.response, dispute: input.dispute,
      }),
    });
  } catch (error) {
    return error instanceof ApplicationError
      ? fail(error.message, error.status)
      : fail("Could not submit staff request.", 503);
  }
}
export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const account = await loggedInAccount();
    if (!account) return fail("Sign in required.", 401);
    if (req.headers.get("x-sat-account") !== account.id)
      return fail("Reopen your account.", 409);
    const expected = parseStaffRequestReview(
      await body(req, 1024).catch(() => null),
    );
    if (!expected)
      return fail("Reload the staff request before cancelling.", 409);
    return json({
      request: await markStaffRequest(
        account.id,
        "cancelled",
        undefined,
        expected,
      ),
    });
  } catch (error) {
    if (error instanceof ApplicationError && error.status === 409)
      return fail("Your staff request changed. Refresh its status before cancelling.", 409);
    return error instanceof ApplicationError
      ? fail(error.message, error.status)
      : fail("Could not cancel staff request.", 503);
  }
}
