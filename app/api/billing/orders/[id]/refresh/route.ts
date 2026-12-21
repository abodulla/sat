import type { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { fail, json, sameOrigin } from "@/lib/http";
import { billing } from "@/lib/server/billing";
import { billingFailure } from "@/lib/server/billing/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    return json(await billing.refresh(actor, (await context.params).id));
  } catch (error) {
    return billingFailure(error);
  }
}
