import { createHash } from "node:crypto";
import type { MockExamResult } from "../domain/exam-types.ts";
import type { ExamHistoryPage } from "../domain/exam-history.ts";
import type { KeyValueStore } from "./storage/types.ts";
import { retryAtomicUpdate } from "../domain/atomic-update.ts";

type IndexEntry = { id: string; completedAt: string };
type ArchivedExam = {
  result: MockExamResult;
  source: "exam-server" | "workspace-import";
  /** Retain a pre-existing imported copy when the server certifies this attempt. */
  importedCopy?: MockExamResult;
};
const indexKey = (userId: string) => `exam-history-index:${userId}`;
const resultKey = (userId: string, id: string) =>
  `exam-history-result:${userId}:${createHash("sha256").update(id).digest("hex")}`;

/** Account-owned permanent records, independent of the active exam's 24h expiry. */
export class ExamHistoryStore {
  private readonly store: KeyValueStore;
  constructor(store: KeyValueStore) {
    this.store = store;
  }

  async certified(userId: string, id: string) {
    return (await this.store.get<ArchivedExam>(resultKey(userId, id)))?.source === "exam-server";
  }

  async archive(
    userId: string,
    result: MockExamResult,
    source: ArchivedExam["source"] = "workspace-import",
  ) {
    const key = resultKey(userId, result.id);
    const saved = await retryAtomicUpdate<ArchivedExam, MockExamResult>(
      () => this.store.get<ArchivedExam>(key),
      (previous) => {
        if (
          previous &&
          (previous.source === "exam-server" || source === "workspace-import")
        )
          return { result: previous.result };
        const next: ArchivedExam = {
          result,
          source,
          ...(previous ? { importedCopy: previous.result } : {}),
        };
        return { result, next };
      },
      (previous, next) =>
        previous
          ? this.store.compareAndSet(key, previous, next)
          : this.store.setIfAbsent(key, next),
    );
    // Publish the index only after the full result is durable. A failed index
    // write is repairable by retry and must never cause the result to expire.
    await retryAtomicUpdate<IndexEntry[], void>(
      () => this.store.get<IndexEntry[]>(indexKey(userId)),
      (previous) => {
        const items = previous ?? [];
        if (
          items.some(
            (item) =>
              item.id === saved.id && item.completedAt === saved.completedAt,
          )
        )
          return { result: undefined };
        return {
          result: undefined,
          next: [
            ...items.filter((item) => item.id !== saved.id),
            { id: saved.id, completedAt: saved.completedAt },
          ].sort(
            (a, b) =>
              b.completedAt.localeCompare(a.completedAt) ||
              a.id.localeCompare(b.id),
          ),
        };
      },
      (previous, next) =>
        previous
          ? this.store.compareAndSet(indexKey(userId), previous, next)
          : this.store.setIfAbsent(indexKey(userId), next),
    );
    return saved;
  }

  async archiveWorkspace(userId: string, records: readonly MockExamResult[]) {
    if (!records.length) return;
    const indexed = new Set(
      ((await this.store.get<IndexEntry[]>(indexKey(userId))) ?? []).map(
        (item) => item.id,
      ),
    );
    // Sequential writes keep one learner's index updates out of contention.
    for (const record of records)
      if (!indexed.has(record.id)) {
        await this.archive(userId, record);
        indexed.add(record.id);
      }
  }

  async page(
    userId: string,
    cursor?: string,
    limit = 20,
  ): Promise<ExamHistoryPage> {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50)
      throw new RangeError("Choose between 1 and 50 exam results per page.");
    const entries =
      (await this.store.get<IndexEntry[]>(indexKey(userId))) ?? [];
    const previousIndex = cursor
      ? entries.findIndex((entry) => entry.id === cursor)
      : -1;
    if (cursor && previousIndex < 0)
      throw new RangeError("Exam history changed. Refresh your history.");
    const selected = entries.slice(
      previousIndex + 1,
      previousIndex + 1 + limit,
    );
    const records = await Promise.all(
      selected.map(async (entry) => {
        const archived = await this.store.get<ArchivedExam>(
          resultKey(userId, entry.id),
        );
        if (!archived)
          throw new Error(
            "A saved exam could not be loaded. Retry loading your history.",
          );
        return archived.result;
      }),
    );
    return {
      records,
      nextCursor:
        previousIndex + 1 + selected.length < entries.length
          ? (selected.at(-1)?.id ?? null)
          : null,
      total: entries.length,
    };
  }

  async all(userId: string): Promise<MockExamResult[]> {
    const records: MockExamResult[] = [];
    let cursor: string | undefined;
    do {
      const page = await this.page(userId, cursor, 50);
      records.push(...page.records);
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
    return records;
  }
}
