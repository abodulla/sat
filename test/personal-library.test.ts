import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import {
  snapshotOf,
  updateLibrary,
  type LibraryContent,
} from "../lib/domain/personal-library.ts";
import { retryAtomicUpdate } from "../lib/domain/atomic-update.ts";

const id = randomUUID();
const source = "/?view=concepts#lesson-grammar-subject-verb";
const initial = {
  title: "Agreement",
  kind: "handbook",
  source,
  category: "Grammar",
  skill: "boundaries",
  text: "Match the subject and verb.",
  example: "The class reads.",
  notes: "My private reminder",
};
const save = { action: "save", id, entry: initial, version: 0 };
const now = "2026-12-21T15:00:00.000Z";
const create = (changes: Partial<LibraryContent> = {}) =>
  updateLibrary(null, { ...save, entry: { ...initial, ...changes } }, now);

test("Handbook records retain lesson links and private notes, never becoming snapshots", () => {
  const first = create();
  assert.equal(first.entries[0].source, source);
  assert.equal(first.entries[0].notes, initial.notes);
  assert.throws(() => snapshotOf(first.entries[0]), { status: 403 });
  const second = updateLibrary(
    first,
    { ...save, version: 1, entry: { ...initial, category: "Verbs" } },
    now,
  );
  assert.equal(second.entries[0].version, 2);
  assert.equal(second.entries[0].category, "Verbs");
  assert.equal(first.entries[0].category, "Grammar");
  assert.throws(() => updateLibrary(second, { ...save, version: 1 }, now), {
    status: 409,
  });
  assert.throws(
    () => updateLibrary(second, { action: "delete", id, version: 1 }, now),
    { status: 409 },
  );
  const removed = updateLibrary(
    second,
    { action: "delete", id, version: 2 },
    now,
  );
  assert.equal(removed.entries.length, 0);
  assert.throws(() => updateLibrary(removed, save, now), { status: 409 });
});

test("Concurrent separate entries survive retry, identical submissions do not duplicate", async () => {
  let stored = create();
  let raced = false;
  const insert = { ...save, id: randomUUID() };
  const concurrent = { ...save, id: randomUUID() };
  await retryAtomicUpdate(
    async () => stored,
    (records) => ({ next: updateLibrary(records, insert, now), result: null }),
    async (_, next) => {
      if (!raced) {
        stored = updateLibrary(stored, concurrent, now);
        raced = true;
        return false;
      }
      stored = next;
      return true;
    },
  );
  assert.equal(stored.entries.length, 3);
  assert.equal(updateLibrary(stored, insert, now), stored);
});

test("Book snapshots carry selected public fields and retain the original version", () => {
  for (const kind of ["formula", "grammar"] as const) {
    const first = create({ kind });
    const snapshot = snapshotOf(first.entries[0]);
    assert.equal(snapshot.version, 1);
    assert.equal(snapshot.source, source);
    assert.equal(snapshot.example, initial.example);
    assert.ok(!("notes" in snapshot));
    const edit = updateLibrary(
      first,
      {
        ...save,
        version: 1,
        entry: { ...initial, kind, text: "New explanation" },
      },
      now,
    );
    assert.equal(edit.entries[0].version, 2);
    assert.equal(snapshot.text, initial.text);
  }
});

test("A teaching board snapshot contains only validated marks and no nested private fields", () => {
  const mark = {
    tool: "Text",
    text: "x²",
    points: [[100, 75]],
    color: "Blue",
    width: 4,
  };
  const board = {
    diagram: "Axes",
    marks: [{ ...mark, notes: "Nested secret" }],
    notes: "Nested secret",
  };
  const entry = { ...initial, kind: "board", board, teacherId: "Other" };
  const first = updateLibrary(null, { ...save, entry }, now);
  const snapshot = snapshotOf(first.entries[0]);
  assert.deepEqual(snapshot.board, { diagram: "Axes", marks: [mark] });
  assert.ok(!/private|Nested secret|teacherId/.test(JSON.stringify(snapshot)));
  first.entries[0].board!.marks[0].points[0][0] = 45;
  assert.deepEqual(snapshot.board!.marks[0].points[0], [100, 75]);
  for (const bad of [
    { color: "url(https://example.test)" },
    { tool: "picture" },
    { width: NaN },
    { width: 11 },
    { points: [[801, 40]] },
    { points: [[-1, 5]] },
    { text: "" },
    {
      points: [
        [100, 100],
        [120, 120],
      ],
    },
  ])
    assert.throws(
      () =>
        updateLibrary(
          null,
          {
            ...save,
            entry: {
              ...entry,
              board: { ...board, marks: [{ ...mark, ...bad }] },
            },
          },
          now,
        ),
      { status: 400 },
    );
});

test("Library validation accepts question links and rejects unsafe sources or oversized content", () => {
  const link =
    "/?view=question-bank&question=sat-1&section=math&category=Geometry+%26+Trigonometry";
  assert.equal(create({ source: link }).entries[0].source, link);
  assert.equal(
    create({ source: "https://example.test/lesson" }).entries[0].source,
    "https://example.test/lesson",
  );
  for (const invalid of [
    "javascript:alert(1)",
    "//example.test",
    "/?view=admin",
    "https://alice:secret@example.test",
    "/?view=question-bank&question=q&redirect=admin",
  ])
    assert.throws(() => create({ source: invalid }), { status: 400 });
  for (const invalid of [
    { text: " " },
    { title: " " },
    { skill: "other" },
    { title: "t".repeat(121) },
    { example: "1".repeat(3001) },
  ])
    assert.throws(() => create(invalid), { status: 400 });
});
