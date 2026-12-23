import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { practiceEnd, startSetup } from "../features/studio/model.ts";
import {
  clearOfflinePractice,
  offlineKey,
  OFFLINE_LIMIT,
  readSets,
  replaceSet,
  type LocalSet,
} from "../lib/client/offline-practice.ts";

function memoryStore(): Storage {
  const rows = new Map<string, string>();
  return {
    clear: () => rows.clear(),
    key: (i) => Array.from(rows.keys())[i] ?? null,
    getItem: (key) => rows.get(key) ?? null,
    setItem: (key, value) => rows.set(key, value),
    removeItem: (key) => rows.delete(key),
    get length() {
      return rows.size;
    },
  };
}

function draw(): LocalSet {
  const q = {
    id: "item-1",
    section: "math" as const,
    category: "Algebra" as const,
    prompt: "A sample",
    passage: "",
    options: ["A", "B", "C", "D"],
    difficulty: "easy",
    correct: 0,
    explanation: "private explanation",
  };
  return {
    session: {
      ...startSetup(),
      offline: true,
      id: randomUUID(),
      section: "math",
      timerMinutes: 15,
      questions: [q, { ...q, id: "item-2" }],
    },
    openedAt: 0,
  };
}

test("a prepared set has no key or timer and restores only validated answers, notes and timing", () => {
  const store = memoryStore();
  const [prepared] = replaceSet("a", null, draw(), store);
  assert.equal(prepared.session.start, 0);
  assert.doesNotMatch(store.getItem(offlineKey("a"))!, /explanation|correct/);
  assert.deepEqual(readSets("b", store), []);
  const next = {
    ...prepared,
    openedAt: 6000,
    session: {
      ...prepared.session,
      start: 1000,
      index: 1,
      answers: { "item-1": 0 },
      guesses: ["item-1"],
      reflections: { "item-2": { note: "First solve for x", seconds: 2 } },
    },
  };
  const [saved] = replaceSet("a", prepared, next, store);
  const [restored] = readSets("a", store);
  assert.deepEqual(restored, saved);
  assert.equal(restored.session.timerMinutes, 15);
  assert.equal(restored.session.index, 1);
  assert.equal(restored.session.start, 1000);
  assert.deepEqual(
    JSON.parse(JSON.stringify(restored.session.reflections)),
    next.session.reflections,
  );
  assert.deepEqual(restored.session.answers, next.session.answers);
  assert.deepEqual(restored.session.guesses, ["item-1"]);
  const invalid = {
    ...next,
    session: { ...next.session, answers: { "item-1": 7 } },
  };
  assert.throws(
    () => replaceSet("a", saved, invalid, store),
    /Invalid practice draft/,
  );
  assert.throws(() =>
    replaceSet(
      "a",
      saved,
      {
        ...next,
        session: {
          ...next.session,
          reflections: { "item-2": { note: "x".repeat(601) } },
        },
      },
      store,
    ),
  );
  assert.deepEqual(readSets("a", store), [saved]);
});

test("offline queue freezes submissions, rejects stale editors and cannot recreate deleted work", () => {
  const store = memoryStore();
  const [set] = replaceSet("a", null, draw(), store);
  const active = {
    ...set,
    session: { ...set.session, start: 1000 },
    openedAt: 1000,
  };
  replaceSet("a", set, active, store);
  const [queued] = replaceSet(
    "a",
    active,
    { ...active, submittedAt: 5000 },
    store,
  );
  assert.throws(() =>
    replaceSet("a", active, { ...active, submittedAt: 5100 }, store),
  );
  assert.throws(() => replaceSet("a", queued, active, store));
  assert.equal(readSets("a", store)[0].submittedAt, 5000);
  replaceSet("a", queued, null, store);
  assert.equal(store.length, 0);
  assert.throws(() => replaceSet("a", active, queued, store));
});

test("device capacity is bounded and changing account or signing out removes local practice and bank state", () => {
  const store = memoryStore();
  for (let i = 0; i < OFFLINE_LIMIT; i++) replaceSet("a", null, draw(), store);
  assert.throws(() => replaceSet("a", null, draw(), store));
  store.setItem(offlineKey("b"), store.getItem(offlineKey("a"))!);
  assert.throws(() => readSets("b", store));
  store.removeItem(offlineKey("b"));
  replaceSet("b", null, draw(), store);
  store.setItem("sat-bank-v1:a", "query");
  store.setItem("unrelated", "keep");
  clearOfflinePractice("b", store);
  assert.equal(readSets("b", store).length, 1);
  assert.equal(readSets("a", store).length, 0);
  assert.equal(store.getItem("sat-bank-v1:a"), null);
  clearOfflinePractice(undefined, store);
  assert.equal(store.length, 1);
  assert.equal(store.getItem("unrelated"), "keep");
});

test("sign-out clears every private key even if browser storage reorders keys on deletion", () => {
  const store = memoryStore();
  store.setItem(offlineKey("a"), "queued");
  store.setItem(offlineKey("b"), "queued");
  store.setItem("unrelated", "keep");
  store.setItem("sat-bank-v1:a", "search");
  const key = store.key;
  store.key = (i) => key(store.length === 2 ? 1 - i : i);
  clearOfflinePractice(undefined, store);
  assert.equal(store.length, 1);
  assert.equal(store.getItem("unrelated"), "keep");
});

test("timed practice stops at the original deadline even when an offline submission reconnects later", () => {
  const timed = { start: 1000, timerMinutes: 15 };
  assert.equal(practiceEnd(timed, 4000), 4000);
  assert.equal(practiceEnd(timed, 901000), 901000);
  assert.equal(practiceEnd(timed, 1800000), 901000);
  assert.equal(practiceEnd({ ...timed, timerMinutes: 0 }, 1800000), 1800000);
});
