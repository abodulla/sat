import type { NextRequest } from "next/server";
import { body, json, sameOrigin } from "../../http";
import { loggedInAccount } from "../auth/sessions";
import { ApplicationError } from "../errors";
import type { FeatureId } from "../../domain/entitlements";
import type { Account } from "../auth/accounts";
import { entitlements, entitlementActor } from "./index";
import { EntitlementFailure } from "./policy";

export function entitlementFailure(error: unknown): Response | undefined {
  if (error instanceof EntitlementFailure)
    return json(
      {
        error: error.message,
        code: error.code,
        ...(error.feature ? { feature: error.feature } : {}),
        ...(error.usage ? { usage: error.usage } : {}),
      },
      error.status,
    );
  return undefined;
}

export async function commercialRequest(
  request: NextRequest,
  options: { admin?: boolean; write?: boolean },
  action: (actor: ReturnType<typeof entitlementActor>) => Promise<unknown>,
) {
  if (options.write && !sameOrigin(request))
    return json(
      { error: "Request verification failed.", code: "scope_forbidden" },
      403,
    );
  try {
    const account = await loggedInAccount();
    if (!account)
      return json({ error: "Sign in required.", code: "unauthenticated" }, 401);
    if (options.admin && account.role !== "admin")
      return json(
        { error: "Administrator access required.", code: "role_forbidden" },
        403,
      );
    const expected = request.headers.get("x-sat-account");
    if (!expected)
      return json(
        {
          error: "Reopen your workspace before continuing.",
          code: "invalid_request",
        },
        400,
      );
    if (expected !== account.id)
      return json(
        {
          error: "The signed-in account changed. Reopen the correct workspace.",
          code: "conflict",
        },
        409,
      );
    const result = await action(entitlementActor(account));
    // Coverage can involve several independent reads after authorization.
    if (options.admin) {
      const current = await loggedInAccount();
      if (current?.id !== account.id || current.role !== "admin")
        throw new EntitlementFailure(
          "role_forbidden",
          "Administrator access changed.",
          403,
        );
    }
    return json(result);
  } catch (error) {
    return (
      entitlementFailure(error) ??
      (error instanceof ApplicationError && error.status === 404
        ? json({ error: error.message, code: "invalid_request" }, 404)
        : json(
            {
              error:
                "Plan access is temporarily unavailable. Try again shortly.",
              code: "unavailable",
            },
            503,
          ))
    );
  }
}

export async function commercialBody(request: NextRequest) {
  try {
    return await body(request, 24_000);
  } catch {
    throw new EntitlementFailure(
      "invalid_request",
      "Enter a valid plan or preference request.",
      400,
    );
  }
}

/** Existing handlers keep their resource and role checks ahead of each gated action. */
export async function requireFeature(
  account: Account,
  feature: FeatureId,
  consume = false,
) {
  try {
    return await entitlements.require(entitlementActor(account), feature, {
      consume,
    });
  } catch (error) {
    if (error instanceof EntitlementFailure) throw error;
    throw new EntitlementFailure(
      "unavailable",
      "Plan access is temporarily unavailable. Try again shortly.",
      503,
      feature,
    );
  }
}

/** Browser GETs can carry a session on a cross-origin navigation. */
export function verifyMeteredRead(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site === "cross-site" || site === "same-site")
    throw new EntitlementFailure(
      "scope_forbidden",
      "Open your SAT Studio workspace before using this feature.",
      403,
    );
}
