import {
  AtomicConflictError,
  retryAtomicUpdate,
} from "../domain/atomic-update.ts";
import {
  parseWorkspaceAppearance,
  readWorkspaceAppearance,
  type WorkspaceAppearanceSnapshot,
} from "../domain/workspace-appearance.ts";
import type { AccountRole } from "../roles.ts";
import type { Account } from "./auth/accounts.ts";
import { ApplicationError } from "./errors.ts";
import type { KeyValueStore } from "./storage/types.ts";

export async function saveWorkspaceAppearance(
  store: Pick<KeyValueStore, "get" | "compareAndSet">,
  actor: Pick<Account, "id" | "sessionVersion">,
  input: Record<string, unknown>,
  resolveRole: (account: Account) => Promise<AccountRole>,
): Promise<WorkspaceAppearanceSnapshot> {
  const { expectedRevision } = input;
  if (
    Object.keys(input).length !== 2 ||
    typeof expectedRevision !== "number" ||
    !Number.isSafeInteger(expectedRevision) ||
    expectedRevision < 0
  )
    throw new ApplicationError("Enter a valid appearance revision.");

  let appearance;
  try {
    appearance = parseWorkspaceAppearance(input.appearance);
  } catch {
    throw new ApplicationError("Choose valid workspace appearance settings.");
  }
  const key = "user:" + actor.id;
  try {
    return await retryAtomicUpdate<Account, WorkspaceAppearanceSnapshot>(
      () => store.get<Account>(key),
      async (current) => {
        if (
          !current ||
          current.id !== actor.id ||
          (current.sessionVersion ?? 0) !== (actor.sessionVersion ?? 0)
        )
          throw new ApplicationError(
            "Your session changed. Sign in again before saving.",
            401,
          );
        if ((await resolveRole(current)) !== "student")
          throw new ApplicationError(
            "Workspace appearance is available for students.",
            403,
          );

        const latest = readWorkspaceAppearance(current.workspaceAppearance);
        if (JSON.stringify(latest.appearance) === JSON.stringify(appearance))
          return { result: latest };
        if (latest.revision !== expectedRevision)
          throw new ApplicationError(
            "Your appearance settings changed in another tab. Load the saved settings before trying again.",
            409,
          );

        const next = { appearance, revision: latest.revision + 1 };
        return {
          next: { ...current, workspaceAppearance: next },
          result: next,
        };
      },
      (previous, next) =>
        previous === null
          ? Promise.resolve(false)
          : store.compareAndSet(key, previous, next),
    );
  } catch (error) {
    if (error instanceof AtomicConflictError)
      throw new ApplicationError(
        "Your account changed while saving. Load the saved settings and retry.",
        409,
      );
    throw error;
  }
}
