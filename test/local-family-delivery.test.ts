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
