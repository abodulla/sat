import type { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { fail, sameOrigin } from "@/lib/http";
import { handleCatalog } from "@/lib/server/catalog-review";
import {
  entitlementFailure,
  requireFeature,
} from "@/lib/server/entitlements/http";

async function handle(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (actor.role !== "instructor")
      return fail("Instructor access required.", 403);
    await requireFeature(actor, "questions.bank");
    return await handleCatalog(req, actor);
  } catch (e) {
    return (
      entitlementFailure(e) ?? fail("Quality reports are unavailable.", 503)
    );
  }
}
export { handle as GET, handle as POST };
