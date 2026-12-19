import { NextRequest } from "next/server";
import { requestAddress } from "@/lib/server/request-address";
import { loggedInAccount } from "@/lib/cloud";
import { accountContextConflict, body, fail, json, sameOrigin } from "@/lib/http";
import {
  listConsent, scheduleScoreReminder,
  familyViewCurrent,
  requestConsent,
  resendConsent,
  setParentSharing,
  decideConsent,
  forgetUnavailableConsent,
  forgetInactiveConsent,
} from "@/lib/server/consent-links";
import type { ConsentKind } from "@/lib/domain/consent-links";
import { ApplicationError } from "@/lib/server/errors";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
function selectedKind(value: unknown): ConsentKind | null {
  return value === "parent" || value === "center" ? value : null;
}
function errorReply(error: unknown) {
  if (error instanceof ApplicationError)
    return fail(error.message, error.status);
  return fail("The connection service is temporarily unavailable.", 503);
}
export async function GET(req: NextRequest) {
  const kind = selectedKind(req.nextUrl.searchParams.get("kind"));
  if (!kind) return fail("Choose a valid connection type.", 400);
  try {
    const account = await loggedInAccount();
    if (!account) return fail("Sign in required.", 401);
    const conflict = accountContextConflict(req, account.id);
    if (conflict) return conflict;
    return json({...await listConsent(kind, account),serverTime:Date.now()});
  } catch (error) {
    return errorReply(error);
  }
}
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const account = await loggedInAccount();
    if (!account) return fail("Sign in required.", 401);
    const conflict = accountContextConflict(req, account.id);
    if (conflict) return conflict;
    const input = await body(req, 4096);
    const kind = selectedKind(input.kind);
    if (!kind) return fail("Choose a valid connection type.", 400);
    if(kind==="parent" && input.action==="score-reminder") {
      if(req.headers.get("x-sat-account")!==account.id) return fail("Reopen the workspace.",409);
      return json(await scheduleScoreReminder(account,input.targetId,input.at,input.expected));
    }
    if (kind === "parent" && input.action === "recheck")
      return json({ current: await familyViewCurrent(account, input.links) });
    if (input.action === "request" || input.action === "resend") {
      const ip = requestAddress(req);
      return json(
        input.action === "request"
          ? await requestConsent(kind, account, input.email, ip)
          : await resendConsent(kind, account, input.targetId, ip),
      );
    }
    if (input.action === "assignment-sharing" || input.action === "sharing") {
      if (kind !== "parent")
        return fail(
          "Guardian sharing is available only for student-parent connections.",
          400,
        );
      return json(
        await setParentSharing(
          account,
          input.requesterId,
          input.action === "sharing" ? input.enabled : input.shareAssignments,
          input.action === "sharing" ? input.scope ?? null : "assignments",
          input.expiresAt,input.expected,
        ),
      );
    }
    if (input.action === "forget-unavailable")
      return json({
        removed: await forgetUnavailableConsent(kind, account, input.email),
      });
    if (input.action === "forget-inactive")
      return json({
        removed: await forgetInactiveConsent(kind, account, input.targetId),
      });
    if (
      input.action === "approve" ||
      input.action === "decline" ||
      input.action === "revoke" ||
      input.action === "withdraw"
    ) {
      return json({
        status: await decideConsent(kind, account, {
          action: input.action,
          requesterId: input.requesterId,
          targetId: input.targetId,
          permissions:input.permissions,expires:input.expires,expected:input.expected,
          shareAssignments: input.shareAssignments,
        }),
      });
    }
    return fail("Unsupported connection action.", 400);
  } catch (error) {
    return errorReply(error);
  }
}
