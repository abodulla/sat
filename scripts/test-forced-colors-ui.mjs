// Playwright checks for a disposable loopback fixture with forcedColors: "active".
import assert from "node:assert/strict";

async function checkPalette(page) {
  assert.equal(new URL(page.url()).hostname, "127.0.0.1");
  assert.ok(await page.evaluate(() => matchMedia("(forced-colors: active)").matches));
}

async function outlined(control) {
  const visible = await control.evaluate(el => {
    const style = getComputedStyle(el);
    return el.getClientRects().length && style.outlineStyle !== "none" && parseFloat(style.outlineWidth) >= 2;
  });
  assert.ok(visible, "Expected a visible outline on " + control);
}

// Use on a desktop overview before opening the mobile drawer.
export async function testForcedNavigation(page) {
  await checkPalette(page);
  const nav = page.locator("#workspace-navigation");
  await outlined(nav.locator('[aria-current="page"]:visible').first());
  const activeTab = nav.getByRole("tab", { selected: true });
  if (await nav.getByRole("tablist").count()) await outlined(activeTab);

  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Quick navigation" });
  const search = dialog.getByRole("searchbox", { name: "Search SAT Studio pages" });
  await page.waitForFunction(() => document.activeElement?.type === "search");
  await outlined(search);
  const description = await search.getAttribute("aria-describedby");
  assert.ok(description);
  const instructions = page.locator("#" + description);
  assert.match(await instructions.textContent(), /Up and Down.*Enter.*Escape/);
  const status = dialog.getByRole("status");
  assert.notEqual(await status.getAttribute("id"), description, "Avoid announcing changes twice");
  assert.equal(await status.textContent(), "", "Opening the dialog must not repeat the first page");
  const results = dialog.locator(".command-result");
  assert.ok((await instructions.textContent()).includes((await results.first().innerText()).trim()));
  await search.press("ArrowDown");
  const second = results.nth(1);
  await outlined(second);
  assert.equal(await status.textContent(), (await second.innerText()).trim() + ", 2 of " + await results.count());
  await search.press("ArrowUp");
  assert.ok((await status.textContent()).includes("1 of " + await results.count()));
  await search.press("ArrowDown");
  await search.press("Enter");
  await page.waitForFunction(() => document.activeElement?.id === "workspace-main-content");
  await checkNamedDestination(page);
}

export async function testForcedDrawer(page) {
  await checkPalette(page);
  const viewport = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 720 });
  const toggle = page.locator("#workspace-mobile-toggle");
  await toggle.press("Enter");
  const drawer = page.getByRole("dialog", { name: "Workspace navigation" });
  await drawer.waitFor();
  const opaque = await drawer.evaluate(el => {
    const style = getComputedStyle(el);
    return style.opacity === "1" && /^rgb\(/.test(style.backgroundColor);
  });
  assert.ok(opaque, "The page behind the navigation drawer must not show through");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.activeElement?.id === "workspace-mobile-toggle");
  await page.setViewportSize(viewport);
}

export async function testGuideAnnouncements(page) {
  assert.equal(new URL(page.url()).hostname, "127.0.0.1");
  const search = page.getByRole("searchbox", { name: "Search guides" });
  await search.fill("exam history");
  const instructions = await search.getAttribute("aria-describedby");
  assert.ok(instructions);
  assert.match(await page.locator("#" + instructions).textContent(), /Enter.*Escape/);
  const status = page.locator(".help-center__feedback");
  assert.equal(await status.getAttribute("role"), "status");
  assert.notEqual(await status.getAttribute("id"), instructions);
  assert.match(await status.innerText(), /guides? found/);
  await search.press("Enter");
  assert.ok(await page.evaluate(() => document.activeElement?.matches(".help-center summary")));
}

export async function checkNamedDestination(page) {
  const title = await page.getByRole("heading", { level: 1 }).first().innerText();
  assert.ok(title.trim());
  assert.equal(await page.getByRole("main", { name: title, exact: true }).count(), 1, title);
}

export async function testForcedPreview(page) {
  await checkPalette(page);
  const tools = page.getByRole("group", { name: "Study preview tools" });
  await tools.getByRole("button", { name: "Exam" }).press("Enter");
  await page.keyboard.press("Tab");
  await outlined(tools.getByRole("button", { name: "Exam", pressed: true }));
}

// Call on the overview and on Score Progress with Sections selected, after
// recording at least two tests. A readable data table must remain available.
export async function testForcedChart(page, sections = false) {
  await checkPalette(page);
  if (!sections) await page.locator(".student-insights > summary").press("Enter");
  const chart = page.locator(sections ? ".analytics-trend" : ".score-chart");
  await chart.getByRole("img", { name: /score/i }).waitFor();
  const patterns = await chart.locator("g[data-series] polyline").evaluateAll(lines =>
    lines.map(line => getComputedStyle(line).strokeDasharray));
  const styles = await chart.locator("span[data-series] > [aria-hidden]").evaluateAll(keys =>
    keys.map(key => getComputedStyle(key).borderTopStyle));
  assert.deepEqual(styles, sections ? ["dashed", "dotted"] : ["solid", "dashed", "dotted"]);
  assert.equal(new Set(patterns).size, styles.length);
  await chart.locator("summary").press("Enter");
  assert.ok(await chart.getByRole("table").isVisible());
}
