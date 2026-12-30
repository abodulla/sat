import { availableWorkspaceModes, dynamicWorkspaceEnabled } from "../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { correctionFixture } from "./phase6-corrections.mjs";
import { checkLayout } from "./phase5-layout.mjs";

export async function runStudent(context) {
  const { base, request, registerAccount } = context;
  assert.equal(new URL(base).hostname, "127.0.0.1");
  const ids = {
    admin: (await request("/api/auth/me", { user: "admin" })).user.id,
  };
  const call = (
    user,
    path,
    body,
    status = 200,
    method = body ? "POST" : "GET",
  ) =>
    request(path, { user, body, status, method, expectedAccountId: ids[user] });
  for (const mode of availableWorkspaceModes.toReversed()) {
    const learner = "p6-progress-" + mode,
      other = "p6-progress-peer-" + mode,
      owner = "p6-progress-owner-" + mode;
    const create = async (user) => {
      const result = await registerAccount(user, {
        name: "Study " + user,
        email: user + "@example.test",
        password: "isolated-progress-password",
        role: "student",
        workspaceExperience: mode,
      });
      ids[user] = result.user.id;
      return result.data;
    };
    const initial = await create(learner);
    const sessionId = randomUUID();
    const questions = (
      await call(
        learner,
        "/api/questions?section=math&category=Algebra&count=10",
      )
    ).questions;
    assert.ok(questions.length >= 9);
    const answers = questions.map((q, i) => ({
      id: q.id,
      answer: i % 4,
      guessed: i === 0,
    }));
    const reflections = Object.fromEntries(
      questions
        .slice(0, 3)
        .map((q, i) => [q.id, { confidence: ["low", "medium", "high"][i] }]),
    );
    const grade = (details) =>
      call(learner, "/api/practice/grade", {
        sessionId,
        answers,
        reflections: details,
      });
    const { submittedAt, ...result } = await grade(reflections);
    const forged = {
      ...reflections,
      [questions[0].id]: { confidence: "high" },
    };
    assert.deepEqual((await grade(forged)).reflections, reflections);
    const date = new Date(submittedAt).toISOString();
    const practice = {
      ...result,
      id: sessionId,
      date,
      section: "math",
      category: "Algebra",
      seconds: 100,
      answers: Object.fromEntries(answers.map((a) => [a.id, a.answer])),
      questionIds: questions.map((q) => q.id),
    };
    const score = {
      id: "entered",
      date: date.slice(0, 10),
      rw: 620,
      math: 670,
      source: "Practice report",
      notes: "Isolated fixture",
    };
    const save = (record, status) =>
      call(
        learner,
        "/api/workspace",
        { data: { ...initial, tests: [score], practices: [record] } },
        status,
        "PUT",
      );
    await save(practice);
    await save({ ...practice, reflections: forged }, 409);
    const read = () =>
      call(learner, "/api/account/learning-feature?feature=analytics.advanced");
    const { progress, analytics } = await read();
    assert.equal(analytics.overall.total, questions.length);
    assert.equal(progress.current.sessions, 1);
    assert.equal(progress.groups.unknown.total, questions.length - 3);
    assert.equal(progress.guessed.total, 1);
    assert.ok(progress.estimates[1].interval);
    for (const target of (dynamicWorkspaceEnabled ? [mode === "dynamic" ? "ai" : "dynamic", mode] : [mode])) {
      await call(
        learner,
        "/api/account/workspace-experience",
        {
          workspaceExperience: target,
          expectedWorkspaceExperience: !dynamicWorkspaceEnabled || target === "dynamic" ? "ai" : "dynamic",
        },
        200,
        "PUT",
      );
      assert.deepEqual((await read()).progress.groups, progress.groups);
      const saved = (await call(learner, "/api/workspace")).data;
      assert.deepEqual(saved.practices[0].reflections, reflections);
      assert.equal(saved.tests[0].math, 670);
    }
    await create(owner);
    await create(other);
    await call("admin", "/api/admin/users", {
      email: owner + "@example.test",
      role: "instructor",
      reason: "Class learning report verification",
    });
    const preference = "/api/account/role-experience?role=instructor";
    const prior = (await call(owner, preference)).workspaceExperience;
    if (prior !== mode)
      await call(
        owner,
        preference,
        { workspaceExperience: mode, expectedWorkspaceExperience: prior },
        200,
        "PUT",
      );
    const title = "Academic progress " + mode;
    const { id, code } = await call(
      owner,
      "/api/classrooms",
      { action: "create", name: title },
      201,
    );
    const path = "/api/classrooms/" + id;
    for (const user of [learner, other]) {
      await call(user, "/api/classrooms", { action: "join", code });
      await call(owner, path + "/members", {
        action: "approve",
        studentId: ids[user],
      });
    }
    const q = (
      await call(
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
          prompt: "Solve x + 7 = 15 for x.",
          options: ["8", "5", "3", "2"],
          correct: 1,
          explanation:
            "Deliberately miskeyed isolated fixture for checking report accuracy.",
          rights: "original",
          status: "published",
        },
        201,
      )
    ).question;
    const assignment = {
      title,
      kind: "assignment",
      section: "math",
      count: 1,
      difficulty: "easy",
      durationMinutes: 20,
      materialsDeclaration: "original",
      bankQuestionIds: [q.id],
    };
    const { id: assignmentId } = await call(
      owner,
      path + "/assignments",
      assignment,
      201,
    );
    await call(
      owner,
      path + "/assignments",
      {
        ...assignment,
        title: "Other independent activity",
        bankQuestionIds: [],
      },
      201,
    );
    const attempt = (user, action, body) =>
      call(user, path + "/attempt", { action, assignmentId, ...body });
    const started = await attempt(learner, "start");
    await attempt(other, "start");
    const submission = (
      await attempt(learner, "submit", {
        answers: [{ id: started.questions[0].id, answer: 0 }],
      })
    ).submission;
    const report = path + "/learning-report";
    await call(other, report, undefined, 403);
    const summary = await call(owner, report);
    assert.deepEqual(summary.attempts, []);
    assert.deepEqual(
      [
        summary.completed,
        summary.assigned,
        summary.participants,
        summary.population,
      ],
      [1, 4, 2, 2],
    );
    const reverse = await correctionFixture({
      call,
      scope: id,
      learner,
      reviewer: owner,
      attempt: submission.id,
      inspect: async (stage) => {
        const detail = await call(owner, report + "?attempts=1");
        assert.equal(detail.attempts[0].id, submission.id);
        assert.deepEqual(detail.accuracy, {
          correct: stage === "approved" ? 1 : 0,
          total: 1,
        });
        assert.deepEqual(detail.sections.math, detail.accuracy);
        assert.equal(detail.overview.totalSubmissions, 1);
      },
    });
    async function reverseAndRemoveLearner() {
      await reverse();
      const joinedAt = (await call(owner, path)).room.members.find(
        (m) => m.id === ids[learner],
      ).joinedAt;
      await call(owner, path + "/members", {
        action: "remove",
        studentId: ids[learner],
        joinedAt,
      });
      assert.deepEqual((await call(owner, report + "?attempts=1")).attempts, []);
    }
    if (process.env.SAT_BROWSER_TESTS === "1") {
      const { exercise } = await import("./phase4-browser.mjs");
      const { checkOffline } = await import("./phase3-offline.mjs");
      await exercise(
        { ...context, mode },
        async function progressReview({ open }) {
          const page = await open(learner, "insights");
          const recap = page.getByRole("region", {
            name: "Weekly practice recap",
          });
          const compare = recap.getByRole("button", { name: "Compare skills" });
          await compare.press("Enter");
          await recap.getByText(/Only skills with/).waitFor();
          await page
            .getByRole("heading", { name: "Practice estimate" })
            .waitFor();
          await checkLayout(
            page,
            "progress",
            recap.getByRole("button", { name: "Set up practice" }),
          );
          await page.reload({ waitUntil: "domcontentloaded" });
          await page
            .getByRole("heading", { name: "Confidence before feedback" })
            .waitFor();
          await checkOffline({
            page,
            mode,
            theme: mode === "ai" ? "dark" : "light",
            go: async (view) => {
              await page.goto("/?view=" + view, {
                waitUntil: "domcontentloaded",
              });
              await page
                .locator('.role-layout[data-page="' + view + '"]')
                .waitFor();
            },
          });
          const instructor = await open(owner, "instructor-analytics");
          const results = instructor.getByRole("region", {
            name: "Classroom results",
          });
          await results
            .getByRole("button", { name: "View supporting attempts" })
            .press("Enter");
          const details = results.getByRole("region", {
            name: "Supporting attempts",
          });
          const find = results.getByRole("searchbox", { name: "Find a student in the overview" });
          const rows = results.locator(".class-results-roster tbody tr");
          await details.waitFor();
          assert.equal(await rows.count(), 2);
          await find.fill("PEER");
          assert.equal(await rows.count(), 1);
          assert.match(await rows.innerText(), /peer/);
          await find.fill("missing student");
          await results.getByText(/No students match these filters/).waitFor();
          await results.getByLabel("Overdue work only").check();
          await results.getByRole("button", { name: "Reset overview" }).press("Enter");
          assert.equal(await rows.count(), 2);
          assert.equal(await find.inputValue(), "");
          assert.ok(await find.evaluate(node => document.activeElement === node));
          assert.ok(!(await results.getByLabel("Overdue work only").isChecked()));
          await details.getByLabel("Filter attempts by learner").selectOption(ids[learner]);
          await details.locator("summary").first().press("Enter");
          await details.getByText("Attempt " + submission.id).waitFor();
          await checkLayout(
            instructor,
            "learning-report",
            details.getByLabel("Filter attempts by learner"),
          );
          await reverseAndRemoveLearner();
          await results.getByRole("button", { name: "Refresh results" }).press("Enter");
          await details.getByText(/no longer in the report/).waitFor();
          assert.equal(await details.getByText("Attempt " + submission.id).count(), 0);
          assert.equal(await rows.count(), 1);
          const learnerFilter = details.getByLabel("Filter attempts by learner");
          assert.equal(await learnerFilter.locator("option:checked").innerText(), "Learner unavailable");
          await learnerFilter.selectOption("");
          await details.getByText("No released attempts for this selection.").waitFor();
        },
      );
    } else await reverseAndRemoveLearner();
    console.log(
      "PASS",
      mode,
      "S12 A06 A14 I15 · confidence lock, estimates, mode changes, class counts, correction and learner removal",
    );
  }
}
