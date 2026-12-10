import {
  AtomicConflictError,
  retryAtomicUpdate,
} from "../domain/atomic-update.ts";
import {
  defaultWorkspaceExperience,
  isWorkspaceExperience,
  type WorkspaceExperience,
} from "../domain/workspace-experience.ts";
import type { AccountRole } from "../roles.ts";
import type { Account } from "./auth/accounts.ts";
import { ApplicationError } from "./errors.ts";
import type { KeyValueStore } from "./storage/types.ts";

export async function saveWorkspaceExperience(
  store: Pick<KeyValueStore, "get" | "compareAndSet">,
  actor: Pick<Account, "id" | "sessionVersion">,
  input: Record<string, unknown>,
  resolveRole: (account: Account) => Promise<AccountRole>,
): Promise<WorkspaceExperience> {
  const { workspaceExperience, expectedWorkspaceExperience } = input;
  if (
    Object.keys(input).length !== 2 ||
    !isWorkspaceExperience(workspaceExperience) ||
    !isWorkspaceExperience(expectedWorkspaceExperience)
  )
    throw new ApplicationError(
      "Choose a valid student workspace before saving.",
    );

  const accountKey = `user:${actor.id}`;
  try {
    return await retryAtomicUpdate<Account, WorkspaceExperience>(
      () => store.get<Account>(accountKey),
      async (current) => {
        if (
          !current ||
          current.id !== actor.id ||
          (current.sessionVersion ?? 0) !== (actor.sessionVersion ?? 0)
        )
          throw new ApplicationError(
            "Your session changed. Sign in again before switching workspaces.",
            401,
          );
        if ((await resolveRole(current)) !== "student")
          throw new ApplicationError(
            "Workspace selection is available for students.",
            403,
          );
        const selected = defaultWorkspaceExperience(
          current.workspaceExperience,
        );
        if (selected === workspaceExperience) return { result: selected };
        if (selected !== expectedWorkspaceExperience)
          throw new ApplicationError(
            "Your workspace changed elsewhere. Reload your selection before saving.",
            409,
          );
        return {
          result: workspaceExperience,
          next: { ...current, workspaceExperience },
        };
      },
      (previous, next) =>
        previous === null
          ? Promise.resolve(false)
          : store.compareAndSet(accountKey, previous, next),
    );
  } catch (error) {
    if (error instanceof AtomicConflictError)
      throw new ApplicationError(
        "Your account changed while saving. Reload your selection and retry.",
        409,
      );
    throw error;
  }
}
