import { dynamicWorkspaceEnabled } from "../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";

// Reuse the course, released attempts and delayed checks in runCenter. Every
// downstream reader uses its own authenticated route and its own permission.
export async function crossRole({
  mode,
  call,
  request,
  registerAccount,
  ids,
  learners,
  teacher,
  classroomId,
  name,
  raw,
  attempts,
}) {
  const guardian = "p6-family-cross-" + mode;
  const email = guardian + "@example.test",
    password = "isolated-reporting-password";
  ids[guardian] = (
    await registerAccount(guardian, {
      name: "Cross role guardian",
      email,
      password,
      role: "parent",
      preferredExam: "sat",
    })
  ).user.id;
  const layout = "/api/account/role-experience?role=parent";
  async function select(workspaceExperience) {
    const { workspaceExperience: expectedWorkspaceExperience } = await call(
      guardian,
      layout,
    );
    if (expectedWorkspaceExperience !== workspaceExperience)
      await call(
        guardian,
        layout,
        { workspaceExperience, expectedWorkspaceExperience },
        200,
        "PUT",
      );
  }
  await select(mode);
  const link = "/api/consent-links";
  const families = [];
  for (const user of learners) {
    await call(guardian, link, {
      kind: "parent",
      action: "request",
      email: user + "@example.test",
    });
    await call(user, link, {
      kind: "parent",
      action: "approve",
      requesterId: ids[guardian],
      permissions: {
        assignments: true,
        scores: true,
        activity: true,
        attendance: false,
        calendar: false,
      },
    });
    const { updatedAt: consent } = (
      await call(guardian, link + "?kind=parent")
    ).links.find((r) => r.id === ids[user]);
    const params = { learner: ids[user], consent };
    const results = "/api/family-results?" + new URLSearchParams(params);
    const url =
      "/api/monthly-reports?" +
      new URLSearchParams({
        ...params,
        month: new Date().toISOString().slice(0, 7),
        guardian: ids[guardian],
      });
    const monthly = () => call(user, url);
    const { version, report } = await monthly();
    assert.match(report, /0\/1/);
    const act = (action, status) =>
      call(user, url, { action, version }, status);
    const family = async () => (await call(guardian, results)).report;
    families.push({ user, monthly, family, act, results });
  }
  const admin = async () =>
    (await call("admin", "/api/admin/learning?days=30&cohort=assignment"))
      .current;
  const baseline = await admin();
  const before = raw().submissions;
  return {
    async invalidate() {
      for (const { act } of families)
        assert.equal((await act("approve")).status, "approved");
    },
    async inspect(stage, preview) {
      const corrected = stage === "approved";
      const grade = Number(corrected);
      const e = preview.effects;
      assert.equal(e.lessons, 3);
      assert.equal(e.masteryRecords, 3);
      assert.equal(e.checks, 6);
      assert.equal(e.center, true);
      assert.equal(e.classroom, 3);
      assert.deepEqual(
        [e.mistakesBefore, e.mistakesAfter],
        stage === "reversed" ? [0, 3] : [3, 0],
      );
      assert.ok(!JSON.stringify(preview).includes(ids[guardian]));
      if (stage === "preview") {
        assert.equal(e.renewals, 3);
        assert.deepEqual(raw().submissions, before);
        assert.equal(raw().academic.corrections.length, 0);
      }
      const owner = await call(
        teacher,
        "/api/classrooms/" + classroomId + "/evidence",
      );
      assert.equal(owner.options[0].correct, grade * 3);
      assert.equal(owner.outcomes[0].before, grade);
      const totals = await admin();
      assert.equal(totals.completed, baseline.completed);
      assert.equal(totals.total, baseline.total);
      if (baseline.correct !== null)
        assert.equal(totals.correct, baseline.correct + 3 * grade);
      for (const [
        index,
        { user, monthly, family, act },
      ] of families.entries()) {
        const response = await family();
        const result = response.assignments.find((a) => a.roomName === name);
        assert.equal(result.correct, grade);
        const milestone = response.milestones.find((m) => m.room === name);
        assert.equal(milestone.verified, true);
        assert.equal(milestone.corrected, corrected);
        const actual = await monthly();
        assert.equal(actual.status, stage === "preview" ? "approved" : "stale");
        if (corrected) await act("deliver", 409);
        const board = await call(
          user,
          "/api/academic-review?scope=" + classroomId,
        );
        assert.equal(
          board.choices.find((a) => a.attempt === attempts[index]).score,
          grade,
        );
      }
      if (stage === "reversed") {
        assert.deepEqual(raw().submissions, before);
        assert.equal(raw().academic.corrections.length, 2);
        assert.equal(raw().academic.cases[0].history.at(-1).state, "reversed");
        await select(dynamicWorkspaceEnabled && mode === "ai" ? "dynamic" : "ai");
        const data = await families[0].family();
        await call(guardian, "/api/auth/logout", {});
        await request("/api/auth/login", {
          user: guardian,
          method: "POST",
          body: { email, password },
        });
        await select(mode);
        assert.deepEqual(await families[0].family(), data);
        const { user, results, act } = families[0];
        await call(user, link, {
          kind: "parent",
          action: "revoke",
          requesterId: ids[guardian],
        });
        await call(guardian, results, undefined, 403);
        await act("deliver", 403);
        console.log(
          "PASS",
          mode,
          "cross-role revision, prior approvals, mastery, re-login and revocation",
        );
      }
    },
  };
}
