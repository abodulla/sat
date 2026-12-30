import { availableWorkspaceModes } from "../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { checkLayout } from "./phase5-layout.mjs";

export async function runFamily({
  request,
  registerAccount,
  base,
  cookieJars,
  values,
  storagePrefix,
  interrupt,
}) {
  assert.equal(new URL(base).hostname, "127.0.0.1");
  for (const mode of availableWorkspaceModes.toReversed()) {
    const learner = "p6-report-" + mode,
      guardian = learner + "-parent",
      other = learner + "-peer";
    const accounts = {};
    const call = (
      user,
      path,
      body,
      status = 200,
      method = body ? "POST" : "GET",
    ) =>
      request(path, {
        user,
        method,
        body,
        status,
        expectedAccountId: accounts[user].id,
      });
    const name = "A learner with a long name for narrow reporting screens";
    for (const id of [learner, guardian, other]) {
      const student = id === learner;
      accounts[id] = (
        await registerAccount(id, {
          name: student ? name : "Test " + id,
          email: id + "@example.test",
          password: "isolated-family-reports",
          role: student ? "student" : "parent",
          ...(student ? { workspaceExperience: mode } : {}),
        })
      ).user;
      if (!student) {
        const path = "/api/account/role-experience?role=parent";
        const { workspaceExperience: expectedWorkspaceExperience } = await call(
          id,
          path,
        );
        if (expectedWorkspaceExperience !== mode)
          await call(
            id,
            path,
            { workspaceExperience: mode, expectedWorkspaceExperience },
            200,
            "PUT",
          );
      }
    }
    const studentId = accounts[learner].id;
    const parentId = accounts[guardian].id;
    const link = "/api/consent-links";
    const permissions = {
      scores: true,
      activity: true,
      assignments: true,
      attendance: false,
      calendar: false,
    };
    async function connect(user) {
      await call(user, link, {
        kind: "parent",
        action: "request",
        email: accounts[learner].email,
      });
      await call(learner, link, {
        kind: "parent",
        action: "approve",
        requesterId: accounts[user].id,
        permissions,
      });
      return (await call(user, link + "?kind=parent")).links[0];
    }
    const date = new Date().toISOString().slice(0, 10);
    const month = date.slice(0, 7);
    const pathFor = (record, user = guardian) =>
      "/api/monthly-reports?" +
      new URLSearchParams({
        learner: studentId,
        guardian: accounts[user].id,
        consent: record.updatedAt,
        month,
      });
    const access = await connect(guardian);
    const monthly = pathFor(access);
    const results =
      "/api/family-results?" +
      new URLSearchParams({ learner: studentId, consent: access.updatedAt });
    const first = await call(learner, monthly);
    const action = (action, version = first.version, status = 200) =>
      call(learner, monthly, { action, version }, status);
    assert.equal(first.status, "draft");
    assert.equal(first.local, true);
    assert.equal((await call(guardian, monthly)).report, undefined);
    await call(other, results, undefined, 403);
    await call(other, monthly, undefined, 403);
    await call(
      guardian,
      monthly,
      { action: "approve", version: first.version },
      403,
    );
    await action("deliver", first.version, 409);
    assert.equal((await action("reject")).status, "rejected");
    await action("deliver", first.version, 409);
    assert.equal((await action("approve")).status, "approved");
    const questions = (
      await call(
        learner,
        "/api/questions?section=math&category=Algebra&count=10",
      )
    ).questions;
    const id = randomUUID();
    const answers = questions.map(({ id }, i) => ({ id, answer: i % 4 }));
    const { submittedAt, ...graded } = await call(
      learner,
      "/api/practice/grade",
      { sessionId: id, answers },
    );
    const practice = {
      ...graded,
      id,
      date: new Date(submittedAt).toISOString(),
      section: "math",
      category: "Algebra",
      seconds: 100,
      answers: Object.fromEntries(answers.map((a) => [a.id, a.answer])),
      questionIds: questions.map((q) => q.id),
    };
    const score = {
      id: "recorded",
      date,
      rw: 610,
      math: 640,
      source: "Bluebook practice",
      notes: "Private family fixture",
    };
    const { data } = await call(learner, "/api/workspace");
    await call(
      learner,
      "/api/workspace",
      { data: { ...data, tests: [score], practices: [practice] } },
      200,
      "PUT",
    );
    const teacher = learner + "-teacher";
    accounts.admin = (await request("/api/auth/me", { user: "admin" })).user;
    accounts[teacher] = (
      await registerAccount(teacher, {
        name: "Family report instructor",
        email: teacher + "@example.test",
        password: "isolated-family-report-teacher",
        role: "student",
      })
    ).user;
    await call("admin", "/api/admin/users", {
      email: accounts[teacher].email,
      role: "instructor",
      reason: "Family reporting exercise",
    });
    const room = await call(
      teacher,
      "/api/classrooms",
      {
        action: "create",
        name: "Long classroom name for skill milestones " + mode,
      },
      201,
    );
    const roomPath = "/api/classrooms/" + room.id;
    await call(learner, "/api/classrooms", { action: "join", code: room.code });
    await call(teacher, roomPath + "/members", {
      action: "approve",
      studentId,
    });
    const { question } = await call(
      teacher,
      "/api/question-bank",
      {
        action: "create",
        operation: randomUUID(),
        exam: "sat",
        section: "math",
        category: "Algebra",
        difficulty: "Easy",
        skill: "linear-one",
        prompt: "Which value solves 4x = 24?",
        options: ["6", "1", "2", "3"],
        correct: 0,
        explanation: "Divide both sides by 4 to get 6.",
        rights: "original",
        status: "published",
      },
      201,
    );
    const { id: assignmentId } = await call(
      teacher,
      roomPath + "/assignments",
      {
        title: "Family follow-up",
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
    const attempt = (body) =>
      call(learner, roomPath + "/attempt", { assignmentId, ...body });
    const started = await attempt({ action: "start" });
    const { submission } = await attempt({
      action: "submit",
      answers: [{ id: started.questions[0].id, answer: 2 }],
    });
    const result = async () => (await call(guardian, results)).report;
    assert.equal((await result()).assignments[0].correct, null);
    await call(teacher, roomPath + "/instructor", {
      action: "release",
      assignmentId,
      expectedRelease: null,
    });
    const evidence = (who, body) => call(who, roomPath + "/evidence", body);
    const assignment = (await evidence(teacher)).assignments[0];
    await evidence(teacher, {
      action: "attach",
      submission: submission.id,
      version: assignment.mistakes[0].version,
      instruction:
        "Divide both sides by four and check the answer by substitution.",
      level: "standard",
    });
    const lesson = (await evidence(learner)).lessons[0];
    await evidence(learner, { action: "complete", id: lesson.id });
    const bank = JSON.parse(
      await readFile("lib/content/mastery-skills.json", "utf8"),
    );
    async function check(attempt) {
      const q = (
        await evidence(learner, { action: "draw", id: lesson.id, attempt })
      ).lessons[0].question;
      await evidence(learner, {
        action: "answer",
        id: lesson.id,
        question: q.id,
        method: "independent",
        selected: bank.find((row) => row.id === q.id).correct,
      });
    }
    await check(0);
    assert.ok((await result()).milestones[0].checkAfter > Date.now());
    const keyRoom = storagePrefix + "academy-room:" + room.id;
    const isolated = JSON.parse(values.get(keyRoom));
    const cycle = isolated.teachingEvidence.lessons[0];
    const elapsed = 49 * 3600000;
    cycle.assigned -= elapsed;
    cycle.completed -= elapsed;
    cycle.checks[0].issued -= elapsed;
    cycle.checks[0].answer.at -= elapsed;
    values.set(keyRoom, JSON.stringify(isolated));
    await check(1);
    const milestone = (await result()).milestones[0];
    assert.equal(milestone.verified, true);
    assert.equal(milestone.improved, true);
    assert.equal((await result()).assignments[0].correct, 0);
    assert.equal((await evidence(teacher)).outcomes[0].after, 1);
    const revised = await call(learner, monthly);
    assert.equal(revised.status, "stale");
    assert.notEqual(revised.version, first.version);
    await action("deliver", first.version, 409);
    const { report } = await call(guardian, results);
    assert.equal(report.scores[0].math, 640);
    assert.ok(report.estimates[1].interval);
    assert.deepEqual(
      report.estimates,
      (
        await call(
          learner,
          "/api/account/learning-feature?feature=analytics.advanced",
        )
      ).progress.estimates,
    );
    assert.doesNotMatch(
      JSON.stringify(report) + revised.report,
      /Private family fixture|explanation|selected|answerType|numericAnswer/,
    );
    assert.equal(
      (await call(learner, monthly)).history.at(-1).status,
      "suppressed",
    );
    const { version } = revised;
    if (process.env.SAT_BROWSER_TESTS === "1") {
      const { exercise } = await import("./phase4-browser.mjs");
      await exercise(
        { mode, base, cookieJars },
        async function reportApproval({ open }) {
          const page = await open(learner, "student-parent-access");
          await page
            .locator("summary")
            .filter({ hasText: "Monthly reports" })
            .press("Enter");
          const approve = page.getByRole("button", {
            name: "Approve this version",
          });
          await approve.waitFor();
          await checkLayout(page, "monthly-approval", approve);
          await approve.press("Enter");
          await page.getByText("Report status · approved").waitFor();
          await page.reload();
          await page
            .locator("summary")
            .filter({ hasText: "Monthly reports" })
            .press("Enter");
          await page
            .getByRole("button", { name: "Deliver to local inbox" })
            .waitFor();
        },
      );
    } else await action("approve", version);
    const peer = await connect(other);
    await call(
      learner,
      pathFor(peer, other),
      { action: "deliver", version },
      409,
    );
    interrupt("family-monthly:v1:" + studentId);
    await action("deliver", version, 503);
    assert.equal((await call(learner, monthly)).status, "approved");
    const jobs = await Promise.all(
      Array.from({ length: 3 }, () => action("deliver", version)),
    );
    assert.ok(jobs.every((r) => r.status === "delivered"));
    assert.equal(
      (await action("deliver", version)).history.filter(
        (e) => e.status === "delivered",
      ).length,
      1,
    );
    const download = { action: "download", version };
    assert.equal(
      (await call(guardian, monthly, download)).report,
      revised.report,
    );
    assert.equal((await call(other, pathFor(peer, other))).report, undefined);
    await call(other, pathFor(peer, other), download, 403);
    const withdrawScores = () =>
      call(learner, link, {
        action: "sharing",
        kind: "parent",
        requesterId: parentId,
        scope: "scores",
        enabled: false,
        expected: access.updatedAt,
      });
    if (process.env.SAT_BROWSER_TESTS === "1") {
      const { exercise } = await import("./phase4-browser.mjs");
      await exercise(
        { mode, base, cookieJars },
        async function familyAcademic({ open }) {
          const page = await open(guardian, "parent-progress");
          const selected = page.getByText("Selected learner ·", {
            exact: false,
          });
          await selected.waitFor();
          assert.ok((await selected.innerText()).includes(name));
          const filter = page.getByRole("combobox", { name: "Practice section", exact: true });
          await filter.selectOption("math");
          const method = page.locator("summary", { hasText: "Which answers count?" });
          await method.press("Enter");
          await page.getByText(/eight fresh, independent answers/).waitFor();
          await method.press("Space");
          assert.equal(await filter.inputValue(), "math");
          await page.getByText(/standard mastery verified/).waitFor();
          await checkLayout(page, "family-academic", filter);
          await page
            .locator("summary")
            .filter({ hasText: "Compare graded sessions" })
            .press("Enter");
          await page
            .locator("summary")
            .filter({ hasText: "Monthly reports" })
            .press("Enter");
          const done = page.waitForEvent("download");
          await page
            .getByRole("button", { name: "Download approved report" })
            .press("Enter");
          assert.match((await done).suggestedFilename(), /SAT-Studio/);
          await withdrawScores();
          await page
            .getByRole("button", { name: "Refresh", exact: true })
            .first()
            .press("Enter");
          await filter.waitFor({ state: "detached" });
          await page
            .getByRole("button", { name: "Download approved report" })
            .waitFor({ state: "detached" });
        },
      );
    } else await withdrawScores();
    await call(guardian, results, undefined, 403);
    await call(guardian, monthly, download, 403);
    const grant = (await call(guardian, link + "?kind=parent")).links[0];
    const freshResults = (
      await call(
        guardian,
        results.replace(
          encodeURIComponent(access.updatedAt),
          encodeURIComponent(grant.updatedAt),
        ),
      )
    ).report;
    assert.equal(freshResults.scores, undefined);
    assert.equal(freshResults.estimates, undefined);
    assert.equal(freshResults.milestones, undefined);
    const path = pathFor(grant);
    const updated = await call(learner, path);
    await call(learner, path, { action: "approve", version: updated.version });
    await call(learner, link, {
      action: "revoke",
      kind: "parent",
      requesterId: parentId,
      expected: grant.updatedAt,
    });
    await call(
      learner,
      path,
      { action: "deliver", version: updated.version },
      403,
    );
    await call(guardian, path, undefined, 403);
    await call(
      guardian,
      "/api/assistant",
      {
        kind: "family",
        subject: studentId,
        confirmed: true,
        requestId: randomUUID(),
      },
      403,
    );
    const peerPath = pathFor(peer, other);
    const review = await call(learner, peerPath);
    await call(learner, peerPath, {
      action: "approve",
      version: review.version,
    });
    // Expire just this isolated grant, without sleeping or altering system time.
    const key = storagePrefix + "consent-links:v1:parent:" + studentId;
    const grants = JSON.parse(values.get(key));
    grants.find((r) => r.actorId === accounts[other].id).expires = {
      scores: Date.now() - 1,
    };
    values.set(key, JSON.stringify(grants));
    await call(
      learner,
      peerPath,
      { action: "deliver", version: review.version },
      409,
    );
    assert.equal((await call(other, peerPath)).report, undefined);
    console.log(
      "PASS",
      mode,
      "P04 P05 F11 · verified homework mastery, estimates, recipient and consent isolation, stale approvals, local delivery, expiry and retries",
    );
  }
}
