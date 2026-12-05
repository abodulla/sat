import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { publicAccount, resolvedAccountRole } from "@/lib/server/auth/accounts";
import { storage, rateLimited } from "@/lib/server/storage";
import { updateAccountProfile } from "@/lib/server/account-profile-store";
import { AccountProfileError } from "@/lib/domain/account-profile";
import { body, fail, json, sameOrigin } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in to view your account profile.", 401);
    return json({ user: publicAccount(actor, actor.role) });
  } catch {
    return fail("Your account profile is temporarily unavailable.", 503);
  }
}

export async function PUT(request: NextRequest) {
  if (!sameOrigin(request)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in to update your account profile.", 401);
    if (await rateLimited(`account-profile:${actor.id}`, 30, 300))
      return fail("Too many profile changes. Please try again shortly.", 429);
    let input: Record<string, unknown>;
    try {
      input = await body(request, 2048);
    } catch {
      return fail("Enter a valid account profile request.", 400);
    }
    const updated = await updateAccountProfile(storage, actor, input);
    return json({
      user: publicAccount(updated, await resolvedAccountRole(updated)),
    });
  } catch (error) {
    return error instanceof AccountProfileError
      ? fail(error.message, error.status)
      : fail(
          "Your name could not be confirmed as saved. Retry or load the current name to check it.",
          503,
        );
  }
}
