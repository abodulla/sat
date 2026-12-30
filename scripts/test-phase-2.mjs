import { availableWorkspaceModes } from "../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { approveFixtureCenter } from "./test-center-review.mjs";
import { mkdir } from "node:fs/promises";

const teacher = "p2-teacher",
  student = "p2-student",
  parent = "p2-parent",
  center = "p2-center",
  peer = "p2-peer",
  reviewer = "p2-reviewer",
  admin = "admin";
const accounts = { instructor: teacher, center, admin, student, parent };
const path = "/api/resources",
  courses = "/api/courses",
  library = "/api/personal-library",
  consent = "/api/consent-links";
const email = (user) => user + "@example.test";
const material = {
  kind: "worksheet",
  title: "Triangle worksheet",
  collection: "Geometry",
  text: "Determine the third angle of a triangle with two angles of 60 degrees.",
  alternative: "Subtract the given angles from 180 degrees.",
  owner: "Isolated fixture",
  source: "Fixture worksheet",
  terms: "Fixture classroom distribution",
  expires: "2090-12-31",
};
const approval = {
  action: "approve",
  confirmed: true,
  note: "Reviewed isolated fixture",
};
const renew = {
  action: "renew",
  owner: material.owner,
  terms: material.terms,
  expires: "2091-01-01",
};

