import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

const alt = "The line runs from (0, 0) to (50, 100).";
const worksheet = "Practice with linear functions.";
const fileName = "phase-two-example.txt";
const activity = (index) => "Linear response check " + index;

/** Runs against dedicated disposable actors. Leave existing classrooms alone. */
export async function assessmentApi(request, roomId, fileRequest) {
  const teacher = "p2-teacher",
    student = "p2-student";
  const root = "/api/classrooms/" + roomId;
  const bank = "/api/question-bank";
  const post = (path, body, user = teacher, status = 200) =>
    request(path, { user, body, method: "POST", status });
  const draft = {
    action: "create",
    operation: randomUUID(),
    exam: "sat",
    section: "math",
    category: "Algebra",
    difficulty: "Easy",
    skill: "linear-one",
    collection: "Teacher exercises",
    source: "Original instructor work",
    prompt: "Solve 2x = 5 for x.",
    answerType: "numeric",
    numericAnswer: "5/2",
    diagram: {
      points: [
        [0, 0],
        [50, 100],
      ],
      alt,
    },
    explanation: "Divide both sides by two.",
    status: "published",
    rights: "original",
  };
  for (const user of [student, "p2-parent", "p2-center", "admin"]) {
    await request(bank, { user, status: 403 });
    await post(bank, draft, user, 403);
  }
  await post(bank, { ...draft, numericAnswer: "1/0" }, teacher, 400);
  // Use only the protected stem in this local fixture. Keep content and keys
  // out of diagnostic output even if an unsafe request were to succeed.
  const [protectedItem] = JSON.parse(await readFile("lib/content/exam-numeric.json","utf8"));
  const overlap = await post(bank, {
    ...draft, prompt: protectedItem.prompt, passage: protectedItem.passage ?? "",
  }, teacher, [400,201]);
  assert.equal(typeof overlap.error, "string");
  assert.ok(overlap.error.includes("unavailable for reuse"));
  assert.equal(Object.keys(overlap).length, 1);
  const { question } = await post(bank, draft, teacher, 201);
  assert.equal(
    (await post(bank, draft, teacher, 201)).question.id,
    question.id,
  );
  const body = {
    title: "Versioned response assessment",
    kind: "quiz",
    section: "math",
    difficulty: "easy",
    count: 1,
    durationMinutes: 20,
    materialsDeclaration: "original",
    bankQuestionIds: [question.id],
  };
  const { id: assignmentId } = await post(
    root + "/assignments",
    body,
    teacher,
    201,
  );
  const attempt = (action, fields = {}, status = 200) =>
    post(
      root + "/attempt",
      { action, assignmentId, ...fields },
      student,
      status,
    );
  const [q] = (await attempt("start")).questions;
  assert.equal(q.answerType, "numeric");
  assert.equal(q.diagram.alt, alt);
  for (const key of [
    "correct",
    "numericAnswer",
    "source",
    "collection",
    "explanation",
  ])
    assert.ok(!(key in q));
  assert.deepEqual(
    (await post(root + "/instructor", { action: "preview", assignmentId }))
      .questions,
    [q],
  );
  await attempt("save", { questionId: q.id, answer: "2.5" });
  assert.equal((await attempt("start")).answers[q.id], "2.5");
  await attempt("submit", { answers: [{ id: q.id, answer: "1/0" }] }, 400);
  const { submission } = await attempt("submit", {
    answers: [{ id: q.id, answer: "2.5" }],
  });
  assert.equal(submission.correct, 1);
  for (let i = 0; i < 4; i++)
    await post(
      root + "/assignments",
      { ...body, title: activity(i) },
      teacher,
      201,
    );
  const changed = {
    ...draft,
    id: question.id,
    expectedVersion: 1,
    action: "update",
    numericAnswer: "3",
    prompt: "Solve 2x = 6 for x.",
  };
  assert.equal((await post(bank, changed)).question.version, 2);
  await post(bank, changed, teacher, 409);
  const prior = bank + "?id=" + question.id + "&version=1";
  assert.equal(
    (await request(prior, { user: teacher })).question.numericAnswer,
    "5/2",
  );
  await request(prior, { user: "p2-peer", status: 404 });
  await request(prior, { user: student, status: 403 });
  const history = (await request(root, { user: student })).room.submissions;
  assert.deepEqual(
    history.find((s) => s.assignmentId === assignmentId),
    submission,
  );
  const form = new FormData();
  form.set("file", new Blob([worksheet], { type: "text/plain" }), fileName);
  form.set("lesson", "Linear equations");
  form.set("kind", "Worked example");
  form.set("visibility", "private");
  const { file } = await (
    await fileRequest(root + "/files", {
      method: "POST",
      user: teacher,
      body: form,
      status: 201,
    })
  ).json();
  const path = root + "/files/" + file.id;
  const setAccess = (hidden, revision, user = teacher, status = 200) =>
    request(path, {
      method: "PATCH",
      user,
      status,
      body: { private: hidden, revision },
    });
  assert.ok(
    !(await request(root, { user: student })).room.files.some(
      (f) => f.id === file.id,
    ),
  );
  await fileRequest(path, { user: student, status: 404 });
  await setAccess(false, null, student, 403);
  const first = (await setAccess(false, null)).file;
  const url = path + "?revision=" + first.revision;
  await setAccess(true, null, teacher, 409);
  assert.equal(
    await (await fileRequest(url, { user: student })).text(),
    worksheet,
  );
  for (const user of ["p2-peer", "p2-center", "p2-parent", "admin"])
    await fileRequest(url, { user, status: 403 });
  const revoked = (await setAccess(true, first.revision)).file;
  await fileRequest(url, { user: student, status: 404 });
  await setAccess(false, revoked.revision);
  await fileRequest(url, { user: student, status: 404 });
}

