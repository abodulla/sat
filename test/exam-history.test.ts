import test from "node:test";
import assert from "node:assert/strict";
import type { KeyValueStore } from "../lib/server/storage/types.ts";
import type { MockExamResult } from "../lib/domain/exam-types.ts";
import type { Question } from "../lib/domain/types.ts";
import { ExamHistoryStore } from "../lib/server/exam-history-store.ts";
import { MiniExamHolds } from "../lib/server/mini-exam-holds.ts";
import { ExamCompletionStore } from "../lib/server/exam-completion-store.ts";
import { mergeExamHistory } from "../lib/domain/exam-history.ts";
import {
  completeExam,
  createExamQuestionSets,
  gradeExamModule,
  normalizeExamData,
  pruneMockExamHistory,
} from "../lib/domain/mock-exams.ts";

function memoryStore() {
  const values = new Map<string, unknown>();
  const ttls: (number | undefined)[] = [];
  let failIndex = false;
  let failPrefix: string | null = null;
  let loseTerminalResponse = false;
  const store: KeyValueStore = {
    async get<T>(key: string) {
      return structuredClone(values.get(key) ?? null) as T | null;
    },
    async set(key, value, ttl) {
      ttls.push(ttl);
      values.set(key, structuredClone(value));
    },
    async setIfAbsent(key, value, ttl) {
      if (failPrefix && key.startsWith(failPrefix)) {
        failPrefix = null;
        throw Error("interrupted storage write");
      }
      if (failIndex && key.startsWith("exam-history-index:")) {
        failIndex = false;
        throw Error("index interrupted");
      }
      if (values.has(key)) return false;
      ttls.push(ttl);
      values.set(key, structuredClone(value));
      return true;
    },
    async compareAndSet(key, expected, value, ttl) {
      if (failPrefix && key.startsWith(failPrefix)) {
        failPrefix = null;
        throw Error("interrupted storage write");
      }
      if (JSON.stringify(values.get(key)) !== JSON.stringify(expected))
        return false;
      ttls.push(ttl);
      values.set(key, structuredClone(value));
      if (loseTerminalResponse && key.startsWith("mock-exam:")) {
        loseTerminalResponse = false;
        throw Error("lost terminal response");
      }
      return true;
    },
    async delete(key) {
      values.delete(key);
    },
    async isRateLimited() {
      return false;
    },
  };
  return {
    store,
    values,
    ttls,
    interruptIndex: () => {
      failIndex = true;
    },
    interrupt: (prefix: string) => {
      failPrefix = prefix;
    },
    loseTerminalResponse: () => {
      loseTerminalResponse = true;
    },
  };
}

const bank: Question[] = Array.from({ length: 40 }, (_, index) => ({
  id: "history-question-" + index,
  section: index < 20 ? "rw" : "math",
  category: index < 20 ? "Craft & Structure" : "Algebra",
  difficulty: "easy",
  passage: "Original passage",
  prompt: "Choose the answer",
  options: ["A", "B", "C", "D"],
  correct: 0,
  explanation: "Original explanation",
}));
function result(index: number): MockExamResult {
  const completedAt = new Date(Date.UTC(2026, 0, index + 1)).toISOString();
  const sets = createExamQuestionSets(bank, () => 0.5);
  return completeExam(
    "attempt-" + index,
    completedAt,
    completedAt,
    sets.map((ids, module) =>
      gradeExamModule(bank, ids, {}, module, 100, false),
    ),
  );
}

test("twenty-six full attempts survive workspace cache eviction and account history pagination", async () => {
  const db = memoryStore(),
    history = new ExamHistoryStore(db.store);
  const records = Array.from({ length: 26 }, (_, index) => result(index));
  await history.archiveWorkspace("learner-a", records);
  assert.equal(pruneMockExamHistory(records).length, 20);
  assert.equal(normalizeExamData({ mockExams: records }).mockExams?.length, 26);
  const first = await history.page("learner-a");
  assert.equal(first.records.length, 20);
  assert.equal(first.total, 26);
  const second = await history.page("learner-a", first.nextCursor!);
  assert.equal(second.records.length, 6);
  assert.equal(second.nextCursor, null);
  assert.equal((await history.all("learner-a")).length, 26);
  assert.ok(
    db.ttls.every((ttl) => ttl === undefined),
    "Completed attempts must not expire",
  );
  assert.equal(
    (await history.all("learner-a"))[25].modules[0].review[0].passage,
    "Original passage",
  );
});

