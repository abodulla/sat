import type { KeyValueStore } from "./storage/types.ts";
import { retryAtomicUpdate } from "../domain/atomic-update.ts";
import { randomUUID } from "node:crypto";
import { reviewedSatDates } from "./reviewed-sat-dates.ts";
import { dispatch, reconcileBoard, type FamilyBoardData } from "../domain/family-board.ts";
import {
  guardianPermissions,
  type ConsentRecord,
} from "../domain/consent-links.ts";

type Pair = { learner: string; guardian: string };
type Principal = {
  id: string;
  role?: string;
  suspended?: boolean;
  deletedAt?: string;
  emailVerificationRequired?: boolean;
};
const index = "family-schedules:v1";

// Only local development registers pairs. No addresses, academic content,
// dates or tokens are copied to the scheduler.
export function registerSchedule(store: KeyValueStore, pair: Pair) {
  return retryAtomicUpdate<Pair[], void>(
    () => store.get(index),
    (old) => {
      if (
        old?.some(
          (p) => p.learner === pair.learner && p.guardian === pair.guardian,
        )
      )
        return { result: undefined };
      return { next: [...(old ?? []), pair], result: undefined };
    },
    (old, next) =>
      old
        ? store.compareAndSet(index, old, next)
        : store.setIfAbsent(index, next),
  );
}

export async function deliverDue(store: KeyValueStore, now = Date.now) {
  let delivered = 0,
    failed = 0;
  for (const { learner, guardian } of (await store.get<Pair[]>(index)) ?? []) {
    try {
      const current = async () => {
        const [child, parent] = await Promise.all(
          [learner, guardian].map((id) => store.get<Principal>("user:" + id)),
        );
        if (
          child?.id !== learner ||
          parent?.id !== guardian ||
          child?.role !== "student" ||
          parent?.role !== "parent" ||
          [child, parent].some(
            (a) =>
              !a || a.suspended || a.deletedAt || a.emailVerificationRequired,
          )
        )
          return;
        const links = await store.get<ConsentRecord[]>(
          "consent-links:v1:parent:" + learner,
        );
        return links?.find(
          (l) => l.actorId === guardian && l.status === "approved",
        );
      };
      const grant = await current();
      if (!grant) continue;
      const key = [
        "family-board:v1",
        learner,
        guardian,
        grant.requestedAt,
      ].join(":");
      delivered += await retryAtomicUpdate<FamilyBoardData, number>(
        () => store.get(key),
        async (board) => {
          if (!board?.prefs) return { result: 0 };
          const reviews = await reviewedSatDates(store);
          const live = await current();
          if (
            !live ||
            live.requestedAt !== grant.requestedAt ||
            live.updatedAt !== grant.updatedAt
          )
            return { result: 0 };
          const at = now();
          const allowed = guardianPermissions(live, at);
          const withdrawn = reconcileBoard(board, allowed, live.calendarEpoch, reviews, randomUUID());
          const sent = dispatch(board, allowed, at, [...reviews.keys()]);
          return { result: sent ? 1 : 0, next: sent || withdrawn ? board : undefined };
        },
        (old, next) => store.compareAndSet(key, old, next),
      );
    } catch {
      // One failed recipient cannot prevent the next recipient's delivery.
      // The next sweep rereads grants and retries the conditional write.
      failed++;
    }
  }
  return { delivered, failed };
}
