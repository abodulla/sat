import assert from "node:assert/strict";

async function courseRequest(page, body, status = 200) {
  const result = await page.evaluate(async (input) => {
    const owner = document.querySelector("[data-session-owner]").dataset
      .sessionOwner;
    const response = await fetch("/api/courses", {
      method: input ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        "X-SAT-Request": "1",
        "X-SAT-Owner": owner,
        "X-SAT-Account": owner.slice(0, owner.lastIndexOf(":")),
      },
      ...(input && { body: JSON.stringify(input) }),
    });
    return { status: response.status, json: await response.json() };
  }, body);
  assert.equal(result.status, status, result.json.error);
  return result.json;
}

export async function courses(page, go, role, mode, theme) {
  const instructor = role === "instructor";
  const title = "Algebra sequence " + mode + " " + theme;
  await go(role === "student" ? "student-assignments" : "instructor-lessons");
  const panel = page.getByRole("region", {
    name: "Course sequences",
    exact: true,
  });
  const button = (scope, name) =>
    scope.getByRole("button", { name, exact: true });
  const saved = async (message) =>
    panel.getByText(message, { exact: true }).waitFor();
  if (!instructor && role !== "student") {
    assert.equal(await panel.count(), 0);
    await courseRequest(page, null, 403);
    await courseRequest(page, { action: "save" }, 403);
    return;
  }
  await panel.waitFor();
  if (instructor) {
    const initial = await courseRequest(page);
    await button(panel, "New sequence").click();
    await panel.getByLabel("Sequence title").fill(title);
    await panel.getByLabel("Portfolio collection").fill("Algebra pathways");
    await button(panel, "Add practice set").click();
    const prereq = panel.getByRole("checkbox").first();
    await prereq.uncheck();
    await button(panel, "Move up").nth(1).click();
    assert.equal(
      await panel.getByLabel("Activity type").first().inputValue(),
      "practice",
    );
    await button(panel, "Move down").first().click();
    await prereq.check();
    await button(panel, "Add quiz").click();
    await button(panel, "Preview sequence").click();
    await panel
      .getByRole("region", { name: "Sequence preview" })
      .getByText("Requires step 2")
      .waitFor();
    await button(panel, "Save sequence").click();
    await saved("Sequence saved.");
    const article = panel.getByRole("article", { name: title, exact: true });
    await article.waitFor();
    const data = await courseRequest(page);
    const original = data.portfolio.find((p) => p.title === title);
    assert.deepEqual(
      original.activities.map((a) => a.kind),
      ["lesson", "practice", "quiz"],
    );
    await courseRequest(
      page,
      {
        action: "duplicate",
        id: original.id,
        version: 1,
        revision: initial.revision,
      },
      409,
    );
    await button(article, "Assign sequence").click();
    await article
      .getByLabel("Assign to classroom")
      .selectOption({ label: "Phase Two Algebra" });
    const date = article.getByLabel("Open step 1", { exact: true });
    await date.fill("01/15/2099");
    await button(article, "Reset dates").click();
    assert.equal(await date.inputValue(), "");
    await button(article, "Confirm assignment").click();
    await saved("Sequence assigned.");
    await button(article, "Edit sequence").click();
    await panel
      .getByLabel("Course description")
      .fill("Revised after assignment");
    await button(panel, "Save sequence").click();
    await saved("Sequence saved.");
    await button(article, "Duplicate").click();
    await saved("Sequence copied without dates or learner records.");
    await go("instructor-lessons");
    await panel
      .getByRole("article", { name: title + " (copy)", exact: true })
      .waitFor();
    const result = await courseRequest(page);
    const copy = result.portfolio.find((p) => p.title === title + " (copy)");
    assert.equal(copy.version, 1);
    assert.equal(copy.description, "Revised after assignment");
    assert.deepEqual(copy.activities, original.activities);
    assert.doesNotMatch(
      JSON.stringify(copy),
      /roomId|opens|learner|submittedAt|grades/,
    );
    assert.equal(
      result.assigned.find((a) => a.title === title).description,
      "",
    );
    return;
  }
  const article = panel.getByRole("article", {
    name: "Assigned " + title,
    exact: true,
  });
  await article.waitFor();
  const delivered = (await courseRequest(page)).assigned.find(
    (a) => a.title === title,
  );
  assert.equal(delivered.activities[1].questions, undefined);
  const action = {
    action: "complete",
    id: delivered.id,
    roomId: delivered.roomId,
  };
  await courseRequest(
    page,
    { ...action, activityId: "a3", answers: [0, 0] },
    403,
  );
  await courseRequest(page, { action: "duplicate", id: delivered.id }, 403);
  await button(article, "Complete lesson").click();
  await button(article, "Submit practice set").waitFor();
  const practice = (await courseRequest(page)).assigned.find(
    (a) => a.title === title,
  ).activities[1];
  assert.equal(practice.questions.length, 2);
  for (const q of practice.questions)
    assert.ok(!("correct" in q || "explanation" in q));
  for (const kind of ["practice set", "quiz"]) {
    const submit = button(article, "Submit " + kind);
    await submit.waitFor();
    const groups = article.locator("form fieldset");
    for (let i = 0; i < 2; i++)
      await groups.nth(i).getByRole("radio").first().check();
    await submit.click();
    await submit.waitFor({ state: "detached" });
  }
  await go("student-assignments");
  await article.getByText(/3 of 3 completed/).waitFor();
  const retry = await courseRequest(page, {
    ...action,
    activityId: "a3",
    answers: [1, 1],
  });
  const scored = retry.assigned.find((a) => a.title === title).activities[2]
    .result;
  assert.deepEqual(
    scored.review.map((r) => r.selected),
    [0, 0],
    "Retry cannot overwrite a submitted quiz",
  );
}
