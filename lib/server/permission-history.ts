import "server-only";
import { currentRegister } from "./administrative-duties";
import { kvGet, kvSetNX, kvCompareAndSet } from "./storage";
import { retryAtomicUpdate } from "../domain/atomic-update";
import { ACCOUNT_INDEX_BUCKETS } from "../domain/account-directory";
import {
  reconcilePermissions,
  type PermissionEvent,
} from "../domain/permissions";
import type { Classroom } from "../academy";

// Register the reference before changing the account. Failed writes cannot
// fabricate a decision: the account CAS remains its sole source of truth.
const accountIndex = "recent-permission-accounts:v1";
export async function indexDecisionAccount(id: string) {
  await retryAtomicUpdate<string[], void>(
    () => kvGet(accountIndex),
    (old) => ({
      next: [id, ...(old ?? []).filter((item) => item !== id)].slice(0, 50),
      result: undefined,
    }),
    (old, next) =>
      old
        ? kvCompareAndSet(accountIndex, old, next)
        : kvSetNX(accountIndex, next),
  );
}
export async function decisionAccounts() {
  return (await kvGet<string[]>(accountIndex)) ?? [];
}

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
      // Commit both the event and the cycle marker, even when activity is
      // the first screen to notice the deadline.
      if (!reconcilePermissions(room)) return room.permissionHistory ?? [];
      const key = "academy-room:" + ref.id;
      return retryAtomicUpdate<Classroom, PermissionEvent[]>(
        () => kvGet<Classroom>(key),
        (current) => {
          if (!current) return { result: [] };
          const changed = reconcilePermissions(current);
          return {
            next: changed ? current : undefined,
            result: current.permissionHistory ?? [],
          };
        },
        (old, next) => kvCompareAndSet(key, old, next),
      );
    }),
  );
  return [
    ...events,
    ...(await currentRegister()).events,
    ...records.flat(),
  ].sort((a, b) => b.at - a.at);
}
