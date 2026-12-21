import assert from "node:assert/strict";

const button = (scope, name) =>
  scope.getByRole("button", { name, exact: true });
const exact = (scope, label) => scope.getByLabel(label, { exact: true });
const select = (scope, label) =>
  scope.getByRole("combobox", { name: label, exact: true });

export async function personal(page, go, role, mode, theme) {
  const shelf = page.locator("#personal-library");
  if (role !== "student" && role !== "instructor") {
    assert.equal(await shelf.count(), 0);
    const denied = await page.evaluate(async () => {
      const response = await fetch("/api/personal-library", {
        headers: { "x-sat-request": "1" },
      });
      return response.status;
    });
    assert.equal(denied, 403);
    return;
  }
  const suffix = [role, mode, theme].join(" ");
  const view = role === "student" ? "bookmarks" : "instructor-lessons";
  const title = "Angle proof " + suffix;
  const secret = "Personal cue " + suffix;
  const summary = (text) => shelf.locator("summary").filter({ hasText: text });
  const saved = () =>
    shelf.getByText("Saved privately.", { exact: true }).waitFor();
  let source;
  if (role === "student") {
    await go("concepts");
    await page.locator(".lesson-library__lesson button").first().click();
    const lesson = page.locator("#lesson-example");
    await button(lesson, "Save to Handbook").click();
    const editor = lesson.getByRole("group", { name: "Library editor" });
    source = await exact(editor, "Source link").inputValue();
    assert.match(source, /^\/\?view=concepts#lesson-/);
    assert.ok(
      await editor
        .getByRole("textbox", { name: "Worked example", exact: true })
        .inputValue(),
    );
    assert.ok(
      await editor
        .getByRole("textbox", { name: "Rule or note", exact: true })
        .inputValue(),
    );
    await exact(editor, "Entry title").fill("Lesson " + suffix);
    await editor.getByLabel(/Private notes/).fill(secret);
    await button(editor, "Save entry").click();
    await lesson.getByRole("link", { name: "Open library" }).waitFor();
  }
  await go(view);
  await shelf.waitFor();
  if (role === "student") {
    await summary("Lesson " + suffix).click();
    assert.equal(
      await shelf
        .getByRole("link", { name: "Open source in new tab" })
        .getAttribute("href"),
      source,
    );
    await exact(shelf, "Search library").fill(secret);
    assert.equal(await shelf.locator("summary").count(), 1);
    await exact(shelf, "Search library").fill("");
  }
  for (const kind of ["formula", "grammar"]) {
    const name = kind + " " + suffix;
    await button(shelf, "New " + kind + " entry").click();
    await exact(shelf, "Entry title").fill(name);
    await exact(shelf, "Category").fill("First examples");
    const formula = kind === "formula";
    const skill = formula ? "linear-one" : "boundaries";
    await select(shelf, "SAT skill").selectOption(skill);
    await exact(shelf, "Rule or note").fill(
      formula ? "Isolate the variable." : "Separate sentences with a period.",
    );
    await exact(shelf, "Worked example").fill(
      formula ? "x + 3 = 5 gives x = 2." : "They left. I stayed.",
    );
    await button(shelf, "Save entry").click();
    await saved();
    await select(shelf, "Filter by skill").selectOption(skill);
    await select(shelf, "Filter by category").selectOption("First examples");
    await exact(shelf, "Search library").fill(name);
    await summary(name).click();
    assert.equal(await shelf.locator("summary").count(), 1);
    await button(shelf, "Edit entry").click();
    await exact(shelf, "Entry title").fill(name + " final");
    await shelf.getByLabel(/Private notes/).fill(secret);
    await button(shelf, "Save entry").click();
    await summary(name + " final").waitFor();
  }

  await button(shelf, "New whiteboard").click();
  await exact(shelf, "Entry title").fill(title);
  await exact(shelf, "Question or prompt").fill("What is the missing angle?");
  await select(shelf, "Diagram").selectOption("Right triangle");
  await select(shelf, "Ink color").selectOption("Blue");
  await shelf.getByLabel(/Thickness/).press("ArrowRight");
  const sheet = shelf.getByRole("application", {
    name: "Whiteboard drawing area",
  });
  const marks = sheet.locator("[data-ink]");
  await sheet.click({ position: { x: 20, y: 40 } });
  assert.equal(
    await marks.locator("g").first().getAttribute("stroke-width"),
    "4",
  );
  assert.ok(
    await shelf.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    "Board controls fit this viewport.",
  );
  assert.equal(await marks.count(), 1);
  await button(shelf, "Rectangle").click();
  await sheet.press("Enter");
  await sheet.press("ArrowRight");
  await sheet.press("ArrowDown");
  await sheet.press("Enter");
  assert.equal(await marks.count(), 2);
  await button(shelf, "Undo").click();
  assert.equal(await marks.count(), 1);
  await button(shelf, "Redo").click();
  assert.equal(await marks.count(), 2);
  await button(shelf, "Eraser").click();
  await shelf.getByRole("button", { name: /Erase 1 · Blue Pen/ }).click();
  assert.equal(await marks.count(), 1);
  await button(shelf, "Text").click();
  await exact(shelf, "Math or text label").fill("x");
  await button(shelf, "²").click();
  await sheet.press("Enter");
  assert.equal(await marks.count(), 2);
  await button(shelf, "Clear annotations").click();
  assert.equal(await marks.count(), 0);
  await button(shelf, "Undo").click();
  await shelf.getByLabel(/Private notes/).fill(secret);
  await button(shelf, "Save board").click();
  await saved();
  await go(view);
  await summary(title).click();
  const reopened = shelf.locator("details[open]").first();
  assert.equal(await reopened.locator("[data-ink]").count(), 2);
  assert.equal(await reopened.locator("[data-ink] text").textContent(), "x²");
  assert.ok((await reopened.innerText()).includes(secret));
  await button(shelf, "Edit board").click();
  assert.equal(await select(shelf, "Diagram").inputValue(), "Right triangle");
  assert.equal(await marks.count(), 2);
  await exact(shelf, "Entry title").fill(title + " duplicate");
  await button(shelf, "Save as new copy").click();
  await summary(title + " duplicate").click();
  assert.equal(await summary(title).count(), 2);
  await button(shelf, "Delete entry").click();
  await button(shelf, "Confirm deletion").click();
  await shelf.getByText("Entry removed from your library.").waitFor();
  assert.equal(await summary(title).count(), 1);
  assert.equal(await summary("formula " + suffix + " final").count(), 1);
  assert.equal(await summary("grammar " + suffix + " final").count(), 1);
  assert.ok(
    await shelf.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    "Library fits this viewport.",
  );
}
