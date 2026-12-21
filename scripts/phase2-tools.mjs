import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const button = (scope, name) =>
  scope.getByRole("button", { name, exact: true });
const summary = (scope, name) =>
  scope.locator("summary").filter({ hasText: name });

const terms = new Map();
async function glossary(page, go) {
  await go("admin-content");
  const desk = page
    .locator("details")
    .filter({ has: page.getByText("Reviewer glossary", { exact: true }) })
    .last();
  if ((await desk.getAttribute("open")) === null)
    await summary(desk, "Reviewer glossary").click();
  else await button(desk, "Reload glossary").click();
  return desk;
}

export async function studyTools(page, go, role, mode, theme) {
  for (const [required, path] of [
    ["admin", "/api/admin/glossary"],
    ["student", "/api/student/focus"],
  ]) {
    if (role === required) continue;
    for (const method of ["GET", "POST"]) {
      const response = await page.request.fetch(path, {
        method,
        headers: { "X-SAT-Request": "1" },
      });
      assert.equal(response.status(), 403, role + " must not access " + path);
    }
  }
  if (role === "admin") {
    const desk = await glossary(page, go);
    await summary(desk, "Propose a term").click();
    const term = "Slope " + randomUUID();
    terms.set(mode + ":" + theme, term);
    await desk.getByLabel("English term").fill(term);
    await desk
      .getByLabel("Arabic term (reviewers only)")
      .fill("ميل " + Date.now());
    await desk
      .getByLabel("English definition")
      .fill("Rate of change along a line.");
    await desk.getByLabel("Usage example").fill("The line has slope two.");
    await button(desk, "Submit term").click();
    await desk.getByText("Submitted for independent review.").waitFor();
    await button(desk, "Reload glossary").click();
    await desk.getByLabel("Find terms or examples").fill(term);
    const entry = desk.getByRole("article").filter({ hasText: term });
    await entry
      .getByText("Another reviewer must decide on your submission.")
      .waitFor();
    assert.equal(await button(entry, "Approve term").count(), 0);
    await summary(entry, "Revision history").click();
    await entry.getByText(/v1 · pending/).waitFor();
    return;
  }
  if (role !== "student") return;

  await go("methodology");
  const guide = page.locator(".sat-guide");
  await button(guide, "Graphing Calculator").click();
  const offline = button(guide, "Offline calculator");
  if (await offline.count()) await offline.click();
  else
    for (const tool of ["graphing", "scientific"]) {
      const link = guide.getByRole("link", { name: "Desmos " + tool });
      assert.equal(
        await link.getAttribute("href"),
        "https://www.desmos.com/testing/collegeboard/" + tool + "?lang=en",
      );
    }
  await guide
    .getByLabel("Scientific expression")
    .fill("sqrt(81)+log(100)+sin(pi/2)");
  assert.equal(await guide.getByLabel("Scientific result").textContent(), "12");
  await guide.getByLabel("Graph equation").fill("x^2-4");
  await guide
    .getByRole("img", { name: "Graph of y = x^2-4", exact: true })
    .locator("polyline")
    .first()
    .waitFor();
  await button(guide, "Focus & notes").click();
  const timer = guide.getByRole("region", { name: "Focus timer" });
  const pad = guide.getByLabel("Working notes");
  const text = "Study " + mode + " " + theme + " " + randomUUID();
  await pad.fill(text);
  await timer.getByLabel("Minutes (1–120)").fill("2");
  await button(timer, "Start focus").click();
  await button(timer, "Pause focus").waitFor();
  await pad.press("Alt+Shift+f");
  await button(timer, "Resume focus").waitFor();
  const paused = await timer.getByRole("timer").textContent();
  await go("methodology");
  await button(guide, "Focus & notes").click();
  await button(timer, "Resume focus").waitFor();
  assert.equal(await timer.getByRole("timer").textContent(), paused);
  assert.equal(await pad.inputValue(), text);
  await button(timer, "Resume focus").click();
  await button(timer, "Pause focus").waitFor();
  await button(timer, "Finish early").click();
  await button(timer, "Start focus").waitFor();
  await summary(timer, "Focus history").click();
  await timer
    .getByText(/Ended early/)
    .first()
    .waitFor();

  // Use the real bank and the note's source URL. Clear only this fixture's
  // last filter so a previous question-bank exercise doesn't select a topic.
  await page.evaluate(() => {
    const owner = document.querySelector("[data-session-owner]").dataset
      .sessionOwner;
    localStorage.removeItem("sat-bank-v1:" + owner.replace(/:student$/, ""));
  });
  await go("question-bank");
  await page.locator('.bank-library__subject[data-subject="math"]').click();
  await page.locator(".bank-library__domain").first().click();
  const drill = page.locator(".bank-drill");
  await button(drill, "Save question note").click();
  const id = await drill.getAttribute("data-question-id");
  const form = drill.getByRole("group", { name: "Library editor" });
  await form.getByLabel("Rule or note").fill(text);
  await button(form, "Save entry").click();
  await drill.getByText(/Saved privately/).waitFor();
  await go("bookmarks");
  const library = page.locator("#personal-library");
  await library.getByLabel("Search library").fill(text);
  const entry = library.locator("details").filter({ hasText: text });
  await summary(entry, "Question " + id).click();
  const source = await entry
    .getByRole("link", { name: "Open source in new tab" })
    .getAttribute("href");
  assert.equal(new URL(source, page.url()).searchParams.get("question"), id);
  await page.goto(new URL(source, page.url()).href);
  await drill.waitFor();
  assert.equal(await drill.getAttribute("data-question-id"), id);
  await button(drill, "Annotate question").click();
  assert.equal(
    await form
      .getByRole("textbox", { name: "Question or prompt", exact: true })
      .inputValue(),
    await drill.locator(".bank-question__prompt").textContent(),
  );
  assert.equal(
    await form.getByLabel("Source link", { exact: true }).inputValue(),
    source,
  );
  await button(form, "Cancel edit").click();
}

async function approveVersion(page, go, mode, theme, version) {
  const desk = await glossary(page, go);
  const name = terms.get(mode + ":" + theme);
  assert.ok(name, "Primary admin must submit the term before review.");
  await desk.getByLabel("Find terms or examples").fill(name);
  const entry = desk.getByRole("article").filter({ hasText: name });
  await entry.getByLabel("Review comment").fill("Independent fixture decision");
  await button(entry, "Approve term").click();
  await entry
    .getByText("Version " + version + " · approved", { exact: true })
    .waitFor();
  return { desk, entry, name };
}

// A second authenticated administrator reviews the first version and submits a rename.
export async function glossaryApproval(page, go, mode, theme) {
  const { entry, name } = await approveVersion(page, go, mode, theme, 1);
  await button(entry, "Revise term").click();
  await entry
    .getByLabel("English term")
    .fill(name.replace("Slope", "Gradient"));
  await button(entry, "Submit revision").click();
  await entry
    .getByText("Another reviewer must decide on your submission.")
    .waitFor();
  await entry.getByText(/Current approved term/).waitFor();
}

// Returning to the original reviewer demonstrates approval, history and detection.
export async function glossaryRevision(page, go, mode, theme) {
  const { desk, entry, name } = await approveVersion(page, go, mode, theme, 2);
  await summary(entry, "Revision history").click();
  await entry.getByText(/v1 · superseded/).waitFor();
  await summary(desk, "Check for superseded terminology").click();
  await desk.getByLabel("Text to check").fill("Use " + name + " in a graph.");
  await desk
    .getByText(
      "Replace " + name + " with " + name.replace("Slope", "Gradient") + ".",
      { exact: true },
    )
    .waitFor();
}
