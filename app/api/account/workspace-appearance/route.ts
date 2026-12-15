import type { NextRequest } from "next/server";
import {
  accountContextConflict,
  body,
  fail,
  json,
  sameOrigin,
} from "@/lib/http";
import { readWorkspaceAppearance } from "@/lib/domain/workspace-appearance";
import { resolvedAccountRole } from "@/lib/server/auth/accounts";
import { loggedInAccount } from "@/lib/server/auth/sessions";
import { ApplicationError } from "@/lib/server/errors";
import { rateLimited, storage } from "@/lib/server/storage";
import { saveWorkspaceAppearance } from "@/lib/server/workspace-appearance-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function student(request: NextRequest) {
  const account = await loggedInAccount();
  if (!account)
    return fail("Sign in to manage your workspace appearance.", 401);
  if (!request.headers.get("x-sat-account"))
    return fail("Reopen your workspace before continuing.", 400);
  return (
    accountContextConflict(request, account.id) ??
    (account.role === "student"
      ? account
      : fail("Workspace appearance is available for students.", 403))
  );
}

export async function GET(request: NextRequest) {
  try {
    const account = await student(request);
    return account instanceof Response
      ? account
      : json(readWorkspaceAppearance(account.workspaceAppearance));
  } catch {
    return fail("Your appearance settings are temporarily unavailable.", 503);
  }
}

export async function PUT(request: NextRequest) {
  if (!sameOrigin(request)) return fail("Request verification failed.", 403);
  try {
    const account = await student(request);
    if (account instanceof Response) return account;
    let input: Record<string, unknown>;
    try {
      input = await body(request, 2048);
    } catch {
      return fail("Enter a valid appearance request.", 400);
    }
    if (await rateLimited("workspace-appearance:" + account.id, 30, 300))
      return fail(
        "Too many appearance changes. Please try again shortly.",
        429,
      );
    return json(
      await saveWorkspaceAppearance(
        storage,
        account,
        input,
        resolvedAccountRole,
      ),
    );
  } catch (error) {
    return error instanceof ApplicationError
      ? fail(error.message, error.status)
      : fail(
          "Your appearance could not be confirmed as saved. Load your saved settings or retry.",
          503,
        );
  }
}
