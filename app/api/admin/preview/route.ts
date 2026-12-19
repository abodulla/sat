import type { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { fail, json, sameOrigin } from "@/lib/http";
import { rolePreview } from "@/lib/server/role-preview";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  const actor = await loggedInAccount();
  if (!actor) return fail("Sign in required.", 401);
  if (actor.role !== "admin")
    return fail("Administrator access required.", 403);
  if (req.headers.get("x-sat-account") !== actor.id)
    return fail("Account changed.", 409);
  return json({ document: rolePreview() });
}
