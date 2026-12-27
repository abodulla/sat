import "server-only";
import type { Account } from "./auth/accounts";
import { miniHolds } from "./active-mini-exams";
import { recordOutcome } from "./provider-cost";
import type { ModelService } from "../domain/provider-cost";
import { hashToken } from "./auth/credentials";
import { kvSetNX } from "./storage";
import { ApplicationError } from "./errors";
import { loggedInAccount, getWorkspace } from "../cloud";
export async function checkStudyWindow(actor: Account) {
  if (actor.role !== "student") return;
  if ((await miniHolds.questions(actor.id)).size)
    throw new ApplicationError("Finish your mini exam first.", 409);
  if ((await getWorkspace(actor.id)).activeExam)
    throw new ApplicationError(
      "Finish or leave the saved exam before using study assistance.",
      409,
    );
}

/** Browser retries carry the original UUID. Legacy requests may omit it. */
export async function claimGeneration(
  actor: Account,
  action: string,
  id: unknown,
) {
  if (id === undefined) return;
  if (
    typeof id !== "string" ||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)
  )
    throw new ApplicationError("Invalid request identifier.");
  const key =
    "generation:" + hashToken(actor.id + ":" + action + ":" + id.toLowerCase());
  if (!(await kvSetNX(key, true, 86400))) {
    const service = action === "draft" ? "drafts" : action === "transcribe" ? "tutor" : action;
    if (service === "drafts" || service === "tutor" || service === "agent" || service === "coach")
      await recordOutcome(service, "duplicate");
    throw new ApplicationError(
      "This request has already been received. Check your conversation before sending a new message.",
      409,
    );
  }
}

export async function confirmActor(actor: Account) {
  const current = await loggedInAccount();
  if (!current || current.id !== actor.id || current.role !== actor.role)
    throw new ApplicationError(
      "Account access changed during the response.",
      403,
    );
  await checkStudyWindow(current);
  return current;
}

// Observe completed requests once. Keep provider cost estimates separate from
// commercial allowance consumption and the hourly abuse-prevention throttle.
export async function observeGeneration<T extends Response>(
  service: ModelService,
  response: Promise<T>,
): Promise<T> {
  const result = await response;
  if (result.status === 429) await recordOutcome(service, "quota");
  else if (result.status === 503) await recordOutcome(service, "unavailable");
  else if (result.ok) {
    if (service !== "tutor") await recordOutcome(service, "delivered");
    else {
      const { mode, reason } = await result.clone().json();
      if (mode === "ai") await recordOutcome(service, "delivered");
      else if (reason === "plan-limit") await recordOutcome(service, "quota");
      else if (reason === "provider-unavailable" || reason === "not-configured")
        await recordOutcome(service, "unavailable");
    }
  }
  return result;
}