test("same imported ID in two accounts cannot expose or overwrite another learner's history", async () => {
  const db = memoryStore(),
    history = new ExamHistoryStore(db.store);
  const a = result(1),
    b = { ...a, correct: 9 };
  await history.archive("learner-a", a);
  await history.archive("learner-b", b);
  assert.equal((await history.all("learner-a"))[0].correct, 0);
  assert.equal((await history.all("learner-b"))[0].correct, 9);
  assert.deepEqual(await history.all("unrelated-learner"), []);
});

test("interrupted index publication preserves the full result and retry repairs history", async () => {
  const db = memoryStore(),
    history = new ExamHistoryStore(db.store);
  db.interruptIndex();
  await assert.rejects(
    history.archive("learner", result(1)),
    /index interrupted/,
  );
  assert.equal(
    [...db.values.keys()].filter((key) =>
      key.startsWith("exam-history-result:"),
    ).length,
    1,
  );
  await history.archive("learner", result(1));
  await history.archive("learner", result(1));
  assert.equal((await history.all("learner")).length, 1);
});

test("concurrent completed attempts both remain indexed", async () => {
  const db = memoryStore(),
    history = new ExamHistoryStore(db.store);
  await Promise.all([
    history.archive("learner", result(1)),
    history.archive("learner", result(2)),
  ]);
  assert.deepEqual(
    (await history.all("learner")).map((item) => item.id),
    ["attempt-2", "attempt-1"],
  );
});

test("certified server result wins over an imported copy without deleting the import", async () => {
  const db = memoryStore(),
    history = new ExamHistoryStore(db.store);
  const imported = { ...result(1), correct: 32 };
  await history.archive("learner", imported);
  await history.archive("learner", result(1), "exam-server");
  await history.archive("learner", imported);
  assert.equal((await history.all("learner"))[0].correct, 0);
  const stored = [...db.values.values()].find(
    (value) => (value as { source?: string }).source === "exam-server",
  ) as { importedCopy: MockExamResult };
  assert.equal(stored.importedCopy.correct, 32);
});

test("missing saved record and invalid pagination fail visibly rather than hiding history", async () => {
  const db = memoryStore(),
    history = new ExamHistoryStore(db.store);
  await history.archive("learner", result(1));
  await assert.rejects(history.page("learner", "foreign-id"), /Refresh/);
  await assert.rejects(
    history.page("learner", undefined, 1000),
    /between 1 and 50/,
  );
  const key = [...db.values.keys()].find((value) =>
    value.startsWith("exam-history-result:"),
  )!;
  db.values.delete(key);
  await assert.rejects(history.page("learner"), /could not be loaded/);
});

test("merged recent and archived views deduplicate without mutating saved records", () => {
  const a = result(1),
    b = result(2);
  const recent = [a, b];
  const merged = mergeExamHistory([b], recent);
  assert.deepEqual(
    merged.map((item) => item.id),
    ["attempt-2", "attempt-1"],
  );
  assert.deepEqual(
    recent.map((item) => item.id),
    ["attempt-1", "attempt-2"],
  );
});

