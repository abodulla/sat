import test from "node:test";
import assert from "node:assert/strict";
import { AtomicConflictError, retryAtomicUpdate } from "../lib/domain/atomic-update.ts";

function store<T>(initial: T | null) {
  let current = structuredClone(initial);
  return {
    read: async () => structuredClone(current),
    write: async (previous: T | null, next: T) => {
      // Compare serialized snapshots as the configured cloud providers do.
      if (JSON.stringify(current) !== JSON.stringify(previous)) return false;
      current = structuredClone(next);
      return true;
    },
    set: (value: T | null) => { current = structuredClone(value); },
    snapshot: () => structuredClone(current),
  };
}

test("concurrent classroom member mutations both persist instead of overwriting", async () => {
  const db = store({ members: [] as string[], assignments: [] as string[] });
  const apply = (id: string) => retryAtomicUpdate(
    db.read,
    (value) => {
      assert.ok(value);
      value.members.push(id);
      return { next: value, result: id };
    },
    db.write,
  );
  const members = await Promise.all([apply("student-a"), apply("student-b")]);
  assert.deepEqual(members, ["student-a", "student-b"]);
  assert.deepEqual(db.snapshot()?.members.sort(), ["student-a", "student-b"]);
});

test("retries from a fresh snapshot when another operation commits first", async () => {
  const db = store({ submissions: ["submission-a"], feedback: [] as string[] });
  let lostRace = false;
  const result = await retryAtomicUpdate(
    db.read,
    (value) => {
      assert.ok(value);
      value.feedback.push("teacher-feedback");
      return { next: value, result: value.feedback.length };
    },
    async (previous, next) => {
      if (!lostRace) {
        lostRace = true;
        db.set({ submissions: ["submission-a", "submission-b"], feedback: [] });
      }
      return db.write(previous, next);
    },
  );
  assert.equal(result, 1);
  assert.deepEqual(db.snapshot(), {
    submissions: ["submission-a", "submission-b"],
    feedback: ["teacher-feedback"],
  });
});

test("an idempotent no-op does not write and an absent index can be created", async () => {
  const db = store<string[]>(null);
  let writes = 0;
  const create = async () => retryAtomicUpdate(
    db.read,
    (value) => value?.includes("room-a")
      ? { result: "exists" }
      : { next: [...(value ?? []), "room-a"], result: "added" },
    async (previous, next) => {
      writes++;
      return db.write(previous, next);
    },
  );
  assert.equal(await create(), "added");
  assert.equal(await create(), "exists");
  assert.equal(writes, 1);
  assert.deepEqual(db.snapshot(), ["room-a"]);
});

test("bounded conflict retry reports an error without unconditionally overwriting", async () => {
  let reads = 0, writes = 0;
  await assert.rejects(
    () => retryAtomicUpdate(
      async () => ({ version: ++reads }),
      (value) => ({ result: null, next: { version: value!.version + 1 } }),
      async () => { writes++; return false; },
      3,
    ),
    AtomicConflictError,
  );
  assert.equal(reads, 3);
  assert.equal(writes, 3);
  await assert.rejects(
    () => retryAtomicUpdate(async () => null, () => ({result: 1}), async () => true, 0),
    /Invalid retry count/,
  );
});
