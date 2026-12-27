import type { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { accountContextConflict, fail, json, sameOrigin } from "@/lib/http";
import { billing } from "@/lib/server/billing";
import { billingBody, billingFailure } from "@/lib/server/billing/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (actor.role !== "admin")
      return fail("Administrator access required.", 403);
    const conflict = accountContextConflict(req, actor.id);
    if (conflict) return conflict;
    return json(await billing.adminPlans(actor));
  } catch (error) {
    return billingFailure(error);
  }
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (actor.role !== "admin")
      return fail("Administrator access required.", 403);
    const conflict = accountContextConflict(req, actor.id);
    if (conflict) return conflict;
    const input = await billingBody(req);
    return json(
      await billing.savePlan(actor, input.expectedRevision, input.plan),
    );
  } catch (error) {
    return billingFailure(error);
  }
}
