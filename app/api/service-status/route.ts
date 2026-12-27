import { loggedInAccount } from "@/lib/cloud";
import { accountContextConflict, fail, json } from "@/lib/http";
import { serviceStatus } from "@/lib/domain/service-operations";
import { operations } from "@/lib/server/service-operations";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Manual, signed-in read. Never use a caller-provided role or audience. */
export async function GET(req: Request) {
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in to read service updates.", 401);
    const conflict = accountContextConflict(req, actor.id);
    if (conflict) return conflict;
    return json(serviceStatus(await operations(), actor.role ?? ""));
  } catch {
    return fail("Service updates are unavailable. Retry shortly.", 503);
  }
}