export async function testPhase2({
  request,
  fileRequest,
  registerAccount,
  base,
  cookieJars,
  values,
  storagePrefix,
}) {
  assert.equal(new URL(base).hostname, "127.0.0.1");
  const ids = {
    admin: (await request("/api/auth/me", { user: admin })).user.id,
  };
  const call = (
    user,
    url,
    body,
    status = 200,
    method = body ? "POST" : "GET",
  ) =>
    request(url, { user, method, body, expectedAccountId: ids[user], status });
  const register = async (user, role) => {
    const start = ["instructor", "admin"].includes(role) ? "student" : role;
    const account = await registerAccount(user, {
      name: "Workshop " + user.slice(3),
      email: email(user),
      password: "isolated-education-password",
      role: start,
      preferredExam: "sat",
    });
    ids[user] = account.user.id;
    if (role !== start)
      await call(admin, "/api/admin/users", {
        email: email(user),
        role,
        reason: "Isolated academic reviews",
      });
    if (role === "center") await approveFixtureCenter(request, user, ids[user]);
    assert.equal((await request("/api/auth/me", { user })).user.role, role);
  };
  for (const [role, user] of Object.entries({ ...accounts, admin: reviewer }))
    await register(user, role);
  await register(peer, "instructor");
  await register("p2-other", "center");
  await register("p2-sibling", "student");
  const sibling = "p2-sibling";
  const { data: original } = await call(sibling, "/api/workspace");
  const card = {
    id: randomUUID(),
    term: "parallel",
    definition: "Equidistant lines in a plane",
    example: "Opposite sides of a rectangle are parallel.",
    deck: "Geometry terms",
    source: "custom",
    createdAt: "2026-01-01",
    dueOn: "2026-01-05",
    level: 2,
    reviews: 2,
    successfulReviews: 2,
    lastReviewedAt: "2026-01-02",
  };
  await call(
    sibling,
    "/api/workspace",
    { data: { ...original, vocabulary: [card] } },
    200,
    "PUT",
  );
  const backupPath = "/api/workspace/backups";
  const { date } = (await call(sibling, backupPath)).backups[0];
  const { backup } = await call(sibling, backupPath + "?date=" + date);
  assert.deepEqual(backup.data.vocabulary, [card]);
  const { revision } = await call(
    sibling,
    "/api/workspace",
    { data: { ...original, vocabulary: [] } },
    200,
    "PUT",
  );
  await call(sibling, backupPath, {
    date,
    expectedRevision: revision,
    expectedBackupRevision: backup.revision,
  });
  assert.deepEqual((await call(sibling, "/api/workspace")).data.vocabulary, [
    card,
  ]);
  console.log(
    "PASS S05: restoring a private deck preserves examples, due dates and ratings.",
  );
  const makeRoom = async (user, name) => {
    await call(center, consent, {
      kind: "center",
      action: "request",
      email: email(user),
    });
    await call(user, consent, {
      kind: "center",
      action: "approve",
      requesterId: ids[center],
    });
    const { proposal } = await call(
      center,
      "/api/center/classrooms",
      {
        action: "propose",
        idempotencyKey: randomUUID(),
        instructorId: ids[user],
        name,
        description: "Classroom for course exercises",
      },
      201,
    );
    await call(user, "/api/center/instructor-proposals", {
      action: "approve",
      proposalId: proposal.id,
    });
    return proposal.id;
  };
  const roomId = await makeRoom(teacher, "Phase Two Algebra"),
    otherRoom = await makeRoom(peer, "Phase Two Geometry");
  const roomPath = "/api/center/classrooms/" + roomId;
  const { code } = (await call(center, roomPath)).classroom;
  await call(student, "/api/classrooms", {
    action: "join",
    code,
    centerConsent: { centerId: ids[center], version: 1 },
  });
  await call(center, roomPath, {
    action: "enrollment",
    decision: "approve",
    studentId: ids[student],
    expectedRevision: (await call(center, roomPath)).classroom.revision,
  });
  const guardian = async (user) => {
    await call(parent, consent, {
      kind: "parent",
      action: "request",
      email: email(user),
    });
    await call(user, consent, {
      kind: "parent",
      action: "approve",
      permissions: {
        scores: true,
        activity: true,
        calendar: true,
        attendance: false,
        assignments: false,
      },
      requesterId: ids[parent],
    });
  };
  await guardian(student);
  await guardian("p2-sibling");
  await call("p2-sibling", consent, {
    kind: "parent",
    action: "revoke",
    requesterId: ids[parent],
  });
  const desk = (user, body, status) => call(user, path, body, status);
  const get = (all, id) => all.records.find((r) => r.id === id);
  const read = (all, id) => all.reading.find((r) => r.id === id);
  const change = async (user, row, input, status = 200) =>
    get(
      await desk(
        user,
        { id: row.id, revision: row.revision, ...input },
        status,
      ),
      row.id,
    );
  const submit = async (user, extra = {}) => {
    const id = randomUUID();
    return get(
      await desk(user, { ...material, ...extra, action: "submit", id }),
      id,
    );
  };
  const download = async (id, status) => {
    const response = await fetch(base + path + "?download=" + id, {
      headers: {
        "x-sat-request": "1",
        "x-sat-account": ids[student],
        cookie: cookieJars.get(student),
        origin: base,
      },
    });
    assert.equal(response.status, status);
    assert.match(response.headers.get("cache-control"), /no-store/);
    if (status === 200)
      assert.ok((await response.text()).includes(material.text));
  };
  await request(path, {
    user: student,
    expectedAccountId: ids[parent],
    status: 409,
  });
  await request(path, {
    user: teacher,
    expectedAccountId: ids[teacher],
    method: "POST",
    body: {},
    status: 403,
    requestOrigin: "https://other.example",
  });
  for (const url of [
    path,
    library,
    courses,
    "/api/admin/glossary",
    "/api/student/focus",
    "/api/question-bank",
  ]) {
    await call(parent, url, undefined, 403);
  }
  for (const kind of ["lesson", "quality"])
    await call(
      parent,
      "/api/assistant",
      { kind, confirmed: true, requestId: randomUUID() },
      403,
    );
  for (const who of [student, parent])
    await desk(who, { ...material, action: "submit", id: randomUUID() }, 403);
  const secret = "unshared-instructor-cue";
  for (const [author, recipient, kind] of [
    [teacher, student, "formula"],
    [teacher, student, "board"],
    [student, teacher, "grammar"],
    [student, teacher, "board"],
  ]) {
    const id = randomUUID();
    const entry = {
      kind,
      title: "Private " + kind,
      category: "SAT",
      source: "",
      skill: "",
      text: "First version",
      notes: secret,
      example: "Sample",
      board: { diagram: "Grid", marks: [] },
    };
    const save = { action: "save", entry, version: 0, id };
    await call(author, library, save);
    await call(author, library, save);
    const share = {
      action: "share",
      roomId,
      sourceId: id,
      id: randomUUID(),
      sourceVersion: 1,
    };
    if (author === student && kind === "board") {
      await desk(student, share, 403);
      continue;
    }
    await desk(author, share);
    await desk(author, share, 409);
    await call(author, library, {
      ...save,
      version: 1,
      entry: { ...entry, text: "New private version" },
    });
    const visible = read(await desk(recipient), share.id);
    assert.equal(visible.material.snapshot.text, entry.text);
    assert.ok(!JSON.stringify(visible).includes(secret));
    assert.equal(read(await desk(peer), share.id), undefined);
    await desk(author, { action: "unshare", roomId, id: share.id });
    assert.equal(read(await desk(recipient), share.id), undefined);
  }
  const family = await call(parent, consent + "?kind=parent");
  assert.equal(family.links.filter((l) => l.progress).length, 1);
  assert.equal(
    family.links.find((l) => l.progress).permissions.assignments,
    false,
  );
  assert.doesNotMatch(
    JSON.stringify(family),
    /unshared-instructor-cue|New private version|First version/,
  );
  console.log(
    "PASS Phase 2: classroom-only snapshots, private board and notes, parent and sibling isolation, role and assistant denials",
  );
  let row = await submit(teacher, { institution: ids[center] });
  assert.equal(get(await desk("p2-other"), row.id), undefined);
  await desk(
    "p2-other",
    { ...approval, id: row.id, revision: row.revision },
    403,
  );
  await desk(teacher, { ...approval, id: row.id, revision: row.revision }, 403);
  await desk(
    center,
    { action: "publish", id: row.id, revision: row.revision },
    409,
  );
  row = await change(center, row, {
    action: "return",
    note: "Add context for the rule",
  });
  const first = row;
  row = await submit(teacher, {
    institution: ids[center],
    previous: row.id,
    revision: row.revision,
    title: "Revised triangle exercise",
  });
  assert.equal(row.version, 2);
  assert.equal(get(await desk(center), first.id).status, "returned");
  const reviewRequest = { ...approval, id: row.id, revision: row.revision };
  const outcomes = await Promise.all([
    desk(center, reviewRequest, [200, 409]),
    desk(center, reviewRequest, [200, 409]),
  ]);
  assert.equal(outcomes.filter((s) => s.records).length, 1);
  row = await change(center, get(await desk(center), row.id), {
    action: "publish",
  });
  assert.equal(read(await desk(student), row.id), undefined);
  row = await change(center, row, { action: "grant", roomId });
  await download(row.id, 200);
  assert.equal(read(await desk(peer), row.id), undefined);
  row = await change(center, row, { action: "revoke", roomId });
  await download(row.id, 403);
  const renewedId = randomUUID();
  const renewed = get(
    await desk(teacher, {
      ...renew,
      id: renewedId,
      previous: row.id,
      revision: row.revision,
    }),
    renewedId,
  );
  assert.equal(renewed.version, 3);
  assert.equal(renewed.status, "submitted");
  assert.equal(
    get(await desk(center), row.id).license.expires,
    material.expires,
  );
  const course = await call(teacher, courses, {
    action: "save",
    revision: 0,
    template: {
      title: "Shared algebra sequence",
      description: "SAT skills",
      grades: [99],
      activities: [
        {
          id: "a",
          kind: "lesson",
          skill: "linear-one",
          count: 0,
          prerequisites: [],
          student: "discard",
          open: "2000-01-01",
        },
      ],
    },
    collection: "Algebra",
  });
  const source = course.portfolio[0];
  let template = await submit(teacher, {
    kind: "course",
    sourceId: source.id,
    sourceVersion: source.version,
    institution: ids[center],
    title: "Center algebra",
  });
  const duplicate = {
    action: "import",
    templateId: template.id,
    roomId: otherRoom,
    revision: 0,
  };
  await call(peer, courses, duplicate, 403);
  template = await change(center, template, approval);
  template = await change(center, template, { action: "publish" });
  template = await change(center, template, {
    action: "grant",
    roomId: otherRoom,
  });
  const imported = await call(peer, courses, duplicate);
  assert.equal(imported.portfolio[0].title, source.title);
  assert.doesNotMatch(
    JSON.stringify(imported.portfolio),
    /grades|discard|2000-01-01/,
  );
  await change(center, template, { action: "revoke", roomId: otherRoom });
  await call(peer, courses, { ...duplicate, revision: imported.revision }, 403);
  console.log(
    "PASS Phase 2: cross-center isolation, review race, versioned rights, revocation and clean instructor template reuse",
  );
  let exercise = await submit(teacher, { title: "Platform triangle rule" });
  await desk(
    admin,
    {
      action: "approve",
      confirmed: false,
      id: exercise.id,
      revision: 1,
      note: "Incomplete assessment",
    },
    400,
  );
  exercise = await change(admin, exercise, approval);
  const rejected = await change(
    admin,
    await submit(teacher, { title: "Do not distribute" }),
    { action: "reject", note: "Insufficient attribution" },
  );
  await desk(
    admin,
    {
      action: "publish",
      selection: [exercise, rejected].map(({ id, revision }) => ({
        id,
        revision,
      })),
    },
    409,
  );
  assert.equal(read(await desk(student), exercise.id), undefined);
  const own = await submit(admin);
  await desk(admin, { ...approval, id: own.id, revision: 1 }, 403);
  await change(reviewer, own, approval);
  const schedule = {
    action: "schedule",
    exam: "2080-04-12",
    release: Date.now() + 60000,
  };
  exercise = await change(admin, exercise, schedule);
  exercise = await change(admin, exercise, {
    ...schedule,
    release: Date.now() + 120000,
  });
  exercise = await change(admin, exercise, {
    action: "cancel",
    note: "Adjust release",
  });
  exercise = await change(admin, exercise, {
    ...schedule,
    release: Date.now() + 1800,
  });
  await delay(1850);
  const released = await Promise.all([desk(student), desk(peer)]);
  assert.ok(released.every((s) => read(s, exercise.id)));
  await download(exercise.id, 200);
  exercise = get(await desk(admin), exercise.id);
  assert.equal(
    exercise.history.filter((h) => h.action === "published").length,
    1,
  );
  exercise = await change(admin, exercise, {
    action: "withdraw",
    note: "End access",
  });
  await desk(
    admin,
    { id: exercise.id, revision: exercise.revision, ...schedule },
    409,
  );
  await download(exercise.id, 403);
  await change(admin, exercise, {
    action: "retire",
    note: "Replaced by revised material",
  });
  const expiry = await change(
    admin,
    await change(
      admin,
      await submit(teacher, { title: "Rights check" }),
      approval,
    ),
    { action: "publish" },
  );
  // Advance a license in this disposable Redis fixture without a production time override.
  const key = storagePrefix + "resource-catalog:v1";
  const stored = JSON.parse(values.get(key));
  stored.find((r) => r.id === expiry.id).license.expires = "2000-01-01";
  values.set(key, JSON.stringify(stored));
  await download(expiry.id, 403);
  assert.equal(read(await desk(student), rejected.id), undefined);
  console.log(
    "PASS Phase 2: independent review, atomic release, scheduling, revalidation, expiry and withdrawal",
  );
  const studentView = await call(student, "/api/workspace");
  await call(
    parent,
    "/api/workspace",
    {
      data: {
        ...studentView.data,
        geometry: {
          shape: "square",
          base: 4,
          height: 4,
          part: "area",
          step: 0,
          explored: [],
        },
      },
    },
    403,
    "PUT",
  );
  await (
    await import("./phase2-assessments.mjs")
  ).assessmentApi(request, roomId, fileRequest);
  if (process.env.SAT_BROWSER_TESTS === "1")
    await matrix({ base, cookieJars, call });
  await (await import("./phase2-governance.mjs")).governanceApi(request);
}

