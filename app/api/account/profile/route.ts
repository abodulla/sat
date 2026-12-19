import {recordDeniedPromotion} from "@/lib/server/admin-lifecycle";
import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { publicSessionAccount, resolvedAccountRole } from "@/lib/server/auth/accounts";
import { storage, rateLimited } from "@/lib/server/storage";
import { updateAccountProfile } from "@/lib/server/account-profile-store";
import { AccountProfileError } from "@/lib/domain/account-profile";
import {
  accountContextConflict,
  body,
  fail,
  json,
  sameOrigin,
} from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in to view your account profile.", 401);
    const conflict = accountContextConflict(request, actor.id);
    if (conflict) return conflict;
    return json({ user: publicSessionAccount(actor, actor.role) });
  } catch {
    return fail("Your account profile is temporarily unavailable.", 503);
  }
}

export async function PUT(request: NextRequest) {
  if (!sameOrigin(request)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in to update your account profile.", 401);
    const conflict = accountContextConflict(request, actor.id);
    if (conflict) return conflict;
    if (await rateLimited(`account-profile:${actor.id}`, 30, 300))
      return fail("Too many profile changes. Please try again shortly.", 429);
    let input: Record<string, unknown>;
    try {
      input = await body(request, 2048);
    } catch {
      return fail("Enter a valid account profile request.", 400);
    }
    if(input.role!==undefined)await recordDeniedPromotion(actor,input.role);
    const updated = await updateAccountProfile(storage, actor, input);
    return json({
      user: publicSessionAccount(updated, await resolvedAccountRole(updated)),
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
