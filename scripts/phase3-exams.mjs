import assert from "node:assert/strict";

export async function checkExams({ page, go, mode }) {
  const button = (name) => page.getByRole("button", { name, exact: true });
  const saved = (predicate) =>
    page.waitForResponse((response) => {
      const r = response.request();
      return (
        new URL(response.url()).pathname === "/api/workspace" &&
        r.method() === "PUT" &&
        response.ok() &&
        predicate(r.postDataJSON().data)
      );
    });
  const api = async (url) => {
    const response = await page.request.get(url);
    assert.equal(response.status(), 200);
    return response.json();
  };
  const stale = await page.request.get("/api/exams/mini", {
    headers: { "X-SAT-Account": "foreign-student" },
  });
  assert.equal(stale.status(), 409);
  const { previews } = await api("/api/exams/mini");
  const focus = previews.find((row) => row.section === "rw");
  assert.ok(
    focus,
    "A completed set with Reading & Writing misses should unlock targeted practice",
  );
  assert.equal(
    focus.skills.reduce((n, row) => n + row.count, 0),
    5,
  );
  for (const row of focus.skills) {
    assert.ok(row.correct < row.total);
    assert.deepEqual(Object.keys(row).sort(), [
      "correct",
      "count",
      "skill",
      "total",
    ]);
  }
  await go("exams");
  const mini = page.getByRole("region", { name: "Personalized mini exams" });
  await mini.getByText(/lowest accuracy/).waitFor();
  await button("Prepare Reading & Writing mini exam").click();
  await button("Continue to directions").click();
  await button("Continue to confirmation").click();
  await page
    .getByRole("checkbox", {
      name: /I understand that the timer starts immediately/,
    })
    .check();
  const started = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === "/api/exams" &&
      r.request().method() === "POST",
  );
  await button("Begin timed exam").click();
  const response = await started;
  assert.equal(response.status(), 201);
  const { exam, accessToken } = await response.json();
  assert.equal(exam.format, "mini-rw");
  assert.equal(exam.totalModules, 1);
  assert.equal(exam.module.durationSeconds, 420);
  const questions = exam.module.questions;
  assert.equal(new Set(questions.map((q) => q.id)).size, 5);
  for (const row of focus.skills)
    assert.equal(
      questions.filter((q) => q.skill === row.skill).length,
      row.count,
    );
  for (const q of questions) {
    assert.equal(q.section, "rw");
    assert.doesNotMatch(q.id, /^(?:exam|section|form-b|diagnostic|mastery)-/);
    assert.ok(!("explanation" in q || "correct" in q));
  }
  const first = questions[0];
  const explanationUrl = "/api/questions/" + first.id + "/explanation";
  assert.equal((await page.request.get(explanationUrl)).status(), 404);
  const grading = await page.request.post("/api/practice/grade", {
    headers: { "X-SAT-Request": "1" },
    data: { answers: [{ id: first.id, answer: 0 }] },
  });
  assert.equal(grading.status(), 409);
  const option = page.locator(".exam-question button.option").first();
  await option.click();
  await page
    .getByRole("status", { name: "Exam answer save status" })
    .getByText("Saved", { exact: true })
    .waitFor();
  const guessed = page.getByRole("checkbox", { name: /I guessed/ });
  await guessed.click();
  await page.locator('.exam-question input[type="checkbox"]:checked').waitFor();
  const flagSave = saved(
    (data) =>
      data.activeExam?.id === exam.id &&
      data.activeExam.answers[first.id] === 0 &&
      data.activeExam.flaggedQuestionIds.includes(first.id),
  );
  await button("Flag for review").click();
  await flagSave;
  const daily = await page.context().newPage();
  try {
    await daily.goto("/?view=daily", { waitUntil: "domcontentloaded" });
    const priority = daily.getByRole("region", { name: "Daily priority" });
    await priority.getByRole("button", { name: "Phase three deadline" }).waitFor();
    assert.equal((await priority.getByRole("button").first().innerText()).trim().toLowerCase(), "resume exam");
    console.log("PASS: S02", mode, "unfinished exam ahead of an assignment and weak skills");
  } finally {
    await daily.close();
  }
  const endpoint = "/api/exams/" + exam.id;
  const last = questions.at(-1);
  const otherSave = await page.request.post(endpoint, {
    headers: { "X-SAT-Request": "1", "X-Exam-Token": accessToken },
    data: { action: "save-one", moduleIndex: 0, questionId: last.id, expectedAnswer: null, answer: 2 },
  });
  assert.equal(otherSave.status(), 200);
  const { answeredAt } = (await otherSave.json()).module;
  assert.ok(Date.parse(answeredAt[first.id]) <= Date.parse(answeredAt[last.id]));
  await page.route(
    "**" + endpoint,
    (route) =>
      route.fulfill({ status: 503, json: { error: "Test interruption" } }),
    { times: 1 },
  );
  await page.reload();
  await page.getByText("Test interruption", { exact: true }).first().waitFor();
  const retry = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === endpoint && r.request().method() === "GET",
  );
  await button("Retry exam connection").click();
  const resumed = await (await retry).json();
  assert.equal(resumed.module.deadline, exam.module.deadline);
  assert.equal(resumed.module.answers[first.id], 0);
  assert.equal(resumed.module.answers[last.id], 2);
  assert.deepEqual(resumed.module.answeredAt, answeredAt);
  await button("Remove review flag").waitFor();
  assert.equal(await option.getAttribute("aria-pressed"), "true");
  assert.ok(await guessed.isChecked());
  await button("Finish exam").click();
  const completed = saved(
    (data) => !data.activeExam && data.mockExams?.some((e) => e.id === exam.id),
  );
  await button("Confirm finish exam").click();
  await page
    .getByRole("heading", { name: "Your exam results", exact: true })
    .waitFor();
  await completed;
  const submitted = async () => {
    const { records } = await api("/api/exams/history");
    const matches = records.filter((e) => e.id === exam.id);
    assert.equal(matches.length, 1);
    return matches[0];
  };
  const original = await submitted();
  assert.equal(original.total, 5);
  for (const item of [first, last]) {
    const row = original.modules[0].review.find(q => q.id === item.id);
    assert.equal(row.answeredAt, answeredAt[item.id]);
    assert.equal(row.selected, resumed.module.answers[item.id]);
  }
  const reopened = await api(explanationUrl);
  assert.equal(reopened.explanation, original.modules[0].review[0].explanation);
  assert.equal(original.modules[0].review[0].guessed, true);
  await page.getByText(/cannot predict a scaled SAT score/).waitFor();
  await button("Guessed (1)").click();
  assert.equal(await page.locator(".exam-review details").count(), 1);
  await button("Incorrect (" + (2 - original.correct) + ")").click();
  assert.equal(
    await page.locator(".exam-review details").count(),
    2 - original.correct,
  );
  await button("Back to exam catalog").click();
  await page.reload();
  await page
    .locator(".exam-history-row")
    .filter({ hasText: "Reading & Writing · Mini exam" })
    .first()
    .click();
  await page
    .getByText("Submission receipt · " + original.receiptId, { exact: true })
    .waitFor();
  await button("Unanswered (3)").click();
  assert.equal(await page.locator(".exam-review details").count(), 3);
  const second = page.locator(".exam-review details").first();
  await second.locator("summary").click();
  assert.match(
    await second.innerText(),
    /Question 2[\s\S]*Unanswered[\s\S]*Correct answer:[\s\S]*Reasoning/,
  );
  await second
    .getByRole("button", { name: "Retry with fresh questions" })
    .click();
  await page.getByText("New-question review", { exact: true }).waitFor();
  assert.equal(
    await page.locator("#practice-skill").inputValue(),
    questions[1].skill,
  );
  assert.equal(
    await page.locator("#practice-topic").inputValue(),
    questions[1].category,
  );
  const newQuestions = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname === "/api/questions" &&
      url.searchParams.get("freshOnly") === "1"
    );
  });
  const draft = saved(
    (data) =>
      data.activePractice?.skill === questions[1].skill &&
      data.activePractice.freshOnly === true,
  );
  await button("Start practice session").click();
  const draw = await newQuestions;
  assert.equal(draw.status(), 200);
  const fresh = (await draw.json()).questions;
  assert.ok(fresh.length > 0);
  assert.ok(
    fresh.every(
      (item) =>
        item.skill === questions[1].skill &&
        !questions.some((q) => q.id === item.id),
    ),
  );
  await draft;
  const discarded = saved((data) => !data.activePractice);
  page.once("dialog", async (dialog) => {
    assert.match(dialog.message(), /Discard this unfinished session/);
    await dialog.accept();
  });
  await button("End session").click();
  await discarded;
  const seen = new Set(fresh.map(q => q.id));
  for (let i = 0; i < 3; i++) {
    const url = new URL(draw.url());
    url.searchParams.set("sessionId", crypto.randomUUID());
    url.searchParams.set("count", "1");
    const next = await api(url.href);
    assert.ok(next.questions.length > 0);
    assert.deepEqual(await api(url.href), next, "Retry reopens the same check");
    for (const item of next.questions) {
      assert.ok(!seen.has(item.id), "Abandoned checks cannot supply fresh questions");
      seen.add(item.id);
    }
  }
  assert.deepEqual(await submitted(), original);
  console.log(
    "PASS: " +
      mode +
      " mini exam, offline interruption, resume, skill review, fresh handoff and immutable receipt",
  );
}