async function matrix({ base, cookieJars, call }) {
  const { chromium } = await import("playwright");
  const { studyTools, glossaryApproval, glossaryRevision } =
    await import("./phase2-tools.mjs");
  const { governance } = await import("./phase2-governance.mjs");
  const { assessments } = await import("./phase2-assessments.mjs");
  const { learning } = await import("./phase2-learning.mjs");
  const { personal } = await import("./phase2-personal.mjs");
  const { courses } = await import("./phase2-courses.mjs");
  const browser = await chromium.launch({ headless: true });
  const failures = [];
  const artifacts = process.env.SAT_TEST_ARTIFACT_DIR;
  if (artifacts) await mkdir(artifacts, { recursive: true });
  const start = {
    admin: "admin-content",
    center: "center-classrooms",
    instructor: "instructor-lessons",
    student: "bookmarks",
    parent: "parent-progress",
  };
  async function open(user, role, mode, theme) {
    const path =
      role === "student"
        ? "/api/account/workspace-experience"
        : "/api/account/role-experience?role=" + role;
    const previous = (await call(user, path)).workspaceExperience;
    if (previous !== mode)
      await call(
        user,
        path,
        { workspaceExperience: mode, expectedWorkspaceExperience: previous },
        200,
        "PUT",
      );
    const display = "/api/account/display?role=" + role;
    const old = (await call(user, display)).theme;
    if (old !== theme)
      await call(
        user,
        display,
        { expected: { theme: old }, patch: { theme } },
        200,
        "PUT",
      );
    const width =
      theme === "dark"
        ? mode === "ai"
          ? 360
          : 390
        : mode === "ai"
          ? 820
          : 1366;
    const context = await browser.newContext({
      baseURL: base,
      viewport: { width, height: 900 },
      hasTouch: width <= 820,
      reducedMotion: "reduce",
    });
    await context.addCookies([
      {
        name: "sat_session_next",
        value: cookieJars.get(user).split("=")[1],
        url: base,
      },
    ]);
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const go = async (pageId) => {
      await page.goto("/?view=" + pageId, { waitUntil: "domcontentloaded" });
      await page
        .locator(
          ".role-layout.role-" +
            role +
            '[data-workspace-variant="' +
            mode +
            '"][data-workspace-theme="' +
            theme +
            '"]',
        )
        .waitFor();
    };
    return { page, go, context, errors };
  }
  try {
    for (const mode of availableWorkspaceModes.toReversed())
      for (const theme of ["light", "dark"]) {
        for (const [role, user] of Object.entries(accounts)) {
          const { page, go, context, errors } = await open(
            user,
            role,
            mode,
            theme,
          );
          const label = [role, mode, theme].join("-");
          const before = failures.length;
          await go(start[role]);
          for (const phase of [
            resources,
            personal,
            courses,
            assessments,
            studyTools,
            learning,
            governance,
          ]) {
            try {
              await phase(page, go, role, mode, theme);
              if (phase === resources && role === "center") {
                const other = await open(peer, "instructor", mode, theme);
                try {
                  await other.go("instructor-lessons");
                  const studio = other.page.getByRole("region", {
                    name: "Course sequences",
                  });
                  const template = studio
                    .getByText("Center sequence " + mode + " " + theme, {
                      exact: true,
                    })
                    .locator("..");
                  await template
                    .getByRole("button", { name: "Copy to portfolio" })
                    .click();
                  await studio
                    .getByText(
                      "Template copied. Set new dates when you assign it.",
                      { exact: true },
                    )
                    .waitFor();
                  await studio
                    .getByRole("article", {
                      name: "Shared algebra sequence",
                      exact: true,
                    })
                    .last()
                    .getByText(/Only for Phase Two Geometry/)
                    .waitFor();
                  assert.deepEqual(other.errors, []);
                } finally {
                  await other.context.close();
                }
              }
              if (phase === studyTools && role === "admin") {
                const other = await open(reviewer, "admin", mode, theme);
                try {
                  await glossaryApproval(other.page, other.go, mode, theme);
                  assert.deepEqual(other.errors, []);
                } finally {
                  await other.context.close();
                }
                await glossaryRevision(page, go, mode, theme);
              }
              assert.ok(
                await page.evaluate(
                  () => document.documentElement.scrollWidth <= innerWidth + 1,
                ),
                "Horizontal overflow",
              );
              assert.deepEqual(errors.splice(0), []);
            } catch (error) {
              const name = label + "-" + phase.name;
              failures.push(name);
              console.error(
                "FAIL",
                name,
                (error.stack ?? error.message).slice(0, 900),
              );
              if (artifacts)
                await page
                  .screenshot({ path: artifacts + "/" + name + ".png" })
                  .catch(() => {});
            }
          }
          if (before === failures.length)
            console.log("PASS Phase 2 Chromium", label);
          await context.close();
        }
      }
    assert.deepEqual(failures, []);
  } finally {
    await browser.close();
  }
}

