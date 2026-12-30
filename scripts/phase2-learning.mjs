import { dynamicWorkspaceEnabled } from "../lib/domain/workspace-experience.ts";
import { switchStudentWorkspace } from "./test-student-workspaces-browser.mjs";
import assert from "node:assert/strict";

export async function learning(page, go, role, mode, theme) {
  const url = "/lessons/percentages.webm";
  const range = await page.request.get(url, {
    headers: { Range: "bytes=0-3" },
  });
  if (!["student", "admin"].includes(role)) {
    assert.equal(range.status(), 403);
    return;
  }
  assert.equal(range.status(), 206);
  assert.equal((await range.body()).toString("hex"), "1a45dfa3");
  assert.match(range.headers()["cache-control"], /no-store/);
  if (role === "admin") return;
  const invalidRange = await page.request.get(url, {
    headers: { Range: "bytes=200000000-" },
  });
  assert.equal(invalidRange.status(), 416);
  const variant =
    (mode.toLowerCase() === "ai" ? 2 : 0) +
    (theme.toLowerCase() === "dark" ? 1 : 0);
  const button = (region, name) =>
    region.getByRole("button", { name, exact: true });
  const read = async () => {
    const result = await page.request.get("/api/workspace");
    assert.equal(result.status(), 200);
    return (await result.json()).data;
  };
  async function persist(change, matches) {
    const [result] = await Promise.all([
      page.waitForResponse((response) => {
        const request = response.request();
        return (
          new URL(response.url()).pathname === "/api/workspace" &&
          request.method() === "PUT" &&
          matches(request.postDataJSON().data)
        );
      }),
      change(),
    ]);
    assert.equal(result.status(), 200);
    assert.ok(
      matches(await read()),
      "Checkpoint must be visible to a new workspace reader.",
    );
  }

  await go("concepts");
  const lab = page
    .locator("details")
    .filter({
      has: page.locator("summary").filter({ hasText: "Geometry Lab" }),
    })
    .last();
  await lab.locator("summary").first().click();
  await button(lab, "Reset figure").click();
  await button(lab, "Rectangle").press("Enter");
  const diagram = lab.getByRole("img");
  await diagram.scrollIntoViewIfNeeded();
  const box = await diagram.boundingBox();
  // Hit the second triangular half, clear of all edges and labels.
  await page.mouse.click(box.x + box.width * 0.67, box.y + box.height * 0.33);
  assert.equal(await button(lab, "Area").getAttribute("aria-pressed"), "true");
  await button(lab, "Show all steps").press("Enter");
  assert.equal(await lab.locator("ol li").last().innerText(), "A = 12 cm²");
  await button(lab, "Diagonal").click();
  await button(lab, "Area").press("Space");
  await button(lab, "Show all steps").click();
  assert.equal(await lab.locator("ol li").last().innerText(), "A = 12 cm²");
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
    await button(lab, shape).click();
    await button(lab, "Show all steps").click();
    assert.equal(await lab.locator("ol li").count(), 3);
    assert.doesNotMatch(await lab.locator("ol").innerText(), /NaN|undefined/);
    if (["Cube", "Cylinder", "Cone", "Sphere"].includes(shape)) {
      const face = lab.locator("polygon").first();
      const before = await face.getAttribute("points");
      await lab.getByRole("slider", { name: /^Rotate/ }).press("ArrowRight");
      assert.notEqual(
        await face.getAttribute("points"),
        before,
        shape + " camera",
      );
      await lab.getByRole("slider", { name: /^Zoom/ }).press("ArrowUp");
      await button(lab, "Reset view").click();
    }
  }
  await button(lab, "Cone").click();
  await lab.getByRole("slider", { name: /^Radius/ }).press("ArrowRight");
  await button(lab, "Show all steps").click();
  assert.match(await lab.locator("ol li").last().innerText(), /78.54 cm³/);
  await persist(
    () => lab.getByRole("slider", { name: /^Rotate/ }).press("ArrowRight"),
    (data) =>
      data.geometry?.camera?.yaw === 33 &&
      data.geometry?.explored?.length === 8,
  );
  await page.reload();
  await lab.locator("summary").first().click();
  assert.equal(await button(lab, "Cone").getAttribute("aria-pressed"), "true");
  assert.equal(
    await lab.getByRole("slider", { name: /^Rotate/ }).inputValue(),
    "33",
  );
  const rotate = lab.getByRole("slider", { name: /^Rotate/ });
  await diagram.scrollIntoViewIfNeeded();
  const solid = await diagram.boundingBox();
  const x = Math.floor(solid.x + solid.width / 2);
  const y = Math.floor(solid.y + solid.height / 2);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 10, y);
  await page.mouse.up();
  assert.equal(await rotate.inputValue(), "43");
  await rotate.press("ArrowLeft");
  assert.equal(await rotate.inputValue(), "42");
  await lab.getByRole("spinbutton").fill("150.804");
  await button(lab, "Check result").press("Enter");
  await lab.getByText(/Try again. Substitute/).waitFor();
  await lab.getByRole("spinbutton").fill("150.8");
  const viewport = page.viewportSize();
  await page.setViewportSize({ width: 1366, height: 900 });
  for (const target of (dynamicWorkspaceEnabled ? [mode === "ai" ? "dynamic" : "ai", mode] : [mode])) {
    await switchStudentWorkspace(page, target);
    assert.equal(await lab.getByRole("spinbutton").inputValue(), "150.8");
    assert.equal(await rotate.inputValue(), "42");
    assert.match(await lab.locator("ol li").last().innerText(), /78.54 cm³/);
  }
  await page.evaluate(() => {
    document.body.style.zoom = "200%";
  });
  await rotate.focus();
  assert.ok(
    await rotate.evaluate(
      (el) =>
        document.activeElement === el &&
        el.getBoundingClientRect().left >= -1 &&
        el.getBoundingClientRect().right <= innerWidth + 1 &&
        document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await page.evaluate(() => {
    document.body.style.zoom = "";
  });
  await page.setViewportSize(viewport);
  await button(lab, "Check result").click();
  await lab.getByText("Correct. Try another set of dimensions.").waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await lab.locator("summary").first().click();

  const videos = page.locator("[data-workshops]");
  await videos.locator("summary").first().click();
  await videos.locator("select").selectOption("1");
  await videos.getByText(/Read the full transcript/).click();
  assert.ok((await videos.locator("details[open] p").count()) >= 3);
  const position = 22 + variant * 4;
  await persist(
    () =>
      videos.locator("video").evaluate(async (clip, time) => {
        clip.muted = true;
        await clip.play();
        await new Promise((resolve, reject) => {
          clip.onseeked = resolve;
          clip.onerror = reject;
          clip.currentTime = time;
        });
        clip.pause();
      }, position),
    (data) =>
      data.videoResume?.skill === "percentages" &&
      data.videoResume?.seconds === position,
  );
  await page.reload();
  await videos.locator("summary").first().click();
  assert.equal(await videos.locator("select").inputValue(), "1");
  await videos.getByText(/Playback saved at/).waitFor();
  await videos.locator("summary").first().click();

  const deck = "Context " + mode + " " + theme;
  const term = ["collection", "essays", "shelf", "subject"][variant];
  const library = page.locator(".lesson-library");
  const reader = page.locator(".lesson-reader");
  await button(library, "Subject–verb agreement").click();
  await button(reader, "Save a word in context").click();
  await reader.getByLabel("Word from this example").fill(term);
  await reader
    .getByLabel("Meaning in this context")
    .fill("Personal study definition for " + term);
  await reader.getByLabel("Deck name (optional)").fill(deck);
  await persist(
    () => button(reader, "Save vocabulary card").click(),
    (data) =>
      data.vocabulary?.some(
        (card) =>
          card.term === term &&
          card.deck === deck &&
          card.example.includes(term),
      ),
  );
  await button(reader, "Concept Library").click();
  await button(library, "Percent changes").click();
  await reader.locator(".concept-option").first().click();
  await persist(
    () => button(reader, "Next question").click(),
    (data) =>
      data.lessonResume?.lessonId === "math-percent" &&
      data.lessonResume.index === 1 &&
      data.lessonResume.answers[0] === 0,
  );
  await page.reload();
  await button(library, "Resume lesson").click();
  await reader.getByText("Question 2 of 2", { exact: true }).waitFor();
  await reader.locator(".concept-option").nth(1).click();
  await persist(
    () => button(reader, "Check answers").click(),
    (data) =>
      !data.lessonResume &&
      data.conceptProgress?.some(
        (record) =>
          record.lessonId === "math-percent" && record.bestScore === 2,
      ),
  );
  await button(reader, "Practice this skill").click();
  const builder = page.locator(".practice-builder");
  assert.equal(
    await builder.getByLabel("Skill", { exact: true }).inputValue(),
    "percentages",
  );
  await builder.locator(".practice-builder__fresh").waitFor();
  assert.ok(
    !(await read()).activePractice,
    "Learning tests expect a disposable student with no open drill.",
  );
  let response;
  await persist(
    async () => {
      [response] = await Promise.all([
        page.waitForResponse(
          (r) =>
            new URL(r.url()).pathname === "/api/questions" &&
            new URL(r.url()).searchParams.get("freshOnly") === "1",
        ),
        button(builder, "Start practice session").click(),
      ]);
    },
    (data) => data.activePractice?.skill === "percentages",
  );
  const { questions } = await response.json();
  assert.ok(
    questions.length > 0 &&
      questions.every((q) => q.section === "math" && q.skill === "percentages"),
  );
  page.once("dialog", (dialog) => dialog.accept());
  await persist(
    () => button(page, "End session").click(),
    (data) => !data.activePractice,
  );
  await builder.waitFor();

  await go("vocabulary");
  const vocab = page.locator(".student-vocabulary");
  await vocab
    .getByRole("combobox", { name: "Deck", exact: true })
    .selectOption(deck);
  const review = vocab.getByRole("region", { name: "Flashcard review" });
  await review.locator(".student-vocab__flashcard").click();
  await review
    .getByText("Personal study definition for " + term, { exact: true })
    .waitFor();
  await persist(
    () => button(review, "Good").click(),
    (data) =>
      data.vocabulary?.some(
        (card) =>
          card.term === term &&
          card.reviews === 1 &&
          card.dueOn > card.lastReviewedAt,
      ),
  );
  await page.reload();
  await button(vocab, "Make a card").click();
  const form = vocab.getByRole("dialog");
  await form.getByLabel("Word or phrase").fill(term.toUpperCase());
  await form.getByLabel(/Definition/).fill("Duplicate attempt");
  await button(form, "Save vocabulary card").click();
  await form
    .getByRole("alert")
    .filter({ hasText: "already in your collection" })
    .waitFor();
  await button(form, "Cancel").click();
  assert.equal(
    (await read()).vocabulary.filter((card) => card.term === term).length,
    1,
  );
  console.log(
    "PASS S04/S05/S06 lesson, context deck, fresh draw, geometry and video restore",
    mode,
    theme,
  );
}
