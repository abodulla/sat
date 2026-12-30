import { availableWorkspaceModes } from "../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { approveFixtureCenter } from "./test-center-review.mjs";

export async function testPhase4({
  base,
  request,
  fileRequest,
  registerAccount,
  cookieJars,
  values,
  storagePrefix,
}) {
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
    request(path, { user, expectedAccountId: ids[user], body, status, method });
  const email = (u) => "phase4-" + u + "@example.test";
  const create = async (u, role) => {
    const data = await registerAccount("p4-" + u, {
      name: "Test " + u,
      email: email(u),
      password: "phase-four-test-password",
      role: role === "instructor" ? "student" : role,
      preferredExam: "sat",
    });
    cookieJars.set(u, cookieJars.get("p4-" + u));
    ids[u] = data.user.id;
    if (role === "instructor")
      await call("admin", "/api/admin/users", {
        email: email(u),
        role,
        reason: "Teaching and cover testing",
      });
    if (role === "center") await approveFixtureCenter(request, u, ids[u]);
  };
  const roles = {
    teacher: "instructor",
    peer: "instructor",
    student: "student",
    other: "student",
    center: "center",
    guardian: "parent",
  };
  for (const [u, r] of Object.entries(roles)) await create(u, r);
  const connect = async (owner, target, kind, permissions) => {
    await call(owner, "/api/consent-links", {
      action: "request",
      kind,
      email: email(target),
    });
    await call(target, "/api/consent-links", {
      action: "approve",
      kind,
      requesterId: ids[owner],
      permissions,
    });
  };
  await connect("guardian", "student", "parent", {
    scores: true,
    activity: false,
    attendance: true,
    calendar: true,
    assignments: true,
  });
  const classroom = async (owner, name) => {
    await connect("center", owner, "center");
    const { proposal } = await call(
      "center",
      "/api/center/classrooms",
      {
        action: "propose",
        name,
        instructorId: ids[owner],
        idempotencyKey: randomUUID(),
        description: "Fictional practice group",
      },
      201,
    );
    await call(owner, "/api/center/instructor-proposals", {
      action: "approve",
      proposalId: proposal.id,
      scopes: ["enrollment", "attendance", "schedule", "reporting"],
    });
    return proposal.id;
  };
  const room = await classroom("teacher", "Phase Four Algebra"),
    second = await classroom("peer", "Phase Four Geometry");
  const url = "/api/classrooms/" + room,
    desk = "/api/lessons",
    program = "/api/academic-calendar?center=" + ids.center;
  const get = async (u) =>
    (await call(u, desk)).rooms.find((r) => r.id === room);
  const doIt = async (u, action, input = {}, status = 200) => {
    const revision = (await get(u)).revision;
    const answer = await call(
      u,
      desk,
      { room, revision, action, ...input },
      status,
    );
    return answer.rooms?.find((r) => r.id === room);
  };
  const operate = async (u, action, input = {}, status = 200) => {
    const revision = (await call(u, program)).view.revision;
    return (await call(u, program, { revision, action, ...input }, status))
      .view;
  };
  const iso = (h) => new Date(Date.now() + 3600000 * h).toISOString();
  const { code } = (await call("teacher", url)).room;
  for (const u of ["student", "other"])
    await call(u, "/api/classrooms", {
      action: "join",
      code,
      centerConsent: { centerId: ids.center, version: 1 },
    });
  const rows = ids.student + ",Test student";
  await doIt("center", "offer", {
    rows: rows + "\n" + rows + "\ninvalid",
    confirm: true,
  });
  await doIt("student", "acceptOffer");
  await call("teacher", url + "/members", {
    action: "approve",
    studentId: ids.other,
  });
  await call("admin", desk, undefined, 403);
  const booking = (body, status) =>
    call("center", "/api/center/rooms", body, status);
  const east = randomUUID(),
    west = randomUUID(),
    venue = randomUUID();
  for (const [id, location, cls] of [
    [east, "East", room],
    [west, "West", second],
  ]) {
    await booking({
      action: "addBranch",
      name: location + " campus",
      location,
      id,
    });
    await booking({ action: "place", id: cls, branchId: id });
    await booking({
      action: "add",
      id: cls === room ? venue : randomUUID(),
      name: "Lab",
      location,
      capacity: 10,
      equipment: "Screen",
      accessible: true,
    });
  }
  const data = new FormData();
  data.append(
    "file",
    new Blob(["Practice linear equations."], { type: "text/plain" }),
    "lesson.txt",
  );
  const { file } = await (
    await fileRequest(url + "/files", {
      method: "POST",
      body: data,
      user: "teacher",
      status: 201,
    })
  ).json();
  let before;
  for (const [now, mode] of availableWorkspaceModes.toReversed().entries()) {
    for (const [u, role] of Object.entries(roles)) {
      const path =
        role === "student"
          ? "/api/account/workspace-experience"
          : "/api/account/role-experience?role=" + role;
      const expectedWorkspaceExperience = (await call(u, path))
        .workspaceExperience;
      if (expectedWorkspaceExperience !== mode)
        await call(
          u,
          path,
          { workspaceExperience: mode, expectedWorkspaceExperience },
          200,
          "PUT",
        );
      assert.equal((await call(u, path)).workspaceExperience, mode);
    }
    const date = iso(-24 * (now + 1)).slice(0, 10),
      student = ids.student;
    const rooms = (await booking()).rooms;
    const seats = {
      action: "reserve",
      roomId: venue,
      seats: 2,
      start: Date.parse(iso(24 + now * 5)),
      end: Date.parse(iso(25 + now * 5)),
    };
    const reserved = [randomUUID(), randomUUID()];
    await booking({ ...seats, id: reserved[0] });
    await booking({
      ...seats,
      roomId: rooms.find((v) => v.id !== venue).id,
      id: reserved[1],
    });
    await booking({ ...seats, id: randomUUID() }, 409);
    assert.equal(
      (await booking()).bookings.filter((b) => reserved.includes(b.id)).length,
      2,
    );
    const group = async (n) =>
      (
        await doIt("teacher", "group", {
          name: mode + n,
          capacity: 5,
          slotTime: iso(10 + n),
          members: [student],
        })
      ).groups.at(-1);
    const first = await group(1),
      two = await group(2);
    const spec = {
      title: mode + " exit ticket",
      count: 2,
      kind: "quiz",
      durationMinutes: 10,
      difficulty: "all",
      section: "math",
      operation: randomUUID(),
      materialsDeclaration: "original",
      dueAt: iso(36),
      withholdSolutions: true,
      delivery: {
        whole: false,
        groups: [first.id, two.id],
        individuals: [student],
        preview: [student],
        attempts: 1,
        accommodations: [student],
        minutes: 5,
        ticket: true,
        parallel: true,
      },
    };
    const all = {
      ...spec,
      preview: true,
      delivery: {
        ...spec.delivery,
        whole: true,
        preview: [student, ids.other].sort(),
      },
    };
    assert.equal(
      (await call("teacher", url + "/assignments", all)).forms.length,
      2,
    );
    const preview = await call(
      "teacher",
      url + "/assignments",
      { ...spec, preview: true },
      200,
    );
    assert.equal(preview.forms.length, 2);
    assert.equal(preview.forms[0].length, 2);
    assert.ok(!JSON.stringify(preview).includes("explanation"));
    assert.ok(
      !(await get("student")).tasks.some((x) => x.title === spec.title),
    );
    if (before) assert.equal(preview.load, 0);
    const { id: assignmentId } = await call(
      "teacher",
      url + "/assignments",
      { ...spec, preview: false, confirmation: preview.confirmation },
      201,
    );
    assert.equal(
      (await get("student")).tasks.filter((x) => x.id === assignmentId).length,
      1,
    );
    assert.ok(!(await get("other")).tasks.some((x) => x.id === assignmentId));
    const warning = await call("teacher", url + "/assignments", {
      ...all,
      operation: randomUUID(),
      title: mode + " additional work",
    });
    assert.equal(warning.load, 1);
    assert.ok(!JSON.stringify(warning).includes(spec.title));
    await call(
      "teacher",
      url + "/instructor",
      {
        action: "extend",
        assignmentId,
        learnerId: ids.other,
        expectedDue: spec.dueAt,
        deadline: iso(48),
      },
      400,
    );
    const deadline = iso(48);
    await call("teacher", url + "/instructor", {
      action: "extend",
      assignmentId,
      learnerId: student,
      expectedDue: spec.dueAt,
      deadline,
    });
    const family = async () =>
      (await call("guardian", "/api/consent-links?kind=parent")).links.find(
        (x) => x.id === student,
      );
    assert.equal(
      (await family()).assignments.find((x) => x.assignmentId === assignmentId)
        .dueAt,
      deadline,
    );
    assert.equal(
      (await family()).assignments.find((x) => x.assignmentId === assignmentId)
        .extended,
      true,
    );
    if (process.env.SAT_BROWSER_TESTS === "1") {
      const { exercise } = await import("./phase4-browser.mjs");
      const { overview } = await import("./phase4-overview.mjs");
      await exercise(
        {
          base,
          cookieJars,
          mode,
          get,
          ids,
          call,
          iso,
          assignmentId,
          room,
          values,
          storagePrefix,
          family,
        },
        overview,
      );
    }
    const a = await call("student", url + "/attempt", {
      action: "start",
      assignmentId,
    });
    assert.equal(a.assignment.durationMinutes, 15);
    const choices = a.questions.map((q) => ({ id: q.id, answer: 0 }));
    await call("student", url + "/attempt", {
      action: "save",
      assignmentId,
      questionId: choices[0].id,
      answer: 0,
    });
    const submit = () =>
      call("student", url + "/attempt", {
        action: "submit",
        assignmentId,
        answers: choices,
      });
    const result = (await submit()).submission,
      submission = result.id;
    assert.deepEqual(result.review, []);
    const withheld = (await family()).assignments.find(
      (x) => x.assignmentId === assignmentId,
    );
    assert.equal(withheld.status, "submitted");
    for (const key of ["correct", "total", "accuracy"])
      assert.equal(withheld[key], null);
    assert.equal(withheld.summary, undefined);
    assert.equal((await submit()).submission.id, submission);
    await doIt("student", "retry", { assignment: assignmentId }, 400);
    const completed = (await get("teacher")).tasks.find(
      (t) => t.id === assignmentId,
    );
    assert.equal(completed.overdue, 0);
    assert.equal(completed.missing, 0);
    assert.equal(completed.submitted, 1);
    const target = (
      await doIt("center", "group", {
        name: "Evening " + mode,
        capacity: 3,
        slotTime: iso(19),
        members: [],
      })
    ).groups.at(-1);
    const change = (
      await doIt("student", "switch", { group: target.id, time: target.slot })
    ).requests.at(-1);
    await doIt("teacher", "resolve", {
      request: change.id,
      confirm: true,
      reason: "Times confirmed",
    });
    assert.equal((await submit()).submission.id, submission);
    await doIt("center", "placement", {
      student,
      group: two.id,
      evidence: "Reviewed practice history",
      missing: "Diagnostic",
    });
    assert.ok(
      (await get("student")).groups.find((g) => g.id === target.id).members
        .length,
    );
    await doIt("teacher", "reviewPlacement", {
      student,
      reason: "Academic review",
      decision: "approve",
    });
    assert.ok(
      (await get("student")).groups.find((g) => g.id === two.id).members.length,
    );
    assert.equal((await submit()).submission.id, submission);
    const review = (await get("teacher")).reviews.find(
      (x) => x.id === submission,
    );
    assert.ok(review);
    assert.equal(
      (await get("teacher")).tasks.find((t) => t.id === assignmentId).submitted,
      1,
    );
    const template = (
      await doIt("teacher", "template", {
        language: "English",
        text: "Test student, revisit the slope.",
      })
    ).templates.at(-1);
    assert.ok(!template.body.includes("Test student"));
    await doIt("teacher", "template", {
      language: "Arabic",
      text: "راجع الميل قبل الحل",
    });
    await doIt("teacher", "draft", { submission, template: template.id });
    await doIt("teacher", "release", { submission, confirm: true }, 400);
    assert.ok(!(await submit()).submission.teacherFeedback);
    await call("teacher", url + "/instructor", {
      action: "release",
      assignmentId,
      expectedRelease: null,
    });
    await doIt("teacher", "release", {
      submission,
      confirm: true,
      summary: "Practice linear graphs.",
    });
    assert.ok((await submit()).submission.teacherFeedback);
    const published = await family();
    assert.equal(
      published.assignments.find((x) => x.assignmentId === assignmentId)
        .summary,
      "Practice linear graphs.",
    );
    assert.doesNotMatch(
      JSON.stringify(published),
      /teacherRubric|explanation|numericAnswer/,
    );
    await doIt("teacher", "score", {
      submission,
      correct: 0,
      reason: "Double checked manually",
    });
    await doIt("teacher", "status", {
      student,
      assignment: assignmentId,
      state: "ungraded",
      reason: "Manual review",
    });
    assert.equal(
      (await family()).assignments.find((x) => x.assignmentId === assignmentId)
        .correct,
      null,
    );
    await doIt("teacher", "status", {
      student,
      assignment: assignmentId,
      state: "excused",
      reason: "Excused by instructor",
    });
    assert.equal(
      (await family()).assignments.find((x) => x.assignmentId === assignmentId)
        .status,
      "excused",
    );
    await doIt("teacher", "status", {
      student,
      assignment: assignmentId,
      state: "normal",
      reason: "Restored assessment",
    });
    await call("teacher", url + "/attendance", {
      studentId: student,
      date,
      status: "present",
    });
    await call(
      "teacher",
      url + "/attendance",
      { studentId: student, date, status: "absent" },
      400,
    );
    const mark = {
      studentId: student,
      date,
      status: "absent",
      reason: "Checked sign in sheet",
    };
    const centerRoom = "/api/center/classrooms/" + room;
    const correct = async () =>
      call("center", centerRoom, {
        ...mark,
        action: "attendance",
        expectedRevision: (await call("center", centerRoom)).classroom.revision,
      });
    await correct();
    await correct();
    assert.equal(
      (await family()).updates.filter((x) => x.body === date + " · absent")
        .length,
      1,
    );
    const start = iso(2 + now * 3);
    if (!before) await doIt("teacher", "pin", { file: file.id });
    assert.equal((await get("student")).pins[0].id, file.id);
    await doIt("teacher", "notice", {
      title: mode + " class bulletin",
      text: "Read lesson notes.",
    });
    assert.ok(
      (await get("student")).posts.some(
        (p) => p.title === mode + " class bulletin",
      ),
    );
    const schedule = await doIt("teacher", "session", {
      file: file.id,
      question: "Ready to practice?",
      title: mode + " coaching",
      start,
      minutes: 45,
      repeat: 2,
      link: "https://example.test/meeting",
      confirm: true,
    });
    const ev = schedule.events.find((e) => e.start === start);
    await doIt("student", "vote", { event: ev.id, vote: "Yes" });
    await doIt("student", "vote", { event: ev.id, vote: "No" }, 400);
    assert.equal(
      (await get("teacher")).events.find((e) => e.id === ev.id).totals[0].count,
      1,
    );
    const next = schedule.events.find(
      (e) => e.title === ev.title && e.id !== ev.id,
    );
    await doIt(
      "center",
      "reschedule",
      { event: next.id, start, minutes: 45, confirm: true },
      409,
    );
    await doIt("center", "reschedule", {
      event: next.id,
      start: iso(120 + now * 6),
      minutes: 45,
      confirm: true,
    });
    await doIt("center", "cancel", {
      event: schedule.events.find((e) => e.title === ev.title && e.id !== ev.id)
        .id,
      confirm: true,
    });
    assert.equal(
      (await get("student")).events.filter((e) => e.title === ev.title).length,
      1,
    );
    assert.equal(
      (await get("student")).posts.filter(
        (p) =>
          p.title === "Session cancelled" &&
          p.body.includes(mode + " coaching"),
      ).length,
      1,
    );
    await doIt("center", "makeup", {
      student,
      date,
      event: ev.id,
      capacity: 3,
    });
    await doIt("student", "makeupAccept", { event: ev.id, date });
    await doIt("student", "makeupAccept", { event: ev.id, date }, 409);
    const slot = (
      await operate("peer", "available", {
        start: iso(1 + now * 3),
        end: iso(3 + now * 3),
        subject: "Math",
        branch: east,
        register: true,
      })
    ).slots.at(-1);
    const covers = await operate("center", "cover", {
      room,
      event: ev.id,
      slot: slot.id,
    });
    const c = covers.cover.at(-1);
    assert.equal((await call("peer", program)).view.cover.at(-1).lesson, null);
    await operate(
      "peer",
      "mark",
      { cover: c.id, studentId: student, status: "late" },
      403,
    );
    // Advance only the isolated lesson and its grant to exercise both sides of expiry.
    const ck = storagePrefix + "center-rooms:v1:" + ids.center,
      rk = storagePrefix + "academy-room:" + room;
    const shift = (from, until) =>
      shiftCover(c.id, slot.id, ev.id, from, until);
    function shiftCover(coverId, slotId, eventId, from, until) {
      const site = JSON.parse(values.get(ck)),
        record = JSON.parse(values.get(rk));
      const grant = site.program.cover.find((x) => x.id === coverId),
        lesson = record.events.find((x) => x.id === eventId);
      Object.assign(grant, { from, until });
      Object.assign(
        site.program.slots.find((x) => x.id === slotId),
        { start: from, end: until },
      );
      Object.assign(lesson, {
        startsAt: new Date(from).toISOString(),
        endsAt: new Date(until).toISOString(),
      });
      values.set(ck, JSON.stringify(site));
      values.set(rk, JSON.stringify(record));
    }
    shift(Date.now() - 60000, Date.now() + 60000);
    const handoff = (await call("peer", program)).view.cover.at(-1).lesson;
    assert.equal(handoff.file.id, file.id);
    assert.ok(handoff.students.every((m) => !m.attendance));
    assert.equal(
      handoff.students.find((m) => m.id === (now ? ids.other : student)).mark,
      "clear",
    );
    const covered =
      url +
      "/files/" +
      file.id +
      "?center=" +
      ids.center +
      "&cover=" +
      c.id +
      (file.revision ? "&revision=" + file.revision : "");
    await fileRequest(covered, { user: "peer", status: 200 });
    const markDraft = {
      cover: c.id,
      studentId: now ? ids.other : student,
      status: "late",
      expected: "clear",
    };
    await operate("peer", "mark", markDraft);
    shift(Date.now() - 120000, Date.now() - 1);
    await operate(
      "peer",
      "mark",
      {
        ...markDraft,
        expected: "late",
        status: "present",
        reason: "Late correction",
      },
      403,
    );
    await fileRequest(covered, { user: "peer", status: 403 });
    await operate("center", "revoke", { cover: c.id });
    shift(c.from, c.until);
    const exam = (
      await operate("center", "propose", {
        classes: [room, second],
        name: mode + " common test",
        section: "math",
        start: iso(80 + now * 48),
        duration: 40,
        count: 3,
        release: iso(90 + now * 48),
      })
    ).exams.at(-1);
    const examAction = { room, exam: exam.id };
    await operate("teacher", "approve", examAction);
    await operate("teacher", "approve", examAction, 400);
    await operate("teacher", "participate", examAction, 400);
    await operate("peer", "approve", { ...examAction, room: second });
    await operate("teacher", "participate", {
      ...examAction,
      extra: [student],
      minutes: 10,
    });
    await operate("peer", "participate", { ...examAction, room: second });
    const planned = await operate("center", "seat", {
      ...examAction,
      venue,
      accessible: [student],
    });
    assert.equal(
      planned.exams.at(-1).participants.find((x) => x.id === room).seats.length,
      2,
    );
    await operate(
      "center",
      "seat",
      { ...examAction, venue, accessible: [] },
      409,
    );
    const due = async (u) =>
      Date.parse((await get(u)).tasks.find((x) => x.id === exam.id).due);
    assert.equal((await due("student")) - (await due("other")), 600000);
    await call(
      "teacher",
      url + "/instructor",
      {
        action: "release",
        assignmentId: exam.id,
        expectedRelease: new Date(exam.release).toISOString(),
      },
      403,
    );
    await call(
      "student",
      url + "/attempt",
      { action: "start", assignmentId: exam.id },
      403,
    );
    assert.ok(
      !(await call("peer", program)).view.exams
        .at(-1)
        .participants.some((p) => p.id === room),
    );
    await call("student", program, undefined, 403);
    before = assignmentId;
    console.log(
      "PASS Phase 4",
      mode,
      "targeting, preview, extension, holds, review, guardians, attendance, scheduling, makeup, coverage, approvals and seating",
    );
    if (process.env.SAT_BROWSER_TESTS === "1")
      await browserChecks({ base, cookieJars, mode });
    const context = {
      mode,
      now,
      base,
      ids,
      room,
      second,
      url,
      desk,
      program,
      call,
      get,
      doIt,
      operate,
      iso,
      booking,
      east,
      west,
      venue,
      assignmentId,
      date,
      file,
      student,
      exam,
      first,
      next,
      cookieJars,
      create,
      shiftCover,
    };
    const { makeupRace } = await import("./phase4-makeup.mjs");
    context.bookConflict = await makeupRace(context);
    if (process.env.SAT_BROWSER_TESTS === "1") {
      const { exercise } = await import("./phase4-browser.mjs");
      const { resilience } = await import("./phase4-resilience.mjs");
      const { teaching } = await import("./phase4-teaching.mjs");
      const { family: familyChecks } = await import("./phase4-family.mjs");
      const { scheduling } = await import("./phase4-scheduling.mjs");
      for (const scenario of [resilience, teaching, familyChecks, scheduling])
        await exercise(context, scenario);
    }
    const solo = await call(
      "teacher",
      "/api/classrooms",
      {
        action: "create",
        name: mode + " race fixture",
        individual: true,
        operation: randomUUID(),
      },
      201,
    );
    for (const u of ["student", "other"])
      await call(u, "/api/classrooms", { action: "join", code: solo.code });
    const race = "/api/classrooms/" + solo.id;
    const outcomes = await Promise.all(
      [student, ids.other].map((studentId) =>
        call(
          "teacher",
          race + "/members",
          { action: "approve", studentId },
          [200, 400],
        ),
      ),
    );
    assert.equal(outcomes.filter((x) => x.ok).length, 1);
    const snapshot = (await call("teacher", race)).room;
    assert.equal(snapshot.members.length, 1);
    assert.equal(snapshot.pendingMembers.length, 1);
    assert.notEqual(snapshot.members[0].id, snapshot.pendingMembers[0].id);
    console.log("PASS", mode, "last seat race and waiting list retention");
  }
  if (process.env.SAT_BROWSER_TESTS === "1") {
    const { verifyRoleStarts } = await import("./phase5-roles.mjs");
    await verifyRoleStarts({ base, create, ids, cookieJars, call, email });
  }
}
async function browserChecks({ base, cookieJars, mode }) {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.SAT_TEST_CHROMIUM || undefined,
  });
  try {
    const routes = [
      ["teacher", "instructor", "instructor-lessons"],
      ["student", "student", "student-assignments"],
      ["center", "center", "center-calendar"],
      ["guardian", "parent", "parent-assignments"],
    ];
    for (const [user, role, view] of routes) {
      const context = await browser.newContext({
        baseURL: base,
        locale: "en-US",
        timezoneId: "Africa/Cairo",
        viewport: { width: 1366, height: 880 },
        reducedMotion: "reduce",
      });
      await context.addCookies([
        {
          name: "sat_session_next",
          value: cookieJars.get(user).split("=")[1],
          url: base,
        },
      ]);
      const page = await context.newPage(),
        errors = [];
      page.setDefaultTimeout(14000);
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("dialog", (d) => d.accept());
      try {
        await page.goto("/?view=" + view, { waitUntil: "domcontentloaded" });
        const root = page.locator(
          ".role-layout.role-" +
            role +
            '[data-workspace-variant="' +
            mode +
            '"][data-page="' +
            view +
            '"]',
        );
        await root.waitFor();
        const desk = page.locator(".lesson-desk").first();
        if (role === "parent") {
          await page
            .getByText(mode + " exit ticket", { exact: false })
            .first()
            .waitFor();
          assert.doesNotMatch(
            await page.locator("main").innerText(),
            /Answer key|Correct choice/,
          );
        } else {
          const toggle = desk.locator("summary").first();
          await toggle.focus();
          await toggle.press("Enter");
          await desk
            .getByRole("combobox", { name: "Classroom", exact: true })
            .selectOption({ label: "Phase Four Algebra" });
          await desk
            .getByRole("heading", { name: /Phase Four Algebra/ })
            .waitFor();
          if (user === "teacher") {
            assert.equal(
              await desk.getByText(/Suggested next step/).count(),
              mode === "ai" ? 1 : 0,
            );
            await desk
              .locator("summary")
              .filter({ hasText: "Review, feedback" })
              .click();
            await desk
              .getByText(new RegExp("Exit ticket .*" + mode + " exit ticket"))
              .waitFor();
            const preview = desk
              .locator("details")
              .filter({
                has: page
                  .locator("summary")
                  .filter({ hasText: "Preview as a learner" }),
              })
              .last();
            await preview.locator("summary").first().click();
            await preview
              .getByText(mode + " exit ticket", { exact: false })
              .first()
              .waitFor();
            await desk
              .getByRole("button", { name: "Present Geometry Lab" })
              .click();
            await desk.locator(".lesson-stage summary").first().click();
            for (const shape of [
              "Right triangle",
              "Square",
              "Rectangle",
              "Circle",
              "Cube",
              "Cylinder",
              "Cone",
              "Sphere",
            ]) {
              const button = desk
                .locator(".lesson-stage")
                .getByRole("button", { name: shape, exact: true });
              await button.click();
              assert.equal(await button.getAttribute("aria-pressed"), "true");
            }
            await desk
              .getByRole("button", { name: "End presentation" })
              .click();
            await desk
              .getByLabel("Priority for this class")
              .fill("Check " + mode + " responses");
            await desk.getByRole("button", { name: "Set priority" }).click();
            await desk
              .getByText("Check " + mode + " responses", { exact: true })
              .waitFor();
          } else if (user === "center") {
            await desk
              .getByRole("combobox", { name: "Duty" })
              .selectOption("schedule");
            await desk
              .getByRole("combobox", { name: "Branch" })
              .selectOption({ label: "East campus" });
            const summary = page
              .locator("summary")
              .filter({ hasText: "Rooms and reservations" });
            await summary.click();
            const rooms = summary.locator("..");
            await rooms.getByLabel("Seats needed").fill("90");
            await rooms.getByText(/larger than every room/).waitFor();
            await rooms.getByLabel("Seats needed").fill("2");
            await rooms
              .getByLabel("Required equipment, separated by commas")
              .fill("Screen");
            await rooms.getByLabel("Step-free only").check();
            await rooms.getByText(/2 matching rooms/).waitFor();
            await summary.click();
            const [calendar] = await Promise.all([
              page.waitForEvent("download"),
              page
                .getByRole("button", { name: "Export calendar", exact: true })
                .click(),
            ]);
            assert.match(calendar.suggestedFilename(), /\.ics$/);
            const exams = page.locator(".lesson-desk").last();
            await exams.locator("summary").first().click();
            await exams
              .locator("summary")
              .filter({ hasText: "Common assessments and seating" })
              .click();
            await exams
              .getByText(/Seat 1/)
              .first()
              .waitFor();
          } else {
            await desk
              .getByText(mode + " exit ticket", { exact: true })
              .first()
              .waitFor();
            await desk
              .locator("summary")
              .filter({ hasText: "Groups, enrollment" })
              .click();
            await desk
              .getByText(/Your group/)
              .first()
              .waitFor();
          }
        }
        for (const [width, theme] of [
          [1366, "light"],
          [768, "light"],
          [390, "light"],
          [375, "dark"],
          [320, "dark"],
        ]) {
          if ((await root.getAttribute("data-workspace-theme")) !== theme)
            await page
              .getByRole("button", {
                name: "Switch to " + theme + " mode",
                exact: true,
              })
              .click();
          await page
            .locator('.role-layout[data-workspace-theme="' + theme + '"]')
            .waitFor();
          await page.setViewportSize({ width, height: 860 });
          await page.evaluate(
            () =>
              new Promise((resolve) =>
                requestAnimationFrame(() => requestAnimationFrame(resolve)),
              ),
          );
          const { capture } = await import("./phase4-browser.mjs");
          await capture(page, [mode, role, theme, width].join("-"));
          const actual = await page.evaluate(
            () => document.documentElement.scrollWidth,
          );
          assert.ok(
            actual <= width + 2,
            role + " " + mode + " horizontal overflow: " + actual,
          );
        }
        await page.setViewportSize({ width: 1366, height: 880 });
        await page.evaluate(() => {
          document.body.style.zoom = "200%";
        });
        const { capture } = await import("./phase4-browser.mjs");
        await capture(page, [mode, role, "zoom-200"].join("-"));
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth+2
          ? [...document.querySelectorAll("body *")].filter(n=>n.getBoundingClientRect().right>innerWidth+2)
            .slice(0,12).map(n=>[n.tagName, n.getAttribute("class"), n.getBoundingClientRect().right])
          : []);
        if (overflow.length) console.error(mode, role, "zoom overflow", overflow);
        if (role === "student") {
          const fits = await page.locator(".topbar, .dynamic-topbar").evaluate(header => {
            const title = header.querySelector("h1").getBoundingClientRect();
            const controls = header.querySelector(".top-right, .dynamic-topbar__tools").getBoundingClientRect();
            return title.width > 70 && title.height < 140 &&
              (title.right <= controls.left + 1 || title.bottom <= controls.top + 1);
          });
          assert.ok(fits, mode + " assignment title must remain readable beside the controls at 200%");
        }
        assert.ok(
          await page.evaluate(
            () =>
              matchMedia("(prefers-reduced-motion: reduce)").matches &&
              document.documentElement.scrollWidth <= innerWidth + 2,
          ),
          role + " 200% zoom or reduced motion",
        );
        await page.reload({ waitUntil: "domcontentloaded" });
        await root.waitFor();
        if (role === "parent") {
          await page.goto("/?view=parent-calendar", {
            waitUntil: "domcontentloaded",
          });
          const calendar = page
            .locator("section")
            .filter({
              has: page.getByRole("heading", { name: "Shared class dates" }),
            })
            .last();
          await calendar
            .getByText(mode + " coaching", { exact: false })
            .first()
            .waitFor();
          await calendar
            .getByText(mode + " exit ticket due", { exact: false })
            .first()
            .waitFor();
        }
        assert.deepEqual(errors, []);
        console.log(
          "PASS Chromium",
          mode,
          role,
          "desktop/mobile, light/dark and reload",
        );
      } catch (err) {
        console.error(
          user,
          mode,
          page.url(),
          errors,
          (
            await page
              .locator("main")
              .innerText({ timeout: 2000 })
              .catch(() => "")
          ).slice(0, 700),
        );
        throw err;
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
}
