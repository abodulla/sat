import assert from "node:assert/strict";

const adminUrl = "/api/admin/content-governance?view=review";
const alerts = "/api/question-alerts";
const study = "/api/study-materials";
const button = (scope, name) =>
  scope.getByRole("button", { name, exact: true });
const region = (page, name) => page.getByRole("region", { name, exact: true });

export async function governance(page, go, role, mode, theme) {
  const admin = region(page, "Catalog reviews");
  const instructor = region(page, "Question quality alerts");
  if (role !== "admin") {
    assert.equal(await admin.count(), 0);
    assert.equal((await page.request.get(adminUrl)).status(), 403);
  }
  if (role !== "instructor") {
    assert.equal(await instructor.count(), 0);
    assert.equal(
      (
        await page.request.get(alerts, { headers: { "x-sat-request": "1" } })
      ).status(),
      403,
    );
  }
  if (role === "instructor") {
    await go("instructor-question-bank");
    await button(instructor, "Open question quality alerts").press("Enter");
    const question = instructor.getByRole("combobox", {
      name: "Practice question",
    });
    await question.selectOption({
      index: 20 + (mode === "ai" ? 2 : 0) + (theme === "dark" ? 1 : 0),
    });
    await instructor
      .getByRole("combobox", { name: "Issue type" })
      .selectOption("Diagram");
    const note =
      "Inspect the diagram reference in the isolated " +
      mode +
      " " +
      theme +
      " fixture.";
    await instructor.getByLabel("Explain the concern").fill(note);
    await button(instructor, "Send quality alert").click();
    await instructor.getByText("Saved to review history.").waitFor();
    await button(instructor, "Reload reviews").click();
    await instructor.getByText(note, { exact: true }).waitFor();
    assert.ok(await instructor.getByText(/Submitted ·/).count());
  }
  if (role !== "admin") return;
  await go("admin-content");
  await button(admin, "Open catalog reviews").press("Enter");
  await button(admin, "Curriculum coverage").click();
  const table = admin.getByRole("table");
  assert.equal(await table.locator("tbody tr").count(), 90);
  const counts = await table
    .locator("tbody tr")
    .evaluateAll((rows) =>
      rows.map((row) =>
        Array.from(row.querySelectorAll("td"), (td) => Number(td.innerText)),
      ),
    );
  assert.ok(
    counts.every(
      ([available, approved, restricted, total]) =>
        available + approved + restricted === total,
    ),
  );
  assert.equal(
    counts.reduce((n, r) => n + r[3], 0),
    1297,
  );
  await admin
    .getByRole("combobox", { name: "SAT section" })
    .selectOption("math");
  await admin
    .getByRole("combobox", { name: "Question difficulty" })
    .selectOption("easy");
  await table.getByRole("button").first().click();
  await admin
    .getByRole("combobox", { name: "Catalog source" })
    .selectOption("Practice");
  const entry = admin.locator("button[aria-pressed]").first();
  const feedback = admin.getByLabel("Reviewer feedback and evidence");
  await entry.click();
  await feedback.waitFor();
  assert.match(await admin.innerText(), /Key · /);
  for (const kind of ["Vocabulary", "Lesson", "Video"]) {
    await admin
      .getByRole("combobox", { name: "Review category" })
      .selectOption(kind);
    await entry.click();
    await feedback.waitFor();
    if (kind === "Video") await admin.locator("video").waitFor();
  }
  await button(admin, "Exam quality").click();
  await entry.click();
  await feedback.waitFor();
  assert.match(await admin.innerText(), /Module 1 · 27 questions/);
  assert.doesNotMatch(await admin.innerText(), /Key · /);
  await button(admin, "Compare duplicates").click();
  await admin
    .getByRole("combobox", { name: "Decision", exact: true })
    .selectOption("pending");
  await entry.click();
  await feedback.waitFor();
  assert.equal(
    await admin.locator("article").filter({ hasText: "Key · " }).count(),
    2,
  );
  const finding =
    "Fixture comparison for " + mode + " " + theme + " checks both versions.";
  await feedback.fill(finding);
  await button(admin, "Keep distinct").press("Enter");
  await admin.getByText("Saved to review history.").waitFor();
  await admin.getByText(finding, { exact: true }).waitFor();
  assert.ok(
    await admin.evaluate((el) => el.scrollWidth <= el.clientWidth + 2),
    "Review desk must fit its workspace.",
  );
}

