import type { NextRequest } from "next/server";
import { json } from "@/lib/http";
import { billing } from "@/lib/server/billing";
import { billingBody, billingFailure } from "@/lib/server/billing/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Paymob is an external caller: authorize by HMAC, never by a browser/session. */
export async function POST(req: NextRequest) {
  try {
    const input = await billingBody(req, 100_000);
    // Saved-card tokens are intentionally unused and never persisted.
    if (input.type === "TOKEN") return json({ received: true, ignored: true });
    await billing.callback(input, req.nextUrl.searchParams.get("hmac"));
    return json({ received: true });
  } catch (error) {
    return billingFailure(error);
  }
}