test("terminal exam persists without expiry and an interrupted archive recovers by account after the active deadline", async () => {
  const db = memoryStore(),
    history = new ExamHistoryStore(db.store);
  const completions = new ExamCompletionStore(db.store, history);
  const saved = result(1);
  const before = {
    id: saved.id,
    ownerId: "learner",
    result: null as MockExamResult | null,
    expiresAt: 1,
    answers: { q: 0 },
  };
  await db.store.set("mock-exam:" + saved.id, before, 86400);
  assert.equal(
    await completions.commit("learner", before, { ...before, result: saved }),
    true,
  );
  assert.equal(
    db.ttls.at(-1),
    undefined,
    "The terminal CAS must remove the temporary session TTL.",
  );
  db.interrupt("exam-history-result:");
  await assert.rejects(completions.recover("learner"), /interrupted storage/);
  assert.deepEqual(db.values.get("exam-completion-pending:learner"), [
    saved.id,
  ]);
  assert.equal(
    (db.values.get("mock-exam:" + saved.id) as { result: MockExamResult })
      .result.id,
    saved.id,
  );
  // Recovery no longer depends on an active token, browser pointer or expiresAt.
  await completions.recover("learner");
  assert.deepEqual(
    (await history.all("learner")).map((item) => item.id),
    [saved.id],
  );
  assert.deepEqual(db.values.get("exam-completion-pending:learner"), []);
  assert.equal(
    (await history.all("learner"))[0].modules[0].review[0].passage,
    "Original passage",
  );
});

test("completion acknowledgement waits for history index publication and retries do not duplicate the attempt", async () => {
  const db = memoryStore(),
    history = new ExamHistoryStore(db.store),
    completions = new ExamCompletionStore(db.store, history);
  const saved = result(2),
    before = {
      id: saved.id,
      ownerId: "learner",
      result: null as MockExamResult | null,
    };
  await db.store.set("mock-exam:" + saved.id, before, 86400);
  await completions.commit("learner", before, { ...before, result: saved });
  db.interruptIndex();
  await assert.rejects(completions.recover("learner"), /index interrupted/);
  assert.deepEqual(db.values.get("exam-completion-pending:learner"), [
    saved.id,
  ]);
  await Promise.all([
    completions.recover("learner"),
    completions.recover("learner"),
  ]);
  assert.equal((await history.all("learner")).length, 1);
  assert.deepEqual(db.values.get("exam-completion-pending:learner"), []);
});

test("a failed outbox reservation cannot commit an undiscoverable terminal session", async () => {
  const db = memoryStore(),
    history = new ExamHistoryStore(db.store),
    completions = new ExamCompletionStore(db.store, history);
  const saved = result(3),
    before = {
      id: saved.id,
      ownerId: "learner",
      result: null as MockExamResult | null,
    };
  await db.store.set("mock-exam:" + saved.id, before, 86400);
  db.interrupt("exam-completion-pending:");
  await assert.rejects(
    completions.commit("learner", before, { ...before, result: saved }),
    /interrupted storage/,
  );
  assert.deepEqual(db.values.get("mock-exam:" + saved.id), before);
  assert.deepEqual(await history.all("learner"), []);
});

test("lost terminal CAS responses are confirmed and legacy completion ownership is pinned", async () => {
  const db = memoryStore(),
    history = new ExamHistoryStore(db.store),
    completions = new ExamCompletionStore(db.store, history);
  const saved = result(4),
    before = { id: saved.id, result: null as MockExamResult | null };
  await db.store.set("mock-exam:" + saved.id, before, 86400);
  db.loseTerminalResponse();
  assert.equal(
    await completions.commit("learner", before, { ...before, result: saved }),
    true,
  );
  await completions.recover("learner");
  assert.equal(
    (db.values.get("mock-exam:" + saved.id) as { ownerId: string }).ownerId,
    "learner",
  );
  assert.equal((await history.all("learner")).length, 1);
  assert.deepEqual(await history.all("another-learner"), []);
});

test("pending completion recovery cannot publish another learner's result", async () => {
  const db = memoryStore(),
    history = new ExamHistoryStore(db.store),
    completions = new ExamCompletionStore(db.store, history);
  const saved = result(5);
  await db.store.set("mock-exam:" + saved.id, {
    id: saved.id,
    ownerId: "owner",
    result: saved,
  });
  await db.store.set("exam-completion-pending:intruder", [saved.id]);
  await completions.recover("intruder");
  assert.deepEqual(await history.all("intruder"), []);
  assert.deepEqual(db.values.get("exam-completion-pending:intruder"), []);
  assert.equal(
    (db.values.get("mock-exam:" + saved.id) as { ownerId: string }).ownerId,
    "owner",
  );
});

