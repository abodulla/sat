import "server-only";
import { loggedInAccount } from "./auth/sessions";
import { kvGet, kvCompareAndSet, kvSetNX, rateLimited } from "./storage";
import {
  applyOperation,
  emptyOperations,
  OperationError,
  type Operations,
  type Command,
} from "../domain/service-operations";
import { retryAtomicUpdate } from "../domain/atomic-update";
import { workspaceRevision } from "../domain/workspace-revisions";
import { recoveryRehearsal } from "./recovery-rehearsal";
const key = "admin-operations:v1";
const read = () => kvGet<Operations>(key);
export const operations = async () => (await read()) ?? emptyOperations();

export async function runOperation(input: Command, by: string) {
  const at = new Date().toISOString();
  const digest = workspaceRevision(input);
  let rehearsal;
  if (input.action === "rehearse") {
    if (input.isolated !== true)
      throw new OperationError("Confirm the isolated rehearsal.");
    const state = await operations();
    if (
      state.audit.some((a) => a.id === input.id) ||
      state.revision !== input.revision
    )
      return applyOperation(state, input, by, at, digest);
    if (await rateLimited("isolated-rehearsal:" + by, 6, 300))
      throw new OperationError(
        "Rehearsal limit reached. Try again in five minutes.",
        429,
      );
    rehearsal = await recoveryRehearsal(at);
  }
  const result = rehearsal;
  return retryAtomicUpdate<Operations, Operations>(
    read,
    (old) => {
      const next = applyOperation(
        old ?? emptyOperations(),
        input,
        by,
        at,
        digest,
        result,
      );
      return old === next ? { result: next } : { result: next, next };
    },
    async (previous, next) => {
      const actor = await loggedInAccount();
      if (actor?.role !== "admin" || actor.id !== by)
        throw new OperationError(
          "Administrator access changed. Reopen the workspace.",
          403,
        );
      return previous
        ? kvCompareAndSet(key, previous, next)
        : kvSetNX(key, next);
    },
  );
}
