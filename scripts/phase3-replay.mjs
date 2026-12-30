import { dynamicWorkspaceEnabled } from "../lib/domain/workspace-experience.ts";
import { switchStudentWorkspace } from "./test-student-workspaces-browser.mjs";
import assert from "node:assert/strict";

export async function checkReplay({ page, go, mode, theme }) {
  const records = () =>
    page.evaluate(async () => {
      const response = await fetch("/api/workspace", { cache: "no-store" });
      if (!response.ok) throw Error("Could not read saved practice");
      return (await response.json()).data.practices;
    });
  const button = (root, name) =>
    root.getByRole("button", { name, exact: true });
  const { data, revision } = await (await page.request.get("/api/workspace")).json();
  const before = data.practices;
  // The initial fixture is a graded set without optional reflections.
  // It must be just as immutable as a grade with notes.
  assert.equal(before[0].reflections, undefined);
  const changed = structuredClone(data);
  changed.practices[0].answers[before[0].questionIds[0]] = 1;
  const rejected = await page.request.put("/api/workspace", {
    headers: { "X-SAT-Request": "1" },
    data: { expectedRevision: revision, data: changed },
  });
  assert.equal(rejected.status(), 409);
  assert.match((await rejected.json()).error, /confirmed grade/);
  await go("question-bank");
  await page.locator('.bank-library__subject[data-subject="math"]').click();
  await page.locator(".bank-library__domain").first().click();
  const drill = page.locator(".bank-drill");
  await button(drill, "Reveal answer").click();
  const bankId = await drill.getAttribute("data-question-id");
  assert.ok(before.every(row => !row.questionIds.includes(bankId)));
  const savedBank = page.waitForResponse(response => {
    const request = response.request();
    return new URL(response.url()).pathname === "/api/workspace" &&
      request.method() === "PUT" && response.ok() &&
      request.postDataJSON().data.bookmarks?.some(b => b.question.id === bankId);
  });
  await button(drill, "Save question").click();
  await savedBank;
  assert.deepEqual(await records(), before);
  await go("mistakes");
  await page.locator("#mastery-section").selectOption("math");
  await page.getByText("No matching mistakes", { exact: true }).waitFor();
  await page.locator("#mastery-section").selectOption("all");
  await go("practice");
  const builder = page.locator(".practice-builder");
  await button(builder, "Math").click();
  await builder.locator("#practice-topic").selectOption("all");
  await builder.locator("#practice-skill").selectOption("all");
  await button(builder, "All levels").click();
  await button(builder, "5 questions").click();
  const timed = theme === "light";
  await button(builder, timed ? "15 min" : "Untimed").click();
  const dialog = async (popup) => {
    assert.match(
      popup.message(),
      /Replace your unfinished practice session|questions are unanswered/,
    );
    await popup.accept();
  };
  // A successful PUT can arrive before the client has cleared its recovery
  // copy. Wait for the acknowledgement before leaving a saved session.
  const synced = () => page.waitForFunction(() =>
    !Object.keys(sessionStorage).some(key => key.startsWith("sat-studio-cloud-recovery-v1:")),
  );
  const note = "I checked both candidates against the condition in " + mode;
  try {
    const draw = page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/questions" && r.ok(),
    );
    page.once("dialog", dialog);
    await button(builder, "Start practice session").click();
    page.off("dialog", dialog);
    const { questions } = await (await draw).json();
    assert.equal(questions.length, 5);
    assert.ok(
      questions.every(
        (q) =>
          q.section === "math" && !("correct" in q) && !("explanation" in q),
      ),
    );
    const session = page.locator(".practice-session");
    await session.locator("button.option").first().click();
    await session.getByLabel(/I guessed/).check();
    await session.getByLabel(/Review this question/).check();
    await button(session, "Compare two choices").click();
    assert.ok(await session.getByLabel(/I used help/).isDisabled());
    await button(session, "Clear comparison").click();
    assert.ok(await session.getByLabel(/I used help/).isChecked());
    await button(session, "Compare two choices").click();
    await session.getByLabel("Second choice").selectOption("2");
    await session.getByLabel(/Explain your step/).fill(note);
    await button(session, "Show first hint").click();
    await session.getByText(/Hint 1 ·/).waitFor();
    assert.equal(await session.getByText(/Hint 2 ·/).count(), 0);
    await button(session, "Show second hint").click();
    await session.getByText(/Hint 2 ·/).waitFor();
    assert.equal(await session.getByLabel(/I used help/).isDisabled(), true);
    const checkpoint = page.waitForResponse((response) => {
      const request = response.request();
      return new URL(response.url()).pathname === "/api/workspace" &&
        request.method() === "PUT" && response.ok() &&
        request.postDataJSON().data.activePractice?.index === 4;
    });
    await button(session, "Question 5, unanswered").click();
    const draft = (await checkpoint).request().postDataJSON().data.activePractice;
    assert.equal(draft.timerMinutes, timed ? 15 : 0);
    await synced();
    const viewport = page.viewportSize();
    await page.setViewportSize({ width: 1366, height: 900 });
    for (const target of (dynamicWorkspaceEnabled ? [mode === "ai" ? "dynamic" : "ai", mode] : [mode])) {
      await switchStudentWorkspace(page, target);
      assert.equal(await button(session, "Question 5, unanswered").getAttribute("aria-current"), "step");
      const state = await (await page.request.get("/api/workspace")).json();
      assert.deepEqual(state.data.activePractice.answers, draft.answers);
      assert.deepEqual(state.data.activePractice.guesses, [questions[0].id]);
      assert.equal(state.data.activePractice.start, draft.start);
    }
    await page.setViewportSize(viewport);
    await go("practice");
    const resumed = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return url.pathname === "/api/questions" && url.searchParams.get("view") === "resume";
    });
    await button(page, "Resume practice").click();
    const { savedDraft } = await (await resumed).json();
    assert.equal(savedDraft.id, draft.id);
    assert.equal(savedDraft.start, draft.start);
    assert.equal(savedDraft.timerMinutes, draft.timerMinutes);
    assert.deepEqual(savedDraft.answers, draft.answers);
    await page.getByRole("timer", { name: timed ? "Time remaining" : "Time elapsed" }).waitFor();
    await button(session, "Question 1, answered").waitFor();
    assert.equal(await button(session, "Question 5, unanswered").getAttribute("aria-current"), "step");
    const answers = questions.map(q => ({
      id: q.id, answer: draft.answers[q.id] ?? -1, guessed: draft.guesses.includes(q.id),
    }));
    const stale = async (data, status) => {
      const response = await page.request.post("/api/practice/grade", {
        headers: { "X-SAT-Request": "1" },
        data: { sessionId: draft.id, answers, reflections: draft.reflections, ...data },
      });
      assert.equal(response.status(), status, "Stale drafts cannot reserve the grade");
    };
    await stale({ offline: "false" }, 400);
    await stale({ reflections: undefined }, 409);
    await stale({ answers: answers.map(row => ({ ...row, guessed: false })) }, 409);
    await stale({ answers: answers.slice(0, -1) }, 409);
    let lost;
    await page.route("**/api/practice/grade", async route => {
      lost = await (await route.fetch()).json();
      await route.fulfill({ status: 503, json: { error: "Interrupted grade response" } });
    }, { times: 1 });
    page.once("dialog", dialog);
    await button(session, "Submit answers").click();
    await page.getByText("Interrupted grade response", { exact: true }).first().waitFor();
    assert.deepEqual(await records(), before);
    const grading = page.waitForResponse((response) =>
      new URL(response.url()).pathname === "/api/practice/grade" &&
      response.request().method() === "POST",
    );
    const saved = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/workspace" &&
        response.request().method() === "PUT" &&
        response.ok() &&
        response.request().postDataJSON().data.practices.length ===
          before.length + 1,
    );
    page.once("dialog", dialog);
    await button(session, "Submit answers").click();
    await saved;
    await synced();
    const receipt = await grading;
    assert.deepEqual(await receipt.json(), lost, "Retry returns the original receipt");
    assert.equal(receipt.request().postDataJSON().sessionId, draft.id);
    const retry = await page.request.fetch(receipt.request());
    assert.ok(retry.ok(), "Retry the original submission");
    assert.deepEqual(await retry.json(), await receipt.json());
    const current = await records();
    assert.equal(current.length, before.length + 1);
    assert.equal(current.filter(row => row.id === draft.id).length, 1);
    console.log("PASS: S07", mode, timed ? "timed" : "untimed", "saved practice resumed and retried with one result");
    const result = current.find(
      (item) => !before.some((row) => row.id === item.id),
    );
    assert.deepEqual(
      result.questionIds,
      questions.map((q) => q.id),
    );
    assert.equal(result.seconds, Math.floor((lost.submittedAt - draft.start) / 1000));
    assert.equal(result.review.length, questions.length);
    const first = result.review[0];
    assert.deepEqual(
      [first.guessed, first.assisted, first.reviewRequested, first.selected],
      [true, true, true, 0],
    );
    const reflection = result.reflections[first.id];
    assert.equal(reflection.note, note);
    assert.deepEqual(reflection.compare, [0, 2]);
    assert.equal(reflection.hintAt.length, 2);
    assert.ok(Number.isInteger(reflection.seconds));
    const compare = page
      .locator(".review-item")
      .first()
      .locator(".choice-review")
      .first();
    await compare.locator("summary").click();
    assert.ok((await compare.innerText()).includes(first.explanation));
    console.log("PASS:", mode, "switch, focus, timing, interrupted grade, one result and independent bookmark");
    await go("history");
    await page
      .getByRole("region", { name: "Practice and exam results" })
      .locator(`[data-practice-id="${result.id}"]`)
      .getByRole("button", { name: /Answers & replay/ })
      .click();
    const replay = page.locator(".session-replay");
    await replay.locator("summary").click();
    await replay.getByText("Your note · " + note, { exact: true }).waitFor();
    assert.match(
      await replay.innerText(),
      /Guessed · Marked for review · Assisted/,
    );
    assert.match(await replay.innerText(), /Hint 2 at \d+:\d+/);
    assert.match(await replay.innerText(), /Choices compared · A and C/);
    assert.equal(await button(replay, "Previous question").isDisabled(), true);
    for (const [i, question] of questions.entries()) {
      if (i) await button(replay, "Next question").click();
      assert.equal(await replay.locator("h4").textContent(), question.prompt);
      assert.equal(await replay.locator("li").count(), question.options.length);
      assert.equal(
        await replay
          .getByText("Explanation · " + result.review[i].explanation, {
            exact: true,
          })
          .count(),
        1,
      );
      if (i) await replay.getByText("Unanswered", { exact: true }).waitFor();
    }
    assert.equal(await button(replay, "Next question").isDisabled(), true);
    await button(replay, "Previous question").click();
    assert.deepEqual(
      await records(),
      current,
      "Replaying must not edit or create practice attempts",
    );
    console.log(
      "PASS: " +
        mode +
        " practice comparison, progressive hints, reasoning, confirmed grade and read-only replay.",
    );
  } finally {
    page.off("dialog", dialog);
  }
}
