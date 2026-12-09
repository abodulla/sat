import { loggedInAccount } from "@/lib/cloud";
import { fail, json } from "@/lib/http";
import { billing } from "@/lib/server/billing";
import { billingFailure } from "@/lib/server/billing/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (actor.role !== "admin")
      return fail("Administrator access required.", 403);
    return json(await billing.adminOverview(actor));
  } catch (error) {
    return billingFailure(error);
  }
}