test("concurrent legacy completion claims cannot poison the losing account's recovery queue", async () => {
  const db = memoryStore(),
    history = new ExamHistoryStore(db.store),
    completions = new ExamCompletionStore(db.store, history);
  const saved = result(8),
    legacy = { id: saved.id, result: saved };
  await db.store.set("mock-exam:" + saved.id, legacy, 86400);
  const outcomes = await Promise.all([
    completions.commit("learner-a", legacy, legacy),
    completions.commit("learner-b", legacy, legacy),
  ]);
  assert.equal(outcomes.filter(Boolean).length, 1);
  const owner = (db.values.get("mock-exam:" + saved.id) as { ownerId: string })
    .ownerId;
  const other = owner === "learner-a" ? "learner-b" : "learner-a";
  await completions.recover(other);
  await completions.recover(other);
  assert.deepEqual(db.values.get("exam-completion-pending:" + other), []);
  assert.deepEqual(await history.all(other), []);
  await completions.recover(owner);
  assert.equal((await history.all(owner))[0].id, saved.id);
});

test("uncommitted completion reservations never manufacture a result or erase concurrent entries", async () => {
  const db = memoryStore(),
    history = new ExamHistoryStore(db.store),
    completions = new ExamCompletionStore(db.store, history);
  const a = result(6),
    b = result(7);
  const beforeA = {
    id: a.id,
    ownerId: "learner",
    result: null as MockExamResult | null,
  };
  const beforeB = {
    id: b.id,
    ownerId: "learner",
    result: null as MockExamResult | null,
  };
  await db.store.set("mock-exam:" + a.id, beforeA, 86400);
  await db.store.set("mock-exam:" + b.id, beforeB, 86400);
  const results = await Promise.all([
    completions.commit(
      "learner",
      { ...beforeA, stale: true },
      { ...beforeA, result: a, stale: true },
    ),
    completions.commit("learner", beforeB, { ...beforeB, result: b }),
  ]);
  assert.deepEqual(results, [false, true]);
  await completions.recover("learner");
  assert.deepEqual(
    (await history.all("learner")).map((item) => item.id),
    [b.id],
  );
  assert.deepEqual(db.values.get("exam-completion-pending:learner"), [a.id]);
  db.values.delete("mock-exam:" + a.id); // The unchanged active session eventually expires.
  await completions.recover("learner");
  assert.deepEqual(db.values.get("exam-completion-pending:learner"), []);
  assert.deepEqual(
    (await history.all("learner")).map((item) => item.id),
    [b.id],
  );
});

test("mini exam holds isolate simultaneous attempts and release only the completed one", async () => {
  const db = memoryStore();
  const holds = new MiniExamHolds(db.store);
  const until = Date.now() + 630_000;
  await Promise.all([
    holds.update("learner", "a", { ids: ["q1", "q2"], until }),
    holds.update("learner", "b", { ids: ["q3"], until }),
  ]);
  assert.deepEqual(await holds.questions("learner"), new Set(["q1", "q2", "q3"]));
  assert.deepEqual(await holds.questions("other"), new Set());
  await assert.rejects(
    holds.update("learner", "race", { ids: ["q4", "q2"], until }),
    /selection changed/,
  );
  await holds.update("learner", "a");
  await holds.update("learner", "a");
  assert.deepEqual(await holds.questions("learner"), new Set(["q3"]));
  await holds.update("learner", "b");
  assert.deepEqual(await holds.questions("learner"), new Set());
  assert.ok(db.ttls.every(seconds => seconds && seconds > 0 && seconds <= 630));

  // A failed release still expires, even if storage delays physical cleanup.
  await holds.update("learner", "c", { ids: ["q5"], until: Date.now() - 1 });
  assert.deepEqual(await holds.questions("learner"), new Set());
});
