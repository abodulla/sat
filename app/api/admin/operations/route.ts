import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import {
  accountContextConflict,
  body,
  fail,
  json,
  sameOrigin,
} from "@/lib/http";
import { operations, runOperation } from "@/lib/server/service-operations";
import { OperationError } from "@/lib/domain/service-operations";
import { lastObservation } from "@/lib/server/service-monitoring";
import { checkStorage } from "@/lib/server/storage";
import type { Operations, Report } from "@/lib/domain/service-operations";
async function report(state: Operations): Promise<Report> {
  const [email, ai, passed] = await Promise.all([
    lastObservation("email"),
    lastObservation("ai"),
    checkStorage().catch(() => false),
  ]);
  const at = new Date().toISOString();
  return {
    ...state,
    observed: {
      email,
      ai,
      storage: {
        at,
        passed,
        lastSuccess: passed ? at : state.checks.storage?.lastSuccess,
      },
    },
  };
}
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in to access administration.", 401);
    if (actor.role !== "admin")
      return fail("Administrator access required.", 403);
    const conflict = accountContextConflict(req, actor.id);
    if (conflict) return conflict;
    return json(await report(await operations()));
  } catch {
    return fail("Service records are unavailable. Retry shortly.", 503);
  }
}
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in to access administration.", 401);
    if (actor.role !== "admin")
      return fail("Administrator access required.", 403);
    const conflict = accountContextConflict(req, actor.id);
    if (conflict) return conflict;
    if (!req.headers.get("x-sat-account"))
      return fail("Reopen the administrator workspace.", 409);
    const input = await body(req, 4096).catch(() => null);
    if (!input) return fail("Invalid service request.");
    return json(await report(await runOperation(input, actor.id)));
  } catch (error) {
    if (error instanceof OperationError)
      return fail(error.message, error.status);
    return fail(
      "Operation could not be verified. Reload before retrying.",
      503,
    );
  }
}
