import { NextRequest } from "next/server";
import {
  cloudEnabled,
  loggedInAccount,
  dropSession,
  publicAccount,
  hashToken,
  kvGet,
} from "@/lib/cloud";
import { kvCompareAndSet } from "@/lib/server/storage";
import type { Account } from "@/lib/server/auth/accounts";
import { parseExamTrack } from "@/lib/roles";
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
          user: publicAccount(account, account.role),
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
  // Legacy shared invite codes must never grant staff permissions.
  if (action === "activate-instructor")
    return fail("Only an administrator can approve instructor accounts.", 403);
  if (action === "track") {
    try {
      const account = await loggedInAccount();
      if (!account) return fail("Sign in to choose an exam workspace.", 401);
      if (account.role !== "student") return fail("Only students have a primary exam.", 403);
      const preferredExam = parseExamTrack((await body(req)).preferredExam);
      if (!preferredExam) return fail("Only SAT workspaces are currently available.", 400);
      const stored = await kvGet<Account>(`user:${account.id}`);
      if (!stored) return fail("Account unavailable.", 404);
      const updated: Account = { ...stored, preferredExam };
      if (!await kvCompareAndSet(`user:${account.id}`, stored, updated))
        return fail("Your account changed. Please retry.", 409);
      return json({ user: publicAccount(updated, "student") });
    } catch (error) {
      return error instanceof ApplicationError
        ? fail(error.message, error.status)
        : fail("Could not save your exam workspace.", 503);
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
