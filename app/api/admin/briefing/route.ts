import type { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { fail, json } from "@/lib/http";
import { adminBriefing } from "@/lib/server/admin-briefing";

export async function GET(req: NextRequest) {
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (actor.role !== "admin")
      return fail("Administrator access required.", 403);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Reopen your workspace.", 409);
    const report = await adminBriefing(actor, req);
    const fresh = await loggedInAccount();
    if (fresh?.id !== actor.id || fresh.role !== "admin")
      return fail("Account changed.", 403);
    return json(report);
  } catch {
    return fail(
      "Briefing unavailable. Refresh to check current responsibilities.",
      503,
    );
  }
}
