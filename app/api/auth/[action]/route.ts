import { NextRequest } from "next/server";
import {
  cloudEnabled,
  cloudProvider,
  loggedInAccount,
  dropSession,
  publicAccount,
  hashToken,
} from "@/lib/cloud";
import { getWorkspaceVersioned } from "@/lib/server/workspaces";
import { authenticate } from "@/lib/server/auth/service";
import { ApplicationError } from "@/lib/server/errors";
import {
  confirmEmailVerification,
  resendEmailVerification,
} from "@/lib/server/auth/email-verification";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { emailRequestContext } from "@/lib/server/auth/email-policy";
import { emailDeliveryForRequest } from "@/lib/server/auth/email-provider";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ action: string }> },
) {
  const { action } = await params;
  if (action !== "me") return fail("Not found.", 404);
  try {
    const account = await loggedInAccount();
    const emailDelivery = emailDeliveryForRequest(emailRequestContext(req));
    return account
      ? json({
          user: publicAccount(account, account.role),
          emailDelivery,
          cloudEnabled,
          storageProvider: cloudProvider,
          ...(await getWorkspaceVersioned(account.id)),
        })
      : json({
          user: null,
          cloudEnabled,
          storageProvider: cloudProvider,
          emailDelivery,
        });
  } catch {
    return fail("Could not connect to your cloud workspace.", 503);
  }
}
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ action: string }> },
) {
  const { action } = await params;
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  if (action === "logout") {
    try {
      await dropSession(req.headers.get("x-sat-account"));
      return json({ ok: true });
    } catch (error) {
      return error instanceof ApplicationError
        ? fail(error.message, error.status)
        : fail("Sign-out failed. Please retry.", 503);
    }
  }
  // Legacy shared invite codes must never grant staff permissions.
  if (action === "activate-instructor")
    return fail("Only an administrator can approve instructor accounts.", 403);
  if (!cloudEnabled)
    return fail(
      "Private accounts are temporarily unavailable. Please try again later.",
      503,
    );
  try {
    const ip =
      req.headers.get("x-real-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";
    if (action === "verify-email") {
      const input = await body(req, 1024);
      return json(await confirmEmailVerification(input.token, ip));
    }
    if (action === "resend-verification") {
      const input = await body(req, 1024);
      return json(
        await resendEmailVerification(
          input.email,
          ip,
          emailRequestContext(req),
        ),
      );
    }
    if (action !== "login" && action !== "register")
      return fail("Not found.", 404);
    const { status, ...result } = await authenticate(
      action,
      await body(req),
      ip,
      emailRequestContext(req),
    );
    return json(result, status);
  } catch (error) {
    return error instanceof ApplicationError
      ? fail(error.message, error.status)
      : fail("Authentication is temporarily unavailable. Please retry.", 503);
  }
}
