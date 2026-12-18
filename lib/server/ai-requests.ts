import "server-only";
import { hashToken } from "./auth/credentials";
import { kvSetNX } from "./storage";
import { ApplicationError } from "./errors";
import { loggedInAccount, getWorkspace } from "../cloud";
export async function checkStudyWindow(actor: Account) {
  if (actor.role === "student" && (await getWorkspace(actor.id)).activeExam)
    throw new ApplicationError(
      "Finish or leave the saved exam before using study assistance.",
      409,
    );
}
import type { Account } from "./auth/accounts";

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
  if (!(await kvSetNX(key, true, 86400)))
    throw new ApplicationError(
      "This request has already been received. Check your conversation before sending a new message.",
      409,
    );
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
