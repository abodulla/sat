import "server-only";
import { kvGet, kvSetNX, kvCompareAndSet } from "./storage";
import { retryAtomicUpdate } from "../domain/atomic-update";
import { ACCOUNT_INDEX_BUCKETS } from "../domain/account-directory";
import {
  reconcilePermissions,
  type PermissionEvent,
} from "../domain/permissions";
import type { Classroom } from "../academy";

// Events without an existing classroom (including denied attempts) have their own
// private, bounded journal. No request bodies, names, addresses or session IDs.
const key = "permission-events:v1";
export async function appendDecision(event: PermissionEvent) {
  await retryAtomicUpdate<PermissionEvent[], void>(
    () => kvGet(key),
    (old) => ({
      next: [event, ...(old ?? [])].slice(0, 500),
      result: undefined,
    }),
    (old, next) => (old ? kvCompareAndSet(key, old, next) : kvSetNX(key, next)),
  );
}
export async function permissionHistory() {
  const shards = await Promise.all(
    ACCOUNT_INDEX_BUCKETS.map((b) =>
      kvGet<{ id: string; createdAt: string }[]>(
        "academy-admin-directory:v1:" + b,
      ),
    ),
  );
  const recent = shards
    .flatMap((s) => s ?? [])
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 50);
  const events = (await kvGet<PermissionEvent[]>(key)) ?? [];
  const records = await Promise.all(
    recent.map(async (ref) => {
      const room = await kvGet<Classroom>("academy-room:" + ref.id);
      if (!room) return [];
      // Project deadlines even before the reviewer next visits the workspace.
      reconcilePermissions(room);
      return room.permissionHistory ?? [];
    }),
  );
  return [...events, ...records.flat()].sort((a, b) => b.at - a.at);
}
