import { dynamicWorkspaceEnabled } from "@/lib/domain/workspace-experience";
import { entitlements } from "@/lib/server/entitlements";
import type { NextRequest } from "next/server";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { loggedInAccount } from "@/lib/server/auth/sessions";
import { advanceSetup, sessionSetup } from "@/lib/domain/account-setup";
import { kvGet, kvCompareAndSet, rateLimited } from "@/lib/server/storage";
import type { Account } from "@/lib/server/auth/accounts";

export async function PUT(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount({centerReview:true});
    if (!actor) return fail("Your session expired. Sign in again.", 401);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Reopen your account.", 409);
    if (await rateLimited("setup:" + actor.id, 40, 300))
      return fail("Try again in a few minutes.", 429);
    const input = await body(req, 1024).catch(() => null);
    if (!input) return fail("Invalid setup details.");
    const key = "user:" + actor.id;
    // Re-read the raw role. Session roles can include resolved administrator grants.
    const current = await kvGet<Account>(key);
    if (
      !current?.setup ||
      !current.emailVerifiedAt ||
      current.emailVerificationRequired ||
      current.sessionVersion !== actor.sessionVersion
    )
      return fail("Account setup is unavailable.", 403);
    const setup = advanceSetup(current.setup, input);
    if (!setup || !(await kvCompareAndSet(key, current, { ...current, setup })))
      return fail("Setup changed elsewhere. Reload to continue.", 409);
    return json({ setup: sessionSetup(setup) });
  } catch {
    return fail("Setup could not be saved. Please try again.", 503);
  }
}

// Show the student registration baseline only. Account-specific grants are
// resolved separately after authentication and rechecked on every mutation.
export async function GET(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const access = await entitlements.snapshot({
      id: "registration-baseline",
      role: "student",
    });
    return json({ ...access.workspaces, dynamic: dynamicWorkspaceEnabled && access.workspaces.dynamic });
  } catch {
    return fail("Could not check workspace access. Try again.", 503);
  }
}
