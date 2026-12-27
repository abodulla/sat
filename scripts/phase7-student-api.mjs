// Supply four fresh, verified students on an empty loopback fixture.
import assert from "node:assert/strict";
export async function studentApi({ base, cookies, ids }) {
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
  const post = async (i, input, status = 200, path = "peers") => {
    const r = await fetch(base + "/api/student/" + path, {
      method: "POST",
      headers: {
        cookie: cookies[i] ?? "",
        "x-sat-account": ids[i] ?? "",
        "x-sat-request": "1",
        "content-type": "application/json",
      },
      body: JSON.stringify(input),
    });
    const result = await r.json();
    assert.equal(r.status, status, JSON.stringify(result));
    for (const id of ids) assert(!JSON.stringify(result).includes(id));
    return result;
  };
  await examExclusion({ base, cookies, ids });
  await post(-1, { kind: "battle", action: "status" }, 401);
  await post(0, { kind: "voice", consent: false }, 403, "transcribe");
  await post(
    0,
    {
      kind: "handwriting",
      consent: true,
      dataUrl: "data:image/png;base64,QQ==",
    },
    400,
    "transcribe",
  );
  const battle = (i, action, extra = {}, status) =>
    post(i, { kind: "battle", action, ...extra }, status);
  const [{ matchId }, other] = await Promise.all([
    battle(0, "join"),
    battle(1, "join"),
  ]);
  assert.equal(other.matchId, matchId);
  const before = await battle(0, "status");
  assert.equal(before.state, "active");
  assert(!("correct" in before.question));
  await battle(2, "answer", { matchId, index: 0, answer: 0 }, 409);
  for (let index = 0; index < before.total; index++) {
    const first = await battle(0, "answer", { matchId, index, answer: 1 });
    assert.deepEqual(first, await battle(0, "status"));
    assert(!("peerScore" in first));
    await battle(0, "answer", { matchId, index, answer: 1 }, 409);
    await battle(1, "answer", { matchId, index, answer: 1 });
  }
  const final = await battle(0, "status");
  assert.equal(final.state, "finished");
  assert.equal(final.score, final.peerScore);
  await battle(1, "withdraw", { matchId });
  assert.deepEqual(await battle(0, "status"), final);
  await battle(0, "withdraw", { matchId });
  assert.equal((await battle(0, "status")).state, "idle");
  const partner = (i, action, extra = {}, status) =>
    post(i, { kind: "partner", action, ...extra }, status);
  const pair = await partner(2, "join");
  assert.equal(pair.state, "waiting");
  const ref = { matchId: pair.matchId };
  assert.equal((await partner(3, "join")).state, "pending");
  await partner(2, "accept", ref);
  await partner(2, "ready", ref, 409);
  assert.equal((await partner(3, "accept", ref)).state, "active");
  await partner(3, "ready", ref);
  assert.equal((await partner(2, "status")).peerReady, true);
  await partner(1, "report", ref, 403);
  assert.equal(
    (await partner(2, "report", { ...ref, reason: "spam" })).reported,
    true,
  );
  assert.equal((await partner(2, "block", ref)).state, "idle");
  for (const i of [2, 3])
    assert.equal((await partner(i, "join")).state, "waiting");
  for (const i of [2, 3])
    await partner(i, "withdraw", {
      matchId: (await partner(i, "status")).matchId,
    });
}

export async function examExclusion({ base, cookies, ids }) {
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
  const headers = {
    cookie: cookies[0],
    "x-sat-account": ids[0],
    "x-sat-request": "1",
    "content-type": "application/json",
  };
  const workspace = base + "/api/workspace";
  const read = async () => {
    const r = await fetch(workspace, { headers });
    assert.equal(r.status, 200);
    return r.json();
  };
  const save = async (data, expectedRevision) => {
    const r = await fetch(workspace, {
      method: "PUT",
      headers,
      body: JSON.stringify({ data, expectedRevision }),
    });
    assert.equal(r.status, 200);
  };
  const original = await read();
  assert(!original.data.activeExam);
  const activeExam = {
    id: crypto.randomUUID(),
    accessToken: "0".repeat(64),
    answers: {},
    questionIndex: 0,
    moduleIndex: 0,
  };
  await save({ ...original.data, activeExam }, original.revision);
  const active = await read();
  try {
    assert.equal(active.data.activeExam.id, activeExam.id);
    for (const kind of ["handwriting", "voice", "battle"]) {
      const r = await fetch(
        base + "/api/student/" + (kind === "battle" ? "peers" : "transcribe"),
        {
          method: "POST",
          headers,
          body: JSON.stringify({ kind, action: "join", consent: true }),
        },
      );
      assert.equal(r.status, 409);
      assert.match((await r.json()).error, /exam/);
    }
  } finally {
    await save(original.data, active.revision);
  }
}
