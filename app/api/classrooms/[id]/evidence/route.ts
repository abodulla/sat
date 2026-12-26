import type { NextRequest } from "next/server";
import {
  accountContextConflict,
  body,
  fail,
  json,
  sameOrigin,
} from "@/lib/http";
import { loggedInAccount } from "@/lib/cloud";
import { teachingEvidence } from "@/lib/server/teaching-evidence";
import { entitlementFailure } from "@/lib/server/entitlements/http";
import { ApplicationError } from "@/lib/server/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
async function evidence(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (request.method === "POST" && !sameOrigin(request))
    return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in to see classroom work.", 401);
    if (!request.headers.has("x-sat-account"))
      return fail("Reopen this classroom.", 403);
    const conflict = accountContextConflict(request, actor.id);
    if (conflict) return conflict;
    const { id } = await params;
    if (!/^[a-f\d-]{36}$/i.test(id)) return fail("Invalid classroom.", 400);
    const input =
      request.method === "POST"
        ? await body(request, 6000).catch(() => null)
        : undefined;
    if (input === null) return fail("Invalid request.", 400);
    return json(await teachingEvidence(id, actor, input));
  } catch (error) {
    return (
      entitlementFailure(error) ??
      (error instanceof ApplicationError
        ? fail(error.message, error.status)
        : fail("Could not refresh the classroom. Try again.", 503))
    );
  }
}
export { evidence as GET, evidence as POST };