async function resources(page, go, role, mode, theme) {
  const panel = page.getByRole("region", { name: "Resource library" });
  const button = (scope, name) =>
    scope.getByRole("button", { name, exact: true });
  const find = (scope, name) =>
    scope.locator("summary").filter({ hasText: name }).first();
  const title = "Area by decomposition " + mode + " " + theme;
  const sequence = "Center sequence " + mode + " " + theme;
  const platform = "SAT area guide " + mode + " " + theme;
  const status = () =>
    panel.getByText("Library updated.", { exact: true }).waitFor();
  if (role === "parent") {
    await go("admin-content");
    assert.equal(await panel.count(), 0);
    await go("parent-progress");
    await page
      .getByRole("heading", { name: "Weekly practice for Workshop student" })
      .first()
      .waitFor();
    assert.doesNotMatch(
      await page.locator("main").innerText(),
      /unshared-instructor-cue|New private version|First version/,
    );
    return;
  }
  await panel.waitFor();
  if (role === "instructor") {
    const form = panel
      .locator("form")
      .filter({ has: page.getByLabel("Resource title") })
      .first();
    await find(panel, "Submit a resource").click();
    for (const name of [title, platform, sequence]) {
      if (name === sequence) {
        await form.getByLabel("Material type").selectOption("course");
        await form
          .getByLabel("Version to submit")
          .selectOption({ label: "Shared algebra sequence · v1" });
      }
      await form.getByLabel("Resource title").fill(name);
      await form.getByLabel("Collection").fill("Geometry");
      await form
        .getByLabel("Review destination")
        .selectOption({ index: name === platform ? 0 : 1 });
      await form.getByLabel("Original source").fill("Classroom exercise");
      if (name !== sequence) {
        await form.getByLabel("Material", { exact: true }).fill(material.text);
        await form
          .getByLabel("Accessible explanation")
          .fill(material.alternative);
      }
      await form.getByLabel("Rights holder").fill(material.owner);
      await form
        .getByPlaceholder("MM/DD/YYYY", { exact: true })
        .fill("12/31/2090");
      await form.getByLabel("License and permitted use").fill(material.terms);
      await button(form, "Send for review").click();
      await find(panel, name + " · v1 · submitted").waitFor();
    }
    await find(panel, "Share a saved entry").click();
    await panel.getByLabel("Library entry").selectOption({ index: 1 });
    await panel.getByLabel("Recipient classroom").selectOption({ index: 1 });
    const shared = await panel
      .getByRole("button", { name: "Stop sharing" })
      .count();
    await button(panel, "Share this version").click();
    await panel
      .getByRole("button", { name: "Stop sharing" })
      .nth(shared)
      .waitFor();
  } else if (role === "center" || role === "admin") {
    for (const name of role === "center" ? [title, sequence] : [platform]) {
      const summary = find(panel, name);
      await summary.click();
      const item = summary.locator("..");
      await item
        .getByLabel("Reviewer comments")
        .fill("Fixture review of the source and explanation.");
      await item.getByRole("checkbox").check();
      await button(item, "Record decision").click();
      await find(panel, name + " · v1 · approved").waitFor();
      if (role === "center") {
        await button(item, "Publish version").click();
        const destination =
          name === sequence ? "Phase Two Geometry" : "Phase Two Algebra";
        await item
          .getByLabel("Classroom access")
          .selectOption({ label: destination });
        await button(item, "Grant access").click();
        await button(item, "Revoke access · " + destination).waitFor();
      } else {
        await find(panel, "Publishing calendar").click();
        await button(panel, "Calendar").click();
        await panel.getByRole("checkbox", { name: new RegExp(name) }).check();
        await panel
          .getByPlaceholder("MM/DD/YYYY h:mm AM/PM")
          .fill("01/01/2080 1:00 PM");
        await panel.getByLabel("Exam date", { exact: true }).fill("03/01/2080");
        await button(panel, "Schedule or reschedule").click();
        await find(panel, name + " · v1 · scheduled").waitFor();
        await button(panel, "List").click();
        await panel.getByRole("checkbox", { name: new RegExp(name) }).check();
        await button(panel, "Publish selected now").click();
        await find(panel, name + " · v1 · published").waitFor();
      }
      await status();
    }
  } else {
    await find(panel, title).click();
    await find(panel, title)
      .locator("..")
      .getByText(material.text, { exact: true })
      .waitFor();
    await find(panel, platform).click();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      button(find(panel, platform).locator(".."), "Download material").click(),
    ]);
    assert.equal(await download.failure(), null);
  }
}
