import assert from "node:assert/strict";

// Run after checkReplay, which records one guided Math item and a set
// with unanswered questions, in the same isolated account.
export async function checkRevision({ page, go, mode }) {
  await go("mistakes");
  const notebook = page.getByRole("region", {
    name: "Completed mistake review",
  });
  const filter = notebook.getByRole("combobox", { name: "Review type" });
  const question = notebook.getByRole("article");
  await notebook
    .getByRole("combobox", { name: "Source" })
    .selectOption("practice");
  for (const [kind, label] of [
    ["assisted", "Assisted"],
    ["guessed", "Marked as a guess"],
    ["requested", "Review requested"],
  ]) {
    await filter.selectOption(kind);
    await question.getByText(label, { exact: true }).waitFor();
  }
  await filter.selectOption("incorrect");
  await question.getByRole("button", { name: "Explain this mistake" }).click();
  const explanation = question.getByRole("region", {
    name: "Mistake explanation",
  });
  await explanation.getByText("Rule to remember", { exact: true }).waitFor();
  assert.ok(
    (await explanation.locator("p").nth(1).textContent()).trim().length > 10,
  );
  const checked = await question
    .locator("#mastery-question-heading")
    .textContent();
  const cause = (name) => notebook.getByRole("button", { name, exact: true });
  await cause("Missed a detail").click();
  assert.equal(
    await cause("Missed a detail").getAttribute("aria-pressed"),
    "true",
  );
  const saved = page.waitForResponse((response) => {
    const request = response.request();
    return (
      new URL(response.url()).pathname === "/api/workspace" &&
      request.method() === "PUT" &&
      response.ok() &&
      Object.values(request.postDataJSON().data.mistakeReasons ?? {}).includes(
        "evidence",
      )
    );
  });
  await cause("Misread or missed the evidence").click();
  await saved;
  assert.equal(
    await cause("Missed a detail").getAttribute("aria-pressed"),
    "false",
  );
  assert.equal(
    await cause("Misread or missed the evidence").getAttribute("aria-pressed"),
    "true",
  );
  await notebook.getByText(/Point to the precise detail/).waitFor();
  const queue = page.locator(".mastery-workspace__queue");
  await queue.locator("summary").click();
  const due = queue
    .locator(".mastery-workspace__revision")
    .filter({ hasText: "Due now" })
    .first();
  assert.match(await due.innerText(), /new correct answers without help/);
  const title = await due.locator("strong").innerText();
  await due
    .getByRole("button", { name: "Practice " + title, exact: true })
    .click();
  await page.getByText("New-question review", { exact: true }).waitFor();
  await go("mistakes");
  await notebook
    .getByRole("combobox", { name: "Source" })
    .selectOption("practice");
  await filter.selectOption("incorrect");
  assert.equal(
    await question.locator("#mastery-question-heading").textContent(),
    checked,
  );
  assert.equal(
    await cause("Misread or missed the evidence").getAttribute("aria-pressed"),
    "true",
  );
  await queue.locator("summary").click();
  await due.waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 2,
    ),
    "Expanded revision fits the workspace",
  );
  console.log(
    "PASS: " +
      mode +
      " guided review filters, saved cause correction, rule and due revision handoff.",
  );
}
