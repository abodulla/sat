import assert from "node:assert/strict";

/** Exercise the real service worker, server draw and grading receipt. */
export async function checkOffline({ page, go, mode, theme }) {
  const button = (name) => page.getByRole("button", { name, exact: true });
  const context = page.context();
  const setFromStorage = () =>
    page.evaluate(() => {
      const key =
        "sat-offline-practice-v1:" +
        sessionStorage.getItem("sat-practice-tab-v1");
      return JSON.parse(localStorage.getItem(key) ?? "null")?.sets?.[0];
    });
  const workspace = () =>
    page.evaluate(async () => {
      const response = await fetch("/api/workspace", {
        headers: { "X-SAT-Request": "1" },
        cache: "no-store",
      });
      if (!response.ok) throw Error("Failed to verify synced practice.");
      return (await response.json()).data;
    });

  await go("question-bank");
  await page.locator(".bank-library").waitFor();
  const home = page
    .locator(".bank-library__breadcrumbs")
    .getByRole("button", { name: "Question Bank", exact: true });
  if (await home.count()) await home.click();
  await button("Search all questions").click();
  const search = page.locator("#question-bank-search");
  await search.fill("exactly one is square");
  await page
    .getByRole("heading", {
      name: /What is the probability exactly one is square/,
    })
    .waitFor();
  await page.locator("#question-bank-section").selectOption("math");
  await page
    .locator("#question-bank-topic")
    .selectOption("Problem Solving & Data Analysis");
  await page.locator("#question-bank-skill").selectOption("probability");
  await page.locator("#question-bank-difficulty").selectOption("hard");
  assert.equal(await search.inputValue(), "exactly one is square");
  await page
    .getByRole("heading", { name: "1 question", exact: true })
    .waitFor();
  await button("Set up practice").click();
  await page.locator(".practice-builder").waitFor();
  await page
    .locator(".practice-builder")
    .getByRole("button", { name: "Math", exact: true })
    .click();
  await button("Hard").click();
  assert.equal(
    await page.locator("#practice-skill").inputValue(),
    "probability",
  );
  assert.equal(
    await page.locator("#practice-topic").inputValue(),
    "Problem Solving & Data Analysis",
  );
  await button("5 questions").click();
  // Both modes run both themes. Exercise both clock settings in each mode.
  const timed = theme === "dark";
  await button(timed ? "15 min" : "Untimed").click();
  const before = (await workspace()).practices.length;
  await button("Download for offline practice").click();
  await button("Start offline set").waitFor({ timeout: 30000 });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  const prepared = await setFromStorage();
  const { id, questions } = prepared.session;
  assert.equal(prepared.session.start, 0);
  assert.equal(questions.length, 5);
  for (const q of questions) {
    assert.equal(q.skill, "probability");
    assert.equal(q.difficulty.toLowerCase(), "hard");
    assert.equal(q.section, "math");
    assert.equal(q.options.length, 4);
    assert.ok(!("correct" in q || "explanation" in q));
  }
  const note = "Use complementary events · " + mode;
  let sends = 0;
  const countSend = (req) => {
    if (
      new URL(req.url()).pathname === "/api/practice/grade" &&
      req.postDataJSON()?.sessionId === id
    )
      sends++;
  };
  page.on("request", countSend);
  try {
    await context.setOffline(true);
    await page.goto("/?view=practice", { waitUntil: "domcontentloaded" });
    await button("Start offline practice").click();
    const runner = page.locator(".practice-session");
    const answer = (i) => runner.locator("button.option").nth(i);
    await answer(0).click();
    await button("Next").click();
    await answer(1).click();
    await runner.locator("textarea").last().fill(note);
    const confidence=runner.getByLabel(/Confidence before feedback/);
    await confidence.selectOption("medium");
    await runner.getByRole("checkbox", { name: /I guessed/ }).check();
    const clock = page.getByRole("timer", {
      name: timed ? "Time remaining" : "Time elapsed",
    });
    await clock.waitFor();
    const first = await clock.textContent();
    await page.waitForFunction(
      (value) =>
        document.querySelector(".session-tag[role=timer]")?.textContent !==
        value,
      first,
    );
    const draft = await setFromStorage();
    assert.equal(draft.session.index, 1);
    assert.equal(draft.session.timerMinutes, timed ? 15 : 0);
    await page.reload({ waitUntil: "domcontentloaded" });
    await button("Resume offline practice").click();
    await runner.locator("#practice-prompt").waitFor();
    await clock.waitFor();
    const resumed = (await setFromStorage()).session;
    assert.equal(resumed.start, draft.session.start);
    assert.equal(resumed.timerMinutes, draft.session.timerMinutes);
    assert.equal(resumed.id, id);
    assert.equal(
      await runner
        .locator(".practice-map [aria-current=step]")
        .getAttribute("aria-label"),
      "Question 2, answered",
    );
    assert.equal(await answer(1).getAttribute("aria-pressed"), "true");
    assert.equal(await runner.locator("textarea").last().inputValue(), note);
    assert.equal(await confidence.inputValue(),"medium");
    assert.ok(
      await runner.getByRole("checkbox", { name: /I guessed/ }).isChecked(),
    );
    for (let i = 2; i < questions.length; i++) {
      await button("Next").click();
      await answer(i % 4).click();
    }
    await button("Submit answers").click();
    await page.getByText("Waiting to sync", { exact: true }).waitFor();
    const frozen = await setFromStorage();
    assert.equal(sends, 0);
    const saved = page.waitForResponse(
      (response) => {
        const request = response.request();
        return (
          new URL(response.url()).pathname === "/api/workspace" &&
          request.method() === "PUT" &&
          response.ok() &&
          request.postDataJSON().data.practices.some((item) => item.id === id)
        );
      },
      { timeout: 30000 },
    );
    await context.setOffline(false);
    await saved;
    await page.waitForFunction(
      () =>
        !localStorage.getItem(
          "sat-offline-practice-v1:" +
            sessionStorage.getItem("sat-practice-tab-v1"),
        ),
    );
    await context.setOffline(true);
    await page.waitForFunction(() => !navigator.onLine);
    await context.setOffline(false);
    await page.waitForFunction(() => navigator.onLine);
    await page.reload({ waitUntil: "domcontentloaded" });
    await button("Download for offline practice").waitFor();
    const after = await workspace();
    const attempts = after.practices.filter((item) => item.id === id);
    assert.equal(attempts.length, 1);
    assert.equal(after.practices.length, before + 1);
    assert.equal(sends, 1);
    assert.deepEqual(attempts[0].answers, frozen.session.answers);
    assert.equal(
      attempts[0].seconds,
      Math.floor((frozen.submittedAt - frozen.session.start) / 1000),
    );
    assert.equal(attempts[0].reflections[questions[1].id].note, note);
    assert.equal(attempts[0].review[1].guessed, true);
    assert.equal(attempts[0].reflections[questions[1].id].confidence,"medium");
    assert.equal(attempts[0].reflections[questions[0].id]?.confidence,undefined);
  } finally {
    page.off("request", countSend);
    await context.setOffline(false);
  }
  console.log(
    "PASS: S07/A09",
    mode,
    timed ? "timed" : "untimed",
    "cross-section search, downloaded set, offline start, reload, answers, notes, timer and single-attempt double reconnect.",
  );
}
