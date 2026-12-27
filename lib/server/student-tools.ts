import "server-only";
import type { NextRequest } from "next/server";
import { body, fail, json, sameOrigin } from "../http";
import { loggedInAccount } from "../cloud";
import type { Account } from "./auth/accounts";
import { checkStudyWindow } from "./ai-requests";
import { chatEligible } from "../domain/student-chat";
import { ApplicationError } from "./errors";
import { miniHolds } from "./active-mini-exams";
import { entitlementFailure } from "./entitlements/http";
import { rateLimited } from "./storage";

export async function studentWindow(actor: Account) {
  await checkStudyWindow(actor);
  if ((await miniHolds.questions(actor.id)).size)
    throw new ApplicationError("Finish your mini exam first.", 409);
}
export async function studentTool(
  req: NextRequest,
  tool: "peers" | "transcribe",
  run: (actor: Account, input: Record<string, unknown>) => Promise<unknown>,
) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (!chatEligible(actor))
      return fail("Verified student access required.", 403);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Reopen your account.", 409);
    if (
      await rateLimited(
        "student-tool:" + tool + ":" + actor.id,
        tool === "peers" ? 100 : 15,
        60,
      )
    )
      return fail("Too many requests. Try again shortly.", 429);
    await studentWindow(actor);
    const input = await body(req, tool === "peers" ? 2048 : 2800000).catch(
      () => null,
    );
    if (!input) return fail("Invalid request or file too large.");
    return json(await run(actor, input));
  } catch (e) {
    return (
      entitlementFailure(e) ??
      (e instanceof ApplicationError
        ? fail(e.message, e.status)
        : fail("Service unavailable. Please retry.", 503))
    );
  }
}
