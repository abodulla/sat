import type { Data } from "../../domain/types.ts";
import type { Account } from "./accounts.ts";
import type { KeyValueStore } from "../storage/types.ts";

type RegistrationStore = Pick<KeyValueStore, "get" | "setIfAbsent">;

/** A provider may commit a conditional write before its response is lost. */
async function createOrConfirm<T>(
  store: RegistrationStore,
  key: string,
  value: T,
): Promise<boolean> {
  try {
    if (await store.setIfAbsent(key, value)) return true;
  } catch (error) {
    // A read-back may confirm our own write, but must never conceal an
    // unresolved provider failure or accept a different account's value.
    const saved = await store.get<T>(key).catch(() => null);
    if (JSON.stringify(saved) === JSON.stringify(value)) return true;
    throw error;
  }
  return JSON.stringify(await store.get<T>(key)) === JSON.stringify(value);
}

/**
 * Persist the pending account before publishing its email lookup. A failed
 * account write therefore cannot reserve an address that cannot sign in or
 * receive another verification link. Both writes are conditional: existing
 * users and email ownership are never replaced or deleted.
 *
 * If another registration wins the email claim, this attempt may leave an
 * unindexed pending record. It has no email lookup, session, or verification
 * token and is never added to the directory. Retaining it is safer than an
 * unconditional rollback that could delete a successful concurrent write.
 */
export async function persistRegistration(
  store: RegistrationStore,
  emailKey: string,
  account: Account,
  initialWorkspace?: Data,
): Promise<boolean> {
  if ((await store.get<string>(emailKey)) !== null) return false;
  if (!(await createOrConfirm(store, "user:" + account.id, account)))
    throw new Error("The private account record could not be created safely.");
  if (initialWorkspace && !(await createOrConfirm(store, "workspace:" + account.id, initialWorkspace)))
    throw new Error("The initial study workspace could not be created safely.");
  return createOrConfirm(store, emailKey, account.id);
}
