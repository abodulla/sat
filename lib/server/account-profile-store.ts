import {
  retryAtomicUpdate,
  AtomicConflictError,
} from "../domain/atomic-update.ts";
import {
  AccountProfileError,
  changeAccountName,
  parseAccountProfileInput,
} from "../domain/account-profile.ts";
import type { Account } from "./auth/accounts.ts";
import type { KeyValueStore } from "./storage/types.ts";

/** The caller must authenticate actor from the current server session. */
export async function updateAccountProfile(
  store: Pick<KeyValueStore, "get" | "compareAndSet">,
  actor: Pick<Account, "id" | "sessionVersion">,
  input: Record<string, unknown>,
): Promise<Account> {
  const parsed = parseAccountProfileInput(input);
  try {
    return await retryAtomicUpdate<Account, Account>(
      () => store.get<Account>(`user:${actor.id}`),
      (current) => changeAccountName(current, actor, parsed),
      (previous, next) =>
        previous === null
          ? Promise.resolve(false)
          : store.compareAndSet(`user:${actor.id}`, previous, next),
    );
  } catch (error) {
    if (error instanceof AtomicConflictError)
      throw new AccountProfileError(
        "Your account changed repeatedly while saving. Load the current name and retry.",
        409,
      );
    throw error;
  }
}
