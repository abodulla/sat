import test from "node:test";
import assert from "node:assert/strict";
import {
  peerView,
  rounds,
  updatePool,
  type Pool,
  type PeerKind,
} from "../lib/domain/student-peers.ts";

function setup(kind: PeerKind) {
  const pool: Pool = [];
  const questions = rounds(() => 0);
  const run = (
    id: string,
    action: string,
    matchId?: string,
    extra = {},
    allowed = true,
  ) =>
    updatePool(
      pool,
      id,
      kind,
      { action, matchId, ...extra },
      1234,
      id + "-match",
      questions,
      async () => allowed,
    );
  return { pool, run };
}
test("partner acceptance binds both students to the same invitation", async () => {
  const { run, pool } = setup("partner");
  const { matchId } = await run("a", "join");
  await run("b", "join");
  await run("a", "accept", matchId);
  await assert.rejects(run("a", "ready", matchId));
  await assert.rejects(run("c", "accept", matchId));
  await run("b", "accept", matchId);
  assert.equal((await run("b", "status")).state, "active");
  assert.throws(() => peerView(pool[0], "c"));
  await run("a", "withdraw", matchId);
  assert.equal((await run("b", "status")).state, "idle");
});
test("skip blocked candidates and drop revoked matches before returning a question", async () => {
  const { run } = setup("battle");
  await run("a", "join");
  assert.equal((await run("b", "join", undefined, {}, false)).state, "waiting");
  assert.equal((await run("c", "join")).state, "active");
  assert.deepEqual(await run("a", "status", undefined, {}, false), {
    state: "idle",
  });
  assert.equal((await run("c", "status")).state, "idle");
});
test("a reconnect resumes at the next question without disclosing answer keys or scores", async () => {
  const { run, pool } = setup("battle");
  const { matchId } = await run("a", "join");
  await run("b", "join");
  const answer = { answer: 0, index: 0 };
  const next = await run("a", "answer", matchId, answer);
  await assert.rejects(run("a", "answer", matchId, answer));
  assert.deepEqual(peerView(structuredClone(pool)[0], "a"), next);
  assert(!JSON.stringify(next).match(/correct|answers|score|players/i));
  for (const id of ["a", "b"])
    for (let index = id === "a" ? 1 : 0; index < 3; index++)
      await run(id, "answer", matchId, { index, answer: id === "a" ? 0 : 3 });
  assert.deepEqual(await run("a", "status"), {
    state: "finished",
    reported: false,
    total: 3,
    matchId,
    score: 3,
    peerScore: 0,
  });
});
test("each generated math variant has exactly one correct option", () => {
  for (let i = 0; i < 48; i++) {
    const set = rounds((n) => i % n);
    const solutions = [
      (i % 16) + 4,
      ((i % 15) + 5) * ((i % 15) + 8),
      ((i % 12) + 3) * 8,
    ];
    set.forEach((q, j) => {
      assert.equal(q.options[q.correct], String(solutions[j]));
      assert.equal(new Set(q.options).size, 4);
    });
  }
});
