import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { LocalFileStore } from "../lib/server/storage/local-file.ts";
import {
  registerSchedule,
  deliverDue,
} from "../lib/server/local-family-delivery.ts";
import { defaults, type FamilyBoardData } from "../lib/domain/family-board.ts";
import { privatePermissions } from "../lib/domain/consent-links.ts";

test("local delivery persists once per pair, recovers after failure and rechecks withdrawals before enqueue", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "family-delivery-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const db = new LocalFileStore(dir);
  const at = "2030-03-17T16:00:00Z";
  const now = () => Date.parse(at);
  const linksKey = "consent-links:v1:parent:child";
  const grants = ["first", "second"].map((actorId) => ({
    actorId,
    requestedAt: at,
    updatedAt: at,
    status: "approved",
    permissions: { ...privatePermissions, scores: true },
  }));
  const boardKey = (guardian: string) =>
    ["family-board:v1", "child", guardian, at].join(":");
  await db.set(linksKey, grants);
  await db.set("user:child", { id: "child", role: "student" });
  for (const { actorId } of grants) {
    await db.set("user:" + actorId, { id: actorId, role: "parent" });
    await db.set(boardKey(actorId), {
      revision: "first",
      prefs: { ...defaults, weekly: true },
      outbox: [],
    });
    await registerSchedule(db, { learner: "child", guardian: actorId });
  }
  const outbox = async (guardian: string) =>
    (await db.get<FamilyBoardData>(boardKey(guardian)))!.outbox;
  const compare = db.compareAndSet.bind(db);
  let interrupt = true;
  db.compareAndSet = async (...args) => {
    if (interrupt) {
      interrupt = false;
      throw new Error("Interrupted write");
    }
    return compare(...args);
  };
  assert.deepEqual(await deliverDue(db, now), { delivered: 1, failed: 1 });
  assert.equal((await outbox("first")).length, 0);
  const runs = await Promise.all([
    deliverDue(db, now),
    deliverDue(new LocalFileStore(dir), now),
  ]);
  assert.equal(runs[0].delivered + runs[1].delivered, 1);
  assert.deepEqual(await outbox("first"), await outbox("second"));
  assert.equal((await outbox("first")).length, 1);
  const read = db.get.bind(db);
  let revoke = true;
  db.get = async <T>(key: string) => {
    if (key === "verified-sat-dates:v1" && revoke) {
      revoke = false;
      grants[0].permissions.scores = false;
      await db.set(linksKey, grants);
    }
    return read<T>(key);
  };
  assert.deepEqual(await deliverDue(db, () => now() + 7 * 86400000), {
    delivered: 1,
    failed: 0,
  });
  assert.equal((await outbox("first")).length, 1);
  assert.equal((await outbox("second")).length, 2);
});

test("reviewed dates fail closed, bind reminders to the test zone and cancel on correction or withdrawal", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "family-review-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const db = new LocalFileStore(dir);
  const registry = "verified-sat-dates:v1";
  const { reviewedSatDates } =
    await import("../lib/server/reviewed-sat-dates.ts");
  assert.equal((await reviewedSatDates(db)).size, 0);
  await db.set(registry, { dates: ["unapproved"] });
  assert.equal((await reviewedSatDates(db)).size, 0);
  // Artificial days for the deterministic clock, never used by the app.
  const day = "2030-03-18";
  const approved = { day, status: "approved", revision: "r1" };
  await db.set(registry, [
    null,
    "2030-02-30",
    approved,
    { ...approved, status: "withdrawn" },
  ]);
  assert.equal((await reviewedSatDates(db)).size, 0);
  await db.set(registry, [approved, { ...approved, revision: "r2" }]);
  assert.equal((await reviewedSatDates(db)).size, 0);
  await db.set(registry, [approved, approved]);
  assert.deepEqual([...(await reviewedSatDates(db))], [[day, "r1"]]);
  const at = "2030-03-16T00:00:00Z";
  const learner = "student",
    guardian = "parent";
  const key = ["family-board:v1", learner, guardian, at].join(":");
  const grant = {
    actorId: guardian,
    status: "approved",
    requestedAt: at,
    updatedAt: at,
    permissions: { ...privatePermissions, calendar: true },
  };
  await db.set("consent-links:v1:parent:" + learner, [grant]);
  for (const id of [learner, guardian])
    await db.set("user:" + id, { id, role: id });
  await registerSchedule(db, { learner, guardian });
  const board: FamilyBoardData = {
    revision: "a",
    exam: { id: "test", day, zone: "Asia/Tokyo", review: "r1" },
    prefs: { ...defaults, exam: "test", zone: "America/New_York" },
    tasks: [true],
    outbox: [],
  };
  const read = async () => (await db.get<FamilyBoardData>(key))!;
  await db.set(key, board);
  const run = (at: string) => deliverDue(db, () => Date.parse(at));
  assert.equal((await run("2030-03-16T23:59:00Z")).delivered, 0); // 08:59 in Tokyo
  assert.equal((await run("2030-03-17T01:00:00Z")).delivered, 0); // quiet in New York
  board.prefs!.urgent = true;
  await db.set(key, board);
  assert.equal((await run("2030-03-17T01:00:00Z")).delivered, 1);
  assert.equal((await run("2030-03-17T01:01:00Z")).delivered, 0);
  assert.equal((await read()).outbox.length, 1);
  for (const rows of [
    [{ ...approved, revision: "r2" }],
    [{ ...approved, status: "withdrawn" }],
    [],
  ]) {
    await db.set(registry, rows);
    assert.deepEqual(await run("2030-03-17T01:02:00Z"), {
      delivered: 0,
      failed: 0,
    });
    const live = await read();
    assert.equal(live.exam, undefined);
    assert.equal(live.prefs?.exam, undefined);
    assert.deepEqual(live.outbox, []);
    await db.set(key, board);
  }
  await db.set(registry, [approved]);
  await db.set("consent-links:v1:parent:" + learner, [
    { ...grant, calendarEpoch: "new-grant" },
  ]);
  assert.equal((await run("2030-03-17T01:03:00Z")).delivered, 0);
  assert.equal((await read()).tasks, undefined);
  assert.equal((await read()).exam, undefined);
});