const button = (scope, name) =>
  scope.getByRole("button", { name, exact: true });

export async function assessments(page, go, role, mode, theme) {
  const bank = page.getByRole("region", {
    name: "Teacher reusable question bank",
  });
  if (role !== "instructor") {
    await go("instructor-question-bank");
    assert.equal(await bank.count(), 0);
    assert.equal(
      await page.evaluate(
        async () => (await fetch("/api/question-bank")).status,
      ),
      403,
    );
    if (role !== "student") return;
    const index =
      (mode.toLowerCase() === "ai" ? 2 : 0) +
      (theme.toLowerCase() === "dark" ? 1 : 0);
    const title = activity(index);
    await go("student-assignments");
    await page.getByLabel("Search assignments", { exact: true }).fill(title);
    const row = page
      .locator("article[data-assignment-id]")
      .filter({ hasText: title });
    await button(row, "Open assignment").click();
    await button(
      page.locator(".student-classroom-assignment").filter({ hasText: title }),
      "Start quiz",
    ).click();
    const field = page.getByLabel("Numeric answer for question 1");
    await field.fill("5/0");
    assert.equal(await button(page, "Submit answers").isDisabled(), true);
    await field.fill("2.5");
    await page.getByText("Answer changes confirmed").waitFor();
    await button(page, "Submit answers").click();
    const review = page.locator("#student-classroom-review");
    await review.getByText("1/1 correct").waitFor();
    await review.getByText("Correct answer: 5/2").waitFor();
    await review.getByRole("img", { name: alt }).waitFor();
    await page
      .getByRole("navigation", { name: "Student classroom sections" })
      .getByRole("button", { name: /^Resources/ })
      .click();
    const link = page.getByRole("link", { name: "Download " + fileName });
    await link.waitFor();
    const contents = await link.evaluate(async (anchor) =>
      (await fetch(anchor.href)).text(),
    );
    assert.equal(contents, worksheet);
    assert.equal(
      await page.locator(".classroom-files input[type=file]").count(),
      0,
    );
    return;
  }
  const name = "Coordinate set " + mode + " " + theme;
  const prompt = name + " · What is the slope of the line shown?";
  await go("instructor-question-bank");
  await button(bank, "Add question").click();
  const form = bank.locator("form");
  await form.getByRole("combobox", { name: "Section", exact: true }).selectOption("math");
  await form.getByLabel("SAT skill").selectOption("linear-functions");
  await form.getByLabel("Collection name").fill(name);
  await form.getByLabel("Response type").selectOption("numeric");
  await form.getByLabel("Question prompt").fill(prompt);
  await button(form, "Add diagram").click();
  await form.getByLabel("Points in order").fill("0,0 50,100");
  await form.getByLabel("Diagram description").fill(alt);
  await form.getByLabel("Numeric answer key").fill("2");
  await form.getByRole("combobox", { name: "Status", exact: true }).selectOption("published");
  await form
    .getByLabel("Explanation")
    .fill("The rise of 100 divided by the run of 50 equals two.");
  await form.getByText("Preview this draft as a student").click();
  await form.locator("details").getByRole("img", { name: alt }).waitFor();
  await button(form, "Save question").click();
  const card = bank.locator(".academy-question").filter({ hasText: prompt });
  await card.getByText("Student preview", { exact: true }).click();
  await card.getByRole("img", { name: alt }).waitFor();
  await button(card, "Edit").click();
  await form.getByLabel("Numeric answer key").fill("4/2");
  await button(form, "Save new version").click();
  await card.getByText("Compare versions").click();
  await button(card, "Compare with current").click();
  await card.getByText("Answer key · 2", { exact: true }).waitFor();
  await card.getByText("Answer key · 4/2", { exact: true }).waitFor();
  await bank.getByLabel("Filter by collection").selectOption(name);
  await button(bank, "Use collection in next quiz (1)").click();
  await button(page, "Choose a classroom").click();
  await page
    .locator("#role-classroom-selection")
    .selectOption({ label: "Phase Two Algebra" });
  await button(page, "Create assignment").click();
  const compose = page.locator("#classroom-activities");
  await compose
    .getByText("1 saved question selected", { exact: false })
    .waitFor();
  await compose.getByLabel("Title", { exact: true }).fill(name);
  await compose
    .getByRole("combobox", { name: "Section", exact: true })
    .first()
    .selectOption("math");
  await compose.getByLabel("Questions", { exact: true }).fill("1");
  await compose.getByLabel(/I confirm these questions are original/).check();
  await button(compose, "Publish to class").click();
  await compose.getByRole("heading", { name, exact: true }).waitFor();
  await go("instructor-lessons");
  await page
    .locator("#role-classroom-selection")
    .selectOption({ label: "Phase Two Algebra" });
  const panel = page.locator(".classroom-files");
  await panel.getByLabel("Lesson name").fill(name);
  await panel.getByLabel("Material type").selectOption("Worksheet");
  await panel.getByLabel("File access").selectOption("private");
  const filename = "worksheet-" + mode + "-" + theme + ".txt";
  await panel.locator("input[type=file]").setInputFiles({
    name: filename,
    mimeType: "text/plain",
    buffer: Buffer.from(worksheet),
  });
  await panel.getByRole("checkbox").check();
  await button(panel, "Save privately").click();
  const material = panel
    .locator(".classroom-file-row")
    .filter({ hasText: filename });
  await button(material, "Share with class").click();
  await button(material, "Revoke access").click();
  await material.getByText("Only me", { exact: false }).waitFor();
  await page.reload();
  await page
    .locator("#role-classroom-selection")
    .selectOption({ label: "Phase Two Algebra" });
  await panel.getByLabel("Filter by lesson").selectOption(name);
  await button(material, "Share with class").waitFor();
}
