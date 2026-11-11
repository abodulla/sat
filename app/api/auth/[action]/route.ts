import { NextRequest } from "next/server";
import {
  cloudEnabled,
  loggedInAccount,
  dropSession,
  publicAccount,
  hashToken,
  rateLimited,
} from "@/lib/cloud";
import { getWorkspaceVersioned } from "@/lib/server/workspaces";
import { activateInstructor, authenticate } from "@/lib/server/auth/service";
import { ApplicationError } from "@/lib/server/errors";
import { body, fail, json, sameOrigin } from "@/lib/http";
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
    return account
      ? json({
          user: publicAccount(account),
          ...(await getWorkspaceVersioned(account.id)),
        })
      : json({ user: null, cloudEnabled });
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
      await dropSession();
      return json({ ok: true });
    } catch {
      return fail("Sign-out failed. Please retry.", 503);
    }
  }
  if (action === "activate-instructor") {
    try {
      const account = await loggedInAccount();
      if (!account)
        return fail("Sign in before activating instructor access.", 401);
      if (account.role === "admin")
        return fail("Administrator accounts cannot switch to instructor access.", 403);
      if (account.role === "instructor")
        return json({ user: publicAccount(account) });
      // Invitation secrets must not be brute-forced by rotating IPs.
      // A signed-in learner can attempt only a small number of upgrades.
      if (await rateLimited(
        "instructor-upgrade:" + hashToken(account.id), 8, 900,
      ))
        return fail("Too many instructor activation attempts. Retry later.", 429);
      return json(await activateInstructor(account, await body(req)));
    } catch (error) {
      return error instanceof ApplicationError
        ? fail(error.message, error.status)
        : fail("Unable to activate instructor access.", 503);
    }
  }
  if (action !== "login" && action !== "register")
    return fail("Not found.", 404);
  if (!cloudEnabled)
    return fail(
      "Accounts are temporarily unavailable. Please use the local workspace.",
      503,
    );
  try {
    const ip =
      req.headers.get("x-real-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";
    const { status, ...result } = await authenticate(
      action,
      await body(req),
      ip,
    );
    return json(result, status);
  } catch (error) {
    return error instanceof ApplicationError
      ? fail(error.message, error.status)
      : fail("Authentication is temporarily unavailable. Please retry.", 503);
  }
}
