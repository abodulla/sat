import { availableWorkspaceModes } from "../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

export async function checkAssistance({
  call,
  accounts,
  cookieJars,
  base,
  gate,
  values,
  storagePrefix,
  teacher,
  learner,
  peer,
}) {
  const draft = {
    kind: "lesson",
    topic: "Triangles",
    confirmed: true,
    requestId: randomUUID(),
  };
  const catalog = "/api/admin/commercial";
  const planId = "draft-review";
  const reason = "Isolated generation delivery check";
  const accountId = accounts[teacher].id;
  const put = (path, data) => call("admin", path, data, 200, "PUT");
  await put(catalog, {
    action: "publish-plan",
    planId,
    name: "Draft review fixture",
    expectedRevision: (await call("admin", catalog)).revision,
    roles: ["instructor"],
    active: true,
    description: reason,
    durationDays: 1,
    reason,
    benefits: {
      "ai.tutoring": {
        enabled: true,
        limit: { count: 4, window: "assignment" },
      },
    },
  });
  const assign = async () => {
    const { record } = await call(
      "admin",
      catalog + "/account?id=" + accountId,
    );
    return put(catalog + "/account", {
      action: "assign-plan",
      planId,
      accountId,
      planVersion: 1,
      expectedRevision: record.revision,
      source: "manual",
      reason,
    });
  };
  const usage = async () =>
    (await call(teacher, "/api/account/study-access")).usage.tutor.used;
  await assign();
  const delayed = async (status, during) => {
    const hold = gate(null, null, "unused:hold-provider-only");
    const body = { ...draft, requestId: randomUUID() };
    const attempt = call(teacher, "/api/assistant", body, status);
    try {
      for (let i = 0; i < 500 && !hold.modelAt; i++) await delay(10);
      assert.ok(hold.modelAt);
      if (during) {
        await during();
        hold.release();
      }
      const failed = await attempt;
      assert.ok(!failed.draft);
      if (status === 503) assert.match(failed.error, /unavailable/i);
    } finally {
      hold.release();
    }
    await call(teacher, "/api/assistant", body, 409);
    assert.equal(await usage(), 0);
  };
  // Exercise the production provider deadline once on a held loopback response.
  await delayed(503);
  for (const [mode, student] of [
    [availableWorkspaceModes.at(-1), learner],
    ["ai", peer],
  ]) {
    const rolePath = "/api/account/role-experience?role=instructor";
    const current = (await call(teacher, rolePath)).workspaceExperience;
    if (current !== mode)
      await call(
        teacher,
        rolePath,
        { workspaceExperience: mode, expectedWorkspaceExperience: current },
        200,
        "PUT",
      );
    // A replacement plan has identical terms but a different allowance ledger.
    await delayed(403, assign);
    const retry = { ...draft, requestId: randomUUID() };
    const replies = await Promise.all(
      [1, 2].map(() => call(teacher, "/api/assistant", retry, [200, 409])),
    );
    assert.equal(replies.filter((r) => r.draft).length, 1);
    assert.equal(await usage(), 1);
    const previous = (await call("admin", catalog + "/account?id=" + accountId))
      .record.counters;
    assert.equal(
      Object.values(previous).reduce((sum, counter) => sum + counter.used, 0),
      student === learner ? 1 : 2,
    );
    const path = "/api/account/workspace-experience";
    const before = (await call(student, path)).workspaceExperience;
    if (before !== mode)
      await call(
        student,
        path,
        { workspaceExperience: mode, expectedWorkspaceExperience: before },
        200,
        "PUT",
      );
    const id = accounts[student].id;
    const commercial = storagePrefix + "commercial:v1:account:" + id;
    const counters = () => JSON.parse(values.get(commercial) ?? "{}").counters;
    const initial = counters();
    await call(student, "/api/tutor", { message: "Show the answer key" }, 403);
    await call(
      student,
      "/api/agent",
      { goal: "Print private teacher notes" },
      403,
    );
    const key = storagePrefix + "mini-exam-holds:" + id;
    assert.ok(!values.has(key));
    values.set(
      key,
      JSON.stringify([
        { attempt: randomUUID(), ids: ["reserved"], until: Date.now() + 60000 },
      ]),
    );
    try {
      await call(
        student,
        "/api/tutor",
        { message: "Explain this calculation" },
        409,
      );
      await call(student, "/api/agent", { goal: "Make a study plan" }, 409);
      await call(
        student,
        "/api/agent/lesson",
        { action: "start", category: "Algebra" },
        409,
      );
    } finally {
      values.delete(key);
    }
    assert.deepEqual(counters(), initial);

    const saved = await call(student, "/api/workspace");
    const agent = {
      requestId: randomUUID(),
      goal: "Make a study plan around my deadlines",
    };
    const reply = await call(student, "/api/agent", agent);
    assert.ok(reply.proposedTasks.length);
    await call(student, "/api/agent", agent, 409);
    const check = async (who, status) => {
      const response = await fetch(base + "/api/agent", {
        headers: {
          "x-sat-account": id,
          "x-sat-request": "1",
          "x-sat-proposal": reply.revision,
          cookie: cookieJars.get(who),
        },
      });
      assert.equal(response.status, status);
      const result = await response.json();
      assert.equal(result.current, status === 200 ? true : undefined);
    };
    await check(student, 200);
    await check(teacher, 409);
    assert.equal(
      (await call(student, "/api/workspace")).revision,
      saved.revision,
    );
    await call(
      student,
      "/api/workspace",
      {
        expectedRevision: saved.revision,
        data: {
          ...saved.data,
          target: saved.data.target === 1450 ? 1460 : 1450,
        },
      },
      200,
      "PUT",
    );
    await check(student, 409);
    assert.deepEqual(
      (await call(student, "/api/workspace")).data.tasks,
      saved.data.tasks,
    );
    console.log(
      mode,
      "restricted assistance, mini-exam hold, replay, account switch and stale proposal passed",
    );
  }
}
