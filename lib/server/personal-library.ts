import "server-only";
import { kvCompareAndSet, kvGet, kvSetNX } from "./storage";
import { retryAtomicUpdate } from "../domain/atomic-update";
import {
  snapshotOf,
  updateLibrary,
  type LibraryRecords,
  type LibrarySnapshot,
} from "../domain/personal-library";
import { reject } from "./errors";

const key = (accountId: string) => "personal-library:v1:" + accountId;
const read = (accountId: string) => kvGet<LibraryRecords>(key(accountId));
export async function personalLibrary(accountId: string) {
  return (await read(accountId))?.entries ?? [];
}
export async function saveLibrary(
  accountId: string,
  input: Record<string, unknown>,
) {
  return retryAtomicUpdate<LibraryRecords, LibraryRecords["entries"]>(
    () => read(accountId),
    (previous) => {
      const next = updateLibrary(previous, input, new Date().toISOString());
      return {
        next: next === previous ? undefined : next,
        result: next.entries,
      };
    },
    (previous, next) =>
      previous
        ? kvCompareAndSet(key(accountId), previous, next)
        : kvSetNX(key(accountId), next),
  );
}
export async function shareableLibrary(accountId: string) {
  return (await personalLibrary(accountId)).flatMap(
    ({ kind, title, id, version }) =>
      kind === "handbook" ? [] : [{ kind, title, id, version }],
  );
}
export async function librarySnapshot(
  accountId: string,
  id: string,
  version: number,
): Promise<LibrarySnapshot> {
  const entry = (await personalLibrary(accountId)).find(
    (item) => item.id === id,
  );
  if (!entry || entry.version !== version)
    reject("Choose the current version in your library.", 409);
  return snapshotOf(entry);
}
