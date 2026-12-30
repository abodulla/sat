import {
  entitlementFailure,
  requireFeature,
} from "@/lib/server/entitlements/http";
import type { NextRequest } from "next/server";
import {
  accountContextConflict,
  body,
  fail,
  json,
  sameOrigin,
} from "@/lib/http";
import { WORKSPACE_FEATURES } from "@/lib/domain/entitlements";
import {
  effectiveWorkspaceExperience,
  isWorkspaceExperience,
} from "@/lib/domain/workspace-experience";
import { resolvedAccountRole } from "@/lib/server/auth/accounts";
import { loggedInAccount } from "@/lib/server/auth/sessions";
import { ApplicationError } from "@/lib/server/errors";
import { rateLimited, storage } from "@/lib/server/storage";
import { saveWorkspaceExperience } from "@/lib/server/workspace-experience-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function studentAccount(request: NextRequest) {
  const account = await loggedInAccount();
  if (!account) return fail("Sign in to manage your workspace selection.", 401);
  if (!request.headers.get("x-sat-account"))
    return fail("Reopen your workspace before continuing.", 400);
  const conflict = accountContextConflict(request, account.id);
  if (conflict) return conflict;
  if (account.role !== "student")
    return fail("Workspace selection is available for students.", 403);
  return account;
}

export async function GET(request: NextRequest) {
  try {
    const account = await studentAccount(request);
    if (account instanceof Response) return account;
    return json({
      workspaceExperience: effectiveWorkspaceExperience(
        account.workspaceExperience,
      ),
    });
  } catch {
    return fail("Your workspace selection is temporarily unavailable.", 503);
  }
}

export async function PUT(request: NextRequest) {
  if (!sameOrigin(request)) return fail("Request verification failed.", 403);
  try {
    const account = await studentAccount(request);
    if (account instanceof Response) return account;
    if (await rateLimited(`workspace-experience:${account.id}`, 30, 300))
      return fail("Too many workspace changes. Please try again shortly.", 429);
    let input: Record<string, unknown>;
    try {
      input = await body(request, 2048);
    } catch {
      return fail("Enter a valid workspace selection.", 400);
    }
    if (isWorkspaceExperience(input.workspaceExperience))
      await requireFeature(
        account,
        WORKSPACE_FEATURES[input.workspaceExperience],
      );
    const workspaceExperience = await saveWorkspaceExperience(
      storage,
      account,
      input,
      resolvedAccountRole,
    );
    return json({ workspaceExperience });
  } catch (error) {
    const denied = entitlementFailure(error);
    if (denied) return denied;
    return error instanceof ApplicationError
      ? fail(error.message, error.status)
      : fail(
          "Your workspace selection could not be confirmed. Retry or reload your selection.",
          503,
        );
  }
}
