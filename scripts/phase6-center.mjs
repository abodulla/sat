import { availableWorkspaceModes } from "../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { approveFixtureCenter } from "./test-center-review.mjs";
import { correctionFixture } from "./phase6-corrections.mjs";
import { checkLayout } from "./phase5-layout.mjs";

export async function runCenter({
  request,
  registerAccount,
  base,
  cookieJars,
  values,
  storagePrefix,
}) {
  assert.equal(new URL(base).hostname, "127.0.0.1");
  const center = "p6-center",
    teacher = "p6-center-teacher",
    staff = "p6-center-staff",
    waiting = "p6-waiting";
  const learners = ["p6-course-1", "p6-course-2", "p6-course-3"];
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
  for (const u of [center, teacher, staff, waiting, ...learners]) {
    const email = u + "@example.test";
    ids[u] = (
      await registerAccount(u, {
        name: "Test " + u,
        email,
        password: "isolated-reporting-password",
        role: u === center ? "center" : "student",
        preferredExam: "sat",
      })
    ).user.id;
    if (u === teacher || u === staff)
      await call("admin", "/api/admin/users", {
        email,
        role: "instructor",
        reason: "Academic reporting test",
      });
  }
  await approveFixtureCenter(request, center, ids[center]);
  for (const u of [teacher, staff]) {
    await call(center, "/api/consent-links", {
      action: "request",
      kind: "center",
      email: u + "@example.test",
    });
    await call(u, "/api/consent-links", {
      action: "approve",
      kind: "center",
      requesterId: ids[center],
    });
  }
  const branchId = randomUUID(),
    endpoint = "/api/center/academic";
  await call(center, "/api/center/rooms", {
    action: "addBranch",
    name: "Reporting branch",
    location: "North",
    id: branchId,
  });
  const bank = JSON.parse(
    await readFile("lib/content/mastery-skills.json", "utf8"),
  );
  const date = (n) => new Date(n).toISOString().slice(0, 10);
  for (const mode of availableWorkspaceModes.toReversed()) {
    for (const u of [center, learners[0], teacher]) {
      const path =
        u === learners[0]
          ? "/api/account/workspace-experience"
          : "/api/account/role-experience?role=" +
            (u === center ? "center" : "instructor");
      const { workspaceExperience: expectedWorkspaceExperience } = await call(
        u,
        path,
      );
      if (expectedWorkspaceExperience !== mode)
        await call(
          u,
          path,
          { expectedWorkspaceExperience, workspaceExperience: mode },
          200,
          "PUT",
        );
    }
    const name =
      "Academic reporting and independent follow-up course for Saturday learners " +
      mode;
    const { proposal } = await call(
      center,
      "/api/center/classrooms",
      {
        action: "propose",
        name,
        instructorId: ids[teacher],
        idempotencyKey: randomUUID(),
      },
      201,
    );
    const classroomId = proposal.id,
      url = "/api/classrooms/" + classroomId,
      desk = "/api/center/classrooms/" + classroomId;
    const scopes = ["reporting", "attendance", "enrollment", "schedule"];
    await call(teacher, "/api/center/instructor-proposals", {
      action: "approve",
      proposalId: classroomId,
      scopes,
    });
    await call(center, "/api/center/rooms", {
      action: "place",
      id: classroomId,
      branchId,
    });
    const { code } = (await call(teacher, url)).room;
    for (const u of [...learners, waiting]) {
      await call(u, "/api/classrooms", {
        action: "join",
        code,
        centerConsent: { centerId: ids[center], version: 1 },
      });
      if (u !== waiting)
        await call(teacher, url + "/members", {
          action: "approve",
          studentId: ids[u],
        });
    }
    const report = (u = center, status = 200, branch = branchId) =>
      call(
        u,
        endpoint + "?classroomId=" + classroomId + "&branchId=" + branch,
        undefined,
        status,
      );
    const write = (u, data, status = 200) =>
      call(
        u,
        endpoint,
        { classroomId, branchId, confirm: true, ...data },
        status,
      );
    const initial = await report();
    assert.deepEqual(
      [initial.report.forecast.lower, initial.report.forecast.upper],
      [3, 4],
    );
    await report(center, 403, randomUUID());
    await report(staff, 403);
    await report(waiting, 403);
    await call(teacher, url + "/members", {
      action: "reject",
      studentId: ids[waiting],
    });
    assert.equal((await report()).report.forecast.waiting, 0);
    const delegate = async (scopes) =>
      call(center, desk, {
        action: "staff",
        staffId: ids[staff],
        branchId,
        scopes,
        expectedRevision: (await call(center, desk)).classroom.revision,
      });
    await delegate(["schedule"]);
    const duty = (await call(staff, "/api/center/staff")).duties.find(
      (d) => d.id === classroomId,
    );
    await call(staff, "/api/center/staff", {
      action: "accept-duty",
      roomId: classroomId,
      grantId: duty.grantId,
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
        prompt: mode === "ai" ? "Find x when 7x = 28." : "Find x when 8x = 32.",
        options: ["4", "1", "2", "3"],
        correct: 1,
        explanation:
          "Isolated fixture for reviewing a deliberately miskeyed response.",
        rights: "original",
        status: "published",
      },
      201,
    );
    const { id: assignmentId } = await call(
      teacher,
      url + "/assignments",
      {
        title: "Independent check " + mode,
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
    const attempts = [];
    for (const user of learners) {
      const attempt = (body) =>
        call(user, url + "/attempt", { assignmentId, ...body });
      const { questions } = await attempt({ action: "start" });
      attempts.push(
        (
          await attempt({
            action: "submit",
            answers: [{ id: questions[0].id, answer: 0 }],
          })
        ).submission.id,
      );
    }
    assert.equal((await report()).report.current.performance, null);
    await call(teacher, url + "/instructor", {
      action: "release",
      assignmentId,
      expectedRelease: null,
    });
    const evidence = (user, input) => call(user, url + "/evidence", input);
    const roomKey = storagePrefix + "academy-room:" + classroomId;
    const raw = () => JSON.parse(values.get(roomKey));
    for (const [index, u] of learners.entries()) {
      const source = (await evidence(teacher)).assignments.find(
        (s) => s.id === attempts[index],
      );
      await evidence(teacher, {
        action: "attach",
        submission: source.id,
        version: source.mistakes[0].version,
        instruction: "Divide each side of the equation by the coefficient.",
        level: "standard",
      });
      const { id } = (await evidence(u)).lessons[0];
      await evidence(u, { action: "complete", id });
      for (const attempt of [0, 1]) {
        if (attempt) {
          // Advance only the isolated lesson's eligibility clock.
          const data = raw(),
            lesson = data.teachingEvidence.lessons.find((l) => l.id === id);
          const delta = 49 * 3600000;
          lesson.assigned -= delta;
          lesson.completed -= delta;
          lesson.checks[0].issued -= delta;
          lesson.checks[0].answer.at -= delta;
          values.set(roomKey, JSON.stringify(data));
        }
        const q = (await evidence(u, { action: "draw", id, attempt }))
          .lessons[0].question;
        await evidence(u, {
          action: "answer",
          id,
          question: q.id,
          method: "independent",
          selected: bank.find((b) => b.id === q.id).correct,
        });
      }
    }
    assert.equal((await report()).report.current.followUp.standard.verified, 3);
    assert.equal((await report()).report.current.followUp.delayed.correct, 3);
    const cross = await (
      await import("./phase6-cross-role.mjs")
    ).crossRole({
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
    });
    const undo = await correctionFixture({
      invalidate: cross.invalidate,
      call,
      scope: classroomId,
      learner: learners[0],
      reviewer: teacher,
      attempt: attempts[0],
      inspect: async (stage, preview) => {
        await cross.inspect(stage, preview);
        const count = stage === "approved" ? 3 : 0;
        const { current, previous } = (await report()).report;
        assert.equal(current.performance.earned, count);
        assert.equal(current.performance.possible, 3);
        assert.equal(current.followUp.corrected, count);
        assert.equal(
          current.breakdown.find((g) => g.label === "Math").correct,
          count,
        );
        assert.equal(previous.performance, null);
        const { csv } = await write(center, { action: "export" });
        assert.ok(csv.includes('"Released points","' + count + '","3"'));
        assert.doesNotMatch(
          csv,
          /p6-course|Divide each|studentId|clarity|suggestion/,
        );
      },
    });
    await undo();
    const open = {
      action: "survey",
      from: date(Date.now()),
      to: date(Date.now()),
    };
    const [survey] = (await write(center, open)).forms;
    await write(center, open, 409);
    const vote = {
      action: "respond",
      survey: survey.id,
      clarity: "5",
      pacing: "4",
      suggestion: "More examples",
    };
    await write(waiting, vote, 403);
    const race = await Promise.all(
      [1, 2].map(() => write(learners[1], vote, [200, 409])),
    );
    assert.equal(race.filter((r) => r.forms).length, 1);
    await write(learners[1], vote, 409);
    await write(learners[2], vote);
    assert.equal((await report()).forms[0].results, null);
    const start = Date.now() + (mode === "ai" ? 72 : 48) * 3600000;
    const schedule = {
      action: "schedule",
      start: new Date(start).toISOString(),
      revision: (await report()).revision,
    };
    const [meeting] = (await write(center, schedule)).meetings;
    await write(center, schedule, 409);
    await call(
      teacher,
      "/api/family-meetings",
      { action: "offer", roomId: classroomId, start, minutes: 30 },
      409,
    );
    const [assigned] = (
      await write(center, {
        action: "task",
        meeting: meeting.id,
        revision: meeting.revision,
        owner: ids[staff],
        task: "Arrange an extra algebra session",
        due: date(start + 86400000),
      })
    ).meetings;
    assert.equal(
      (await report(staff)).meetings[0].tasks[0].task,
      "Arrange an extra algebra session",
    );
    assert.equal((await report(staff)).report, undefined);
    await delegate([]);
    await report(staff, 403);
    const [reassigned] = (
      await write(center, {
        action: "reassign",
        meeting: meeting.id,
        revision: assigned.revision,
        owner: ids[teacher],
        item: assigned.tasks[0].id,
      })
    ).meetings;
    await write(teacher, {
      action: "complete",
      item: assigned.tasks[0].id,
      meeting: meeting.id,
      revision: reassigned.revision,
      result: "Practice session arranged",
    });
    const meetingKey = storagePrefix + "academic-meetings:v1:" + ids[center];
    const rows = JSON.parse(values.get(meetingKey));
    const currentMeeting = rows.find((m) => m.id === meeting.id);
    currentMeeting.start = Date.now() - 3600000;
    currentMeeting.end = Date.now() - 1800000;
    values.set(meetingKey, JSON.stringify(rows));
    await write(teacher, {
      action: "discuss",
      meeting: meeting.id,
      revision: (await report()).meetings[0].revision,
      note: "Independent check progress reviewed.",
    });
    const calendar = (
      await call(teacher, endpoint + "?calendar=1")
    ).groups.find((g) => g.classroomId === classroomId);
    assert.equal(
      calendar.meetings[0].tasks[0].result,
      "Practice session arranged",
    );
    assert.match(
      calendar.meetings[0].history.at(-1).text,
      /Independent check progress/,
    );
    if (process.env.SAT_BROWSER_TESTS === "1") {
      const { exercise } = await import("./phase4-browser.mjs");
      await exercise(
        { mode, base, cookieJars },
        async function academicCenter({ open }) {
          const student = await open(learners[0], "classrooms");
          await student
            .locator("article.hybrid-classroom-card")
            .filter({ hasText: name })
            .getByRole("button", { name: "Open classroom", exact: true })
            .press("Enter");
          const survey = student.getByRole("region", {
            name: "Anonymous course feedback",
          });
          await survey.getByLabel("Lesson clarity").selectOption("5");
          await survey.getByLabel("Pace of lessons").selectOption("4");
          await survey
            .getByLabel("What would help next time?")
            .selectOption("More examples");
          await survey
            .getByRole("button", { name: "Submit feedback" })
            .press("Enter");
          await survey.getByText(/feedback is recorded/).waitFor();
          const page = await open(center, "center-reports");
          await page
            .getByRole("combobox", { name: "Filter by branch" })
            .selectOption(branchId);
          await page
            .getByRole("combobox", { name: "Filter by classroom", exact: true })
            .selectOption(classroomId);
          const panel = page.getByRole("region", {
            name: "Academic classroom report",
          });
          await panel.getByText("Group demand forecast").waitFor();
          const method = panel.locator("summary", { hasText: "How to read these results" });
          await method.press("Enter");
          await panel.getByText(/Missing marks are never absences/).waitFor();
          await method.press("Space");
          await panel
            .locator("summary")
            .filter({ hasText: "Academic review meetings" })
            .press("Enter");
          await panel.getByText(/Independent check progress/).waitFor();
          await panel
            .locator("summary")
            .filter({ hasText: "Anonymous course feedback" })
            .press("Enter");
          await panel
            .getByRole("button", { name: "Close survey" })
            .press("Enter");
          await panel.getByText(/3 responses · Lesson clarity 5.0/).waitFor();
          const download = panel.getByRole("button", {
            name: "Download academic CSV",
          });
          await checkLayout(page, "center-academic", download);
          const selected = page.getByText("Selected classroom · " + name, {
            exact: false,
          });
          assert.ok(
            await selected.evaluate(
              (el) => el.scrollWidth <= el.clientWidth + 1,
            ),
          );
          const event = page.waitForEvent("download");
          await download.press("Enter");
          assert.match(
            await readFile(await (await event).path(), "utf8"),
            /"Standard mastery","3","3"/,
          );
        },
      );
    } else {
      await write(learners[0], vote);
      assert.equal((await report()).forms[0].results, null);
      await write(center, { action: "close", survey: survey.id });
    }
    const [closed] = (await report()).forms;
    assert.equal(closed.results.count, 3);
    assert.deepEqual(closed.results.suggestions, ["More examples"]);
    assert.doesNotMatch(
      JSON.stringify(closed),
      /eligibility|token|p6-course|timestamp|submitted/,
    );
    await write(learners[0], vote, 409);
    await call(teacher, "/api/center/instructor-proposals", {
      action: "set-management",
      roomId: classroomId,
      enabled: false,
      expectedRevision: raw().centerManagement.revision,
    });
    await report(center, 403);
    await report(learners[0], 403);
    await write(center, { action: "export" }, 403);
    assert.equal(
      (await call(teacher, endpoint + "?calendar=1")).groups.length,
      0,
    );
    console.log(
      "C14 L11 L12 L15 reporting, private survey, academic meetings, demand and revocation",
      mode,
    );
  }
}
