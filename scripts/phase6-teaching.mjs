import { availableWorkspaceModes } from "../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { checkLayout } from "./phase5-layout.mjs";

export async function runTeaching({
  request,
  registerAccount,
  base,
  cookieJars,
  values,
  storagePrefix,
}) {
  assert.equal(new URL(base).hostname, "127.0.0.1");
  const bank = JSON.parse(
    await readFile("lib/content/mastery-skills.json", "utf8"),
  );
  const owner = "p6-owner",
    peer = "p6-grader",
    learner = "p6-learner",
    other = "p6-other",
    third = "p6-third";
  const ids = {
    admin: (await request("/api/auth/me", { user: "admin" })).user.id,
  };
  const api = (
    user,
    path,
    body,
    status = 200,
    method = body ? "POST" : "GET",
  ) =>
    request(path, { user, body, status, method, expectedAccountId: ids[user] });
  const email = (u) => u + "@example.test";
  for (const u of [owner, peer, learner, other, third]) {
    ids[u] = (
      await registerAccount(u, {
        name: "Test " + u,
        email: email(u),
        password: "isolated-phase6-password",
        role: "student",
        preferredExam: "sat",
      })
    ).user.id;
    if ([owner, peer].includes(u))
      await api("admin", "/api/admin/users", {
        email: email(u),
        role: "instructor",
        reason: "Academic review coverage",
      });
  }
  for (const mode of availableWorkspaceModes.toReversed()) {
    for (const u of [owner, peer, learner, other, third]) {
      const path = [owner, peer].includes(u)
        ? "/api/account/role-experience?role=instructor"
        : "/api/account/workspace-experience";
      const expectedWorkspaceExperience = (await api(u, path))
        .workspaceExperience;
      if (expectedWorkspaceExperience !== mode)
        await api(
          u,
          path,
          { expectedWorkspaceExperience, workspaceExperience: mode },
          200,
          "PUT",
        );
    }
    const title = "Reteaching " + mode;
    const { id: roomId, code } = await api(
      owner,
      "/api/classrooms",
      { action: "create", name: title },
      201,
    );
    const path = "/api/classrooms/" + roomId;
    const evidence = (user, input, status) =>
      api(user, path + "/evidence", input, status);
    const raw = () =>
      JSON.parse(values.get(storagePrefix + "academy-room:" + roomId));
    for (const u of [learner, other, third]) {
      await api(u, "/api/classrooms", { action: "join", code });
      await api(owner, path + "/members", {
        action: "approve",
        studentId: ids[u],
      });
    }
    const question = (
      await api(
        owner,
        "/api/question-bank",
        {
          action: "create",
          operation: randomUUID(),
          exam: "sat",
          section: "math",
          category: "Algebra",
          difficulty: "Easy",
          skill: "linear-one",
          prompt: "What number equals x if 9x = 36?",
          options: ["4", "1", "2", "3"],
          correct: 1,
          explanation:
            "Isolated fixture for reviewing a deliberately miskeyed response.",
          rights: "original",
          status: "published",
        },
        201,
      )
    ).question;
    const { id: assignmentId } = await api(
      owner,
      path + "/assignments",
      {
        title,
        kind: "assignment",
        section: "math",
        count: 1,
        difficulty: "easy",
        durationMinutes: 20,
        withholdSolutions: true,
        materialsDeclaration: "original",
        bankQuestionIds: [question.id],
      },
      201,
    );
    const submit = async (u, answer) => {
      const attempt = (body) =>
        api(u, path + "/attempt", { assignmentId, ...body });
      const { questions } = await attempt({ action: "start" });
      return (
        await attempt({
          action: "submit",
          answers: [{ id: questions[0].id, answer }],
        })
      ).submission;
    };
    const submission = (await submit(learner, 0)).id;
    await submit(other, 0);
    assert.deepEqual((await evidence(owner)).assignments, []);
    await api(owner, path + "/instructor", {
      action: "release",
      assignmentId,
      expectedRelease: null,
    });
    assert.deepEqual((await evidence(owner)).options, []);
    await submit(third, -1);
    const data = await evidence(owner);
    assert.equal(data.options.length, 1);
    const [o] = data.options;
    assert.equal(o.total, 3);
    assert.equal(o.skipped, 1);
    assert.equal(o.incorrect, 2);
    assert.ok(o.counts[0].frequent);
    const lessonInput = (s) => ({
      action: "attach",
      submission: s.id,
      version: s.mistakes[0].version,
      instruction:
        "Divide both sides by the same nonzero number. Check your result by substitution.",
      level: "standard",
    });
    const attach = lessonInput(
      data.assignments.find((s) => s.id === submission),
    );
    await evidence(owner, attach);
    await evidence(owner, attach, 409);
    await evidence(
      owner,
      lessonInput(
        data.assignments.find((s) => s.id !== submission && s.mistakes.length),
      ),
    );
    const [l] = (await evidence(learner)).lessons;
    assert.equal((await evidence(learner)).lessons.length, 1);
    await evidence(other, { action: "complete", id: l.id }, 403);
    await evidence(learner, { action: "complete", id: l.id });
    const draw = async (attempt) =>
      (await evidence(learner, { action: "draw", id: l.id, attempt }))
        .lessons[0].question;
    const answer = (q, method) => ({
      action: "answer",
      id: l.id,
      question: q.id,
      method,
      selected: bank.find((b) => b.id === q.id).correct,
    });
    const q = await draw(0);
    assert.ok(
      q.skill === "linear-one" &&
        !Object.hasOwn(q, "correct") &&
        !Object.hasOwn(q, "explanation"),
    );
    const assisted = (await evidence(learner, answer(q, "assisted")))
      .lessons[0];
    assert.equal(assisted.progress.correct, 0);
    await evidence(learner, answer(q, "independent"), 409);
    const fresh = await draw(1);
    assert.notEqual(q.id, fresh.id);
    await evidence(learner, answer(fresh, "independent"));
    await evidence(learner, { action: "draw", id: l.id, attempt: 2 }, 409);
    // Advance only this disposable course's evidence clock, never production timing.
    const copy = raw();
    const cycle = copy.teachingEvidence.lessons[0];
    const shift = 49 * 3600000;
    cycle.assigned -= shift;
    cycle.completed -= shift;
    for (const check of cycle.checks) {
      check.issued -= shift;
      check.answer.at -= shift;
    }
    values.set(storagePrefix + "academy-room:" + roomId, JSON.stringify(copy));
    const delayed = await draw(2);
    assert.ok(![fresh.id, q.id].includes(delayed.id));
    const done = await evidence(learner, answer(delayed, "independent"));
    assert.equal(done.lessons[0].progress.verified, true);
    assert.equal(raw().submissions.find((s) => s.id === submission).correct, 0);
    const [reported] = (await evidence(owner)).outcomes;
    assert.deepEqual(
      [
        reported.eligible,
        reported.participating,
        reported.matched,
        reported.missing,
        reported.before,
        reported.after,
      ],
      [2, 1, 1, 1, 0, 1],
    );
    const permission = (user, input) => api(user, "/api/permissions", input);
    const revision = (await permission(owner)).rooms.find(
      (r) => r.id === roomId,
    ).revision;
    await permission(owner, {
      action: "invite",
      email: email(peer),
      scopes: ["grading"],
      roomId,
      expectedRevision: revision,
    });
    const grant = (await permission(peer)).incoming.find(
      (g) => g.roomId === roomId,
    ).id;
    await evidence(peer, undefined, 403);
    await permission(peer, { action: "accept", grantId: grant, roomId });
    const scores = { reasoning: 4, accuracy: 3, clarity: 3, completion: 3 };
    await api(owner, path + "/rubric", {
      submissionId: submission,
      scores,
      comment: "First assessment",
      expectedRubricRevision: null,
    });
    const published = raw().submissions.find(
      (s) => s.id === submission,
    ).teacherRubric;
    const sample = { action: "sample", submission, grant };
    const [cal] = (await evidence(owner, sample)).samples;
    const score = { action: "score", id: cal.id, scores };
    await evidence(owner, score);
    await evidence(owner, score, 409);
    const blind = await evidence(peer);
    assert.deepEqual(blind.assignments, []);
    assert.deepEqual(blind.options, []);
    assert.deepEqual(blind.lessons, []);
    assert.ok(!Object.hasOwn(blind.samples[0], "scores"));
    const decision = {
      action: "decide",
      id: cal.id,
      selected: "keep",
      reason: "Reviewed reasoning against the rubric.",
    };
    await evidence(owner, decision, 403);
    const [both] = (
      await evidence(peer, { ...score, scores: { ...scores, reasoning: 2 } })
    ).samples;
    assert.equal(both.scores.owner.total - both.scores.peer.total, 2);
    await evidence(peer, decision, 403);
    if (process.env.SAT_BROWSER_TESTS === "1") {
      const { exercise } = await import("./phase4-browser.mjs");
      await exercise(
        { base, cookieJars, mode },
        async function teachingReview({ open }) {
          const page = await open(owner, "instructor-analytics");
          await page
            .locator("#role-classroom-selection")
            .selectOption({ label: title });
          await page
            .locator("summary")
            .filter({ hasText: "Reteaching, distractors" })
            .press("Enter");
          await page
            .locator("summary")
            .filter({ hasText: "Distractor analysis" })
            .press("Enter");
          await page
            .getByText(/Frequent distractor/, { exact: false })
            .first()
            .waitFor();
          await page
            .locator("summary")
            .filter({ hasText: "Reteaching outcomes" })
            .press("Enter");
          await page.getByText(/2 assigned · 1 completed lessons/).waitFor();
          await page.getByText(/Review difference of 2/).waitFor();
          const approve = page.getByRole("button", {
            name: "Approve calibration decision",
          });
          await checkLayout(page, "teaching-review", approve);
          await page
            .getByRole("combobox", {
              name: "Calibration decision",
              exact: true,
            })
            .selectOption("keep");
          await page.getByLabel("Academic rationale").fill(decision.reason);
          await approve.press("Enter");
          await page.getByText(/Owner decision ·/).waitFor();
          const student = await open(learner, "student-assignments");
          await student
            .getByLabel("Search assignments", { exact: true })
            .fill(title);
          await student
            .locator("article[data-assignment-id]")
            .filter({ hasText: title })
            .getByRole("button", { name: /Open assignment|Review/ })
            .first()
            .press("Enter");
          await student
            .getByRole("navigation", { name: "Student classroom sections" })
            .getByRole("button", { name: "My progress" })
            .press("Enter");
          await student
            .locator("summary")
            .filter({ hasText: "Homework follow-up lessons" })
            .press("Enter");
          await student.getByText(/Mastery verified/).waitFor();
          await checkLayout(
            student,
            "classroom-mastery",
            student.getByRole("button", {
              name: "Refresh evidence",
              exact: true,
            }),
          );
        },
      );
    } else await evidence(owner, decision);
    await evidence(owner, decision, 403);
    const saved = raw();
    assert.deepEqual(
      saved.submissions.find((s) => s.id === submission).teacherRubric,
      published,
    );
    assert.deepEqual(saved.teachingEvidence.samples[0].prior, published);
    assert.equal(saved.teachingEvidence.samples[0].decision.by, ids[owner]);
    assert.ok(
      !Object.hasOwn((await api(owner, path)).room, "teachingEvidence"),
    );
    const review = (u, input) =>
      api(u, "/api/academic-review", { scope: roomId, ...input });
    const { id: dispute } = await review(learner, {
      action: "submit",
      attempt: submission,
      version: attach.version,
      source: "classroom",
      reason: "Wrong key",
      evidence: "Four times nine is thirty-six.",
    });
    const reason = "Verified by substitution.";
    await review(owner, { action: "assign", dispute });
    await review(owner, { action: "accept", dispute, reason });
    const proposal = { dispute, reason, key: "0" };
    const { preview } = await review(owner, { action: "preview", ...proposal });
    await review(owner, {
      action: "approve",
      ...proposal,
      token: preview.token,
      confirm: true,
    });
    const updated = await evidence(owner);
    assert.equal(updated.outcomes[0].before, 1);
    assert.equal(updated.options[0].correct, 2);
    assert.ok(updated.lessons.every((r) => r.corrected));
    assert.equal(updated.outcomes[0].matched, 1);
    await permission(peer, { action: "decline", grantId: grant, roomId });
    await evidence(peer, undefined, 403);
    console.log(
      "PASS",
      mode,
      "I16, T03, T08 and T16 · independent checks, releases, blind grading, corrected comparison and revocation",
    );
  }
}
