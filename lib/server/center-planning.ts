import "server-only";
import type { NextRequest } from "next/server";
import { body, fail, json, sameOrigin } from "../http";
import { loggedInAccount } from "./auth/sessions";
import type { Account } from "./auth/accounts";
import { ApplicationError, reject } from "./errors";
import { entitlementFailure } from "./entitlements/http";

export function centerPlanningRoute(
  service: (
    actor: Account,
    input: Record<string, unknown>,
    write: boolean,
  ) => Promise<unknown>,
) {
  return async function handle(req: NextRequest) {
    if (!sameOrigin(req)) return fail("Request verification failed.", 403);
    try {
      const actor = await loggedInAccount();
      if (!actor) return fail("Sign in required.", 401);
      if (
        actor.role !== "center" ||
        actor.deletedAt ||
        actor.emailVerificationRequired
      )
        return fail("A learning center account is required.", 403);
      if (req.headers.get("x-sat-account") !== actor.id)
        return fail("Account changed. Reopen your workspace.", 409);
      const write = req.method === "POST";
      const input = write
        ? await body(req, 12000).catch(() => reject("Enter a valid request."))
        : Object.fromEntries(req.nextUrl.searchParams);
      if (!write && input.action !== undefined)
        return fail("Submit a verified request.");
      return json(await service(actor, input, write));
    } catch (e) {
      return (
        entitlementFailure(e) ??
        (e instanceof ApplicationError
          ? fail(e.message, e.status)
          : fail("Could not check the classroom records. Try again.", 503))
      );
    }
  };
}
