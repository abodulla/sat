import type { MockExamResult } from "../domain/exam-types.ts";
import { retryAtomicUpdate } from "../domain/atomic-update.ts";
import type { KeyValueStore } from "./storage/types.ts";
import type { ExamHistoryStore } from "./exam-history-store.ts";

type CompletionSession = {
  id: string;
  ownerId?: string;
  result: MockExamResult | null;
};
const pendingKey = (userId: string) => "exam-completion-pending:" + userId;
const sessionKey = (id: string) => "mock-exam:" + id;

export class ExamCompletionUnavailableError extends Error {
  constructor() {
    super(
      "Exam completion is waiting for storage confirmation. Saved answers are preserved; retry or reopen your exam.",
    );
    this.name = "ExamCompletionUnavailableError";
  }
}

/** A discoverable completion intent precedes the non-expiring terminal CAS. */
export class ExamCompletionStore {
  private readonly store: KeyValueStore;
  private readonly history: ExamHistoryStore;
  constructor(store: KeyValueStore, history: ExamHistoryStore) {
    this.store = store;
    this.history = history;
  }

  private async index(userId: string, id: string, include: boolean) {
    await retryAtomicUpdate<string[], void>(
      () => this.store.get<string[]>(pendingKey(userId)),
      (previous) => {
        const ids = previous ?? [];
        if (ids.includes(id) === include) return { result: undefined };
        return {
          next: include ? [...ids, id] : ids.filter((value) => value !== id),
          result: undefined,
        };
      },
      (previous, next) =>
        previous === null
          ? this.store.setIfAbsent(pendingKey(userId), next)
          : this.store.compareAndSet(pendingKey(userId), previous, next),
    );
  }

  async commit<T extends CompletionSession>(
    userId: string,
    previous: T,
    next: T,
  ): Promise<boolean> {
    if (
      !next.result ||
      previous.id !== next.id ||
      next.result.id !== next.id ||
      (previous.ownerId && previous.ownerId !== userId) ||
      (next.ownerId && next.ownerId !== userId)
    )
      throw new Error("Exam completion ownership could not be verified.");
    await this.index(userId, next.id, true);
    const durable = { ...next, ownerId: userId };
    // No TTL: a terminal result remains recoverable if the archive write, its
    // index publication, or the response fails. Active attempts keep their TTL.
    try {
      return await this.store.compareAndSet(
        sessionKey(next.id),
        previous,
        durable,
      );
    } catch (error) {
      try {
        if (
          JSON.stringify(await this.store.get(sessionKey(next.id))) ===
          JSON.stringify(durable)
        )
          return true;
      } catch {}
      throw error;
    }
  }

  async recoverOne(userId: string, id: string) {
    const session = await this.store.get<CompletionSession>(sessionKey(id));
    if (!session) {
      // The terminal CAS never committed. Only still-active sessions can expire.
      await this.index(userId, id, false);
      return;
    }
    if (session.ownerId && session.ownerId !== userId) {
      // Two valid legacy bearer requests may race to pin ownership. The losing
      // account keeps no access, but its abandoned reference must not block login.
      await this.index(userId, id, false);
      return;
    }
    if (!session.result) return; // A concurrent final submission is still committing.
    if (session.ownerId !== userId || session.result.id !== id)
      throw new Error("Exam completion ownership could not be verified.");
    await this.history.archive(userId, session.result, "exam-server");
    // Acknowledgement follows both the immutable result and its history index.
    await this.index(userId, id, false);
  }

  async recover(userId: string) {
    const ids = (await this.store.get<string[]>(pendingKey(userId))) ?? [];
    for (const id of [...new Set(ids)]) await this.recoverOne(userId, id);
  }
}