// Exercise only disposable records. No real academic approval is issued.
export async function governanceApi(request) {
  const admin = "admin",
    second = "p2-reviewer",
    teacher = "p2-teacher",
    student = "p2-student";
  const ids = new Map();
  for (const user of [
    admin,
    second,
    teacher,
    student,
    "p2-parent",
    "p2-center",
  ]) {
    ids.set(user, (await request("/api/auth/me", { user })).user.id);
  }
  const api = (user, path, body, status = 200) =>
    request(path, {
      user,
      status,
      expectedAccountId: ids.get(user),
      ...(body ? { method: "POST", body } : {}),
    });
  for (const user of ids.keys()) {
    if (user !== teacher) {
      await api(user, alerts, null, 403);
      await api(user, alerts, { action: "report" }, 403);
    }
    if (user !== student) await api(user, study, null, 403);
    if (user !== admin && user !== second) {
      await api(user, adminUrl, null, 403);
      await api(user, adminUrl, { action: "approved" }, 403);
    }
  }
  await request(adminUrl, {
    user: admin,
    expectedAccountId: ids.get(second),
    status: 409,
  });
  await request(adminUrl, {
    user: admin,
    expectedAccountId: ids.get(admin),
    requestOrigin: "https://example.invalid",
    method: "POST",
    body: {},
    status: 403,
  });
  let catalog = await api(admin, adminUrl);
  const detail = (id) => api(admin, adminUrl + "&id=" + encodeURIComponent(id));
  const change = async (user, item, action, extra = {}, status = 200) => {
    const saved = await api(
      user,
      user === teacher ? alerts : adminUrl,
      {
        id: item.id,
        version: item.version,
        action,
        revision: catalog.revision,
        note: "Isolated acceptance test only. No real review.",
        ...extra,
      },
      status,
    );
    if (status === 200)
      catalog = user === teacher ? await api(admin, adminUrl) : saved;
    return saved;
  };
  const question = catalog.rows.find(
    (r) =>
      r.channel === "Practice" &&
      r.id.startsWith("question:math-practice-") &&
      !r.blocked,
  );
  const exam = catalog.rows.find(
    (r) => r.kind === "Exam" && r.id.includes("form-a"),
  );
  const form = await detail(exam.id);
  const protectedItem = catalog.rows.find(
    (r) => r.id === form.entry.members[0],
  );
  const protectedDetail = await detail(protectedItem.id);
  assert.equal(protectedDetail.entry.preview, undefined);
  const submitted = await api(teacher, alerts);
  assert.ok(submitted.items.some((r) => r.id === question.id));
  assert.ok(!submitted.items.some((r) => r.id === protectedItem.id));
  assert.ok(!JSON.stringify(submitted).includes('"preview"'));
  await change(
    teacher,
    protectedItem,
    "report",
    { concern: "Incorrect key" },
    403,
  );
  await change(teacher, question, "approved", {}, 403);
  await change(teacher, question, "report", { concern: "Incorrect key" });
  await change(teacher, question, "report", { concern: "Incorrect key" }, 409);
  const ref = catalog.alerts.find(
    (a) => a.id === question.id && a.concern === "Incorrect key",
  ).ref;
  await change(admin, question, "upheld", { ref }, 409);
  await change(admin, question, "investigating", {
    ref,
    note: "Internal investigation text.",
  });
  await change(second, question, "upheld", { ref });
  const result = await api(teacher, alerts);
  assert.doesNotMatch(JSON.stringify(result), /Internal investigation text/);
  assert.deepEqual(
    result.alerts
      .find((a) => a.id === question.id)
      .timeline.map((t) => t.stage),
    ["submitted", "investigating", "upheld"],
  );
  assert.equal(catalog.rows.find((r) => r.id === question.id).blocked, true);
  const bank =
    "/api/questions?view=bank&section=math&count=5&q=" +
    encodeURIComponent("#" + question.id.slice(9));
  assert.equal((await api(student, bank)).total, 0);
  await change(admin, question, "endorsed", { independent: true });
  await change(admin, question, "approved", { independent: true }, 403);
  await change(second, question, "approved", { independent: true });
  assert.equal(
    (await api(student, bank)).questions[0].id,
    question.id.slice(9),
  );
  const hist = await detail(question.id);
  assert.deepEqual(
    hist.history.map((h) => h.action),
    ["returned", "endorsed", "approved"],
  );
  for (const kind of ["Lesson", "Video", "Vocabulary"]) {
    const item = catalog.rows.find((r) => r.kind === kind && !r.blocked);
    const revision = catalog.revision;
    await change(admin, item, "rejected", { version: "stale" }, 409);
    await change(admin, item, "rejected");
    await change(
      second,
      item,
      "endorsed",
      { independent: true, revision },
      409,
    );
    assert.ok((await api(student, study)).blocked.includes(item.id));
    await change(admin, item, "endorsed", { independent: true });
    assert.ok((await api(student, study)).blocked.includes(item.id));
    await change(second, item, "approved", { independent: true });
    assert.ok(!(await api(student, study)).blocked.includes(item.id));
  }
  const comparison = catalog.rows.find(
    (r) => r.kind === "Comparison" && r.status === "pending",
  );
  const match = await detail(comparison.id);
  assert.equal(match.pair.length, 2);
  assert.equal(match.pair[1].channel, "Archived");
  await change(admin, comparison, "duplicate");
  assert.equal(
    (await detail(comparison.id)).history.at(-1).action,
    "duplicate",
  );
  await change(admin, exam, "endorsed", { independent: true }, 400);
  await change(admin, protectedItem, "returned");
  assert.ok(
    !(await api(student, "/api/exams/forms")).forms.some(
      (f) => "exam:" + f.id === exam.id,
    ),
  );
  await api(
    student,
    "/api/exams",
    { action: "start", format: "sat-practice", formId: exam.id.slice(5) },
    503,
  );
  await change(admin, protectedItem, "endorsed", { independent: true });
  await change(second, protectedItem, "approved", { independent: true });
  assert.ok(
    (await api(student, "/api/exams/forms")).forms.some(
      (f) => "exam:" + f.id === exam.id,
    ),
  );
  console.log(
    "Phase 2 catalog • review roles, alert investigation, holds, comparison and protected forms passed.",
  );
}
