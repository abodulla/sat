import { loggedInAccount } from "@/lib/cloud";
import { accountContextConflict, fail, json } from "@/lib/http";
import { billing } from "@/lib/server/billing";
import { billingFailure } from "@/lib/server/billing/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request:Request) {
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    const conflict = accountContextConflict(request,actor.id);
    if (conflict) return conflict;
    return json(await billing.summary(actor));
  } catch (error) {
    return billingFailure(error);
  }
}
