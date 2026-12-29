// Use disposable, approved accounts from the loopback browser fixture.
// The caller owns the browser, isolated context and current account.
import assert from "node:assert/strict";
import { switchStudentWorkspace } from "./test-student-workspaces-browser.mjs";

const destinations = { student: 24, instructor: 14, admin: 16, parent: 9, center: 10 };
const desktop = { width: 1366, height: 880 };

// Run on a signed-in overview in either layout. Cross the breakpoint in
// both directions while keyboard focus is inside and outside navigation.
export async function testNavigationReflow(page) {
  assert.equal(new URL(page.url()).hostname, "127.0.0.1");
  const resize = width => page.setViewportSize({ width, height: 720 });
  const focused = id => page.waitForFunction(expected =>
    document.activeElement?.id === expected && document.activeElement.getClientRects().length > 0, id);
  const mobile = "workspace-mobile-toggle";
  const wide = "workspace-desktop-toggle";
  await resize(320);
  await page.locator("#" + mobile).press("Enter");
  await page.waitForFunction(() => document.activeElement?.closest('#workspace-navigation[role="dialog"]'));
  await resize(781);
  await focused(wide);
  assert.equal(await page.locator("#workspace-navigation").getAttribute("aria-modal"), null);
  assert.equal(await page.locator(".role-layout > .main").evaluate(el => el.inert), false);
  await resize(780);
  await focused(mobile);
  await resize(1024);
  await focused(wide);
  const trigger = page.locator(".command-trigger");
  await trigger.focus();
  await resize(320);
  assert.ok(await trigger.evaluate(el => el === document.activeElement));
}

async function checkQuickNavigation(page) {
  const trigger = page.locator(".command-trigger");
  const dialog = page.getByRole("dialog", { name: "Quick navigation" });
  const behavior = await page.evaluate(() => ({
    reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
    scroll: getComputedStyle(document.documentElement).scrollBehavior,
  }));
  if (behavior.reduced) assert.equal(behavior.scroll, "auto");
  await page.evaluate(() => window.scrollTo(0, 300));
  const scroll = await page.evaluate(() => scrollY);
  await page.keyboard.press("Control+k");
  const search = dialog.getByRole("searchbox");
  await search.waitFor();
  await page.waitForFunction(() => document.activeElement?.type === "search");
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).overflowY), "hidden");
  await search.press("ArrowDown");
  await search.fill("missing destination zzzz");
  await dialog.getByText("No matching pages", { exact: true }).last().waitFor();
  // Backward Tab wraps to the last action and stays inside the dialog.
  await search.press("Shift+Tab");
  const help = dialog.getByRole("button", { name: "Help & guides", exact: true });
  const reset = dialog.getByRole("button", { name: "Show all pages", exact: true });
  assert.ok(await help.evaluate(el => el === document.activeElement));
  await help.press("Shift+Tab");
  assert.ok(await reset.evaluate(el => el === document.activeElement));
  await reset.press("Shift+Tab");
  assert.equal(await dialog.getByRole("button", { name: "Close search" })
    .evaluate(el => el === document.activeElement), true);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await page.waitForFunction(() => document.activeElement?.classList.contains("command-trigger"));
  assert.equal(await page.evaluate(() => scrollY), scroll);
  await trigger.press("Enter");
  await dialog.locator(".command-result").first().waitFor();
  assert.equal(await search.inputValue(), "");
  const names = await dialog.locator(".command-result").allInnerTexts();
  await search.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  return names;
}

export async function testWorkspaceUI(page, role, mode, theme, inspect) {
  assert.equal(new URL(page.url()).hostname, "127.0.0.1");
  assert.ok(Object.hasOwn(destinations, role));
  assert.ok(["ai", "dynamic"].includes(mode));
  assert.ok(["light", "dark"].includes(theme));
  const layout = page.locator(".role-layout.role-" + role);
  const main = page.locator("#workspace-main-content");
  await page.setViewportSize(desktop);
  await layout.waitFor();
  if (role === "student") await switchStudentWorkspace(page, mode);
  else if (await layout.getAttribute("data-workspace-variant") !== mode) {
    await page.locator("#role-mode-choice").selectOption(mode);
    await page.locator(`[data-workspace-variant="${mode}"]`).waitFor();
  }
  const active = page.locator(`.role-layout[data-workspace-variant="${mode}"]`);
  await active.waitFor();
  if (await active.getAttribute("data-workspace-theme") !== theme) {
    await page.getByRole("button", { name: "Switch to " + theme + " mode", exact: true }).click();
  }
  await page.locator(`.role-layout[data-workspace-theme="${theme}"]`).waitFor();
  await page.reload();
  await active.waitFor();
  await page.locator(`.role-layout[data-workspace-theme="${theme}"]`).waitFor();
  await testNavigationReflow(page);
  const toggle = page.locator("#workspace-mobile-toggle");
  await toggle.press("Enter");
  const drawer = page.locator('#workspace-navigation[role="dialog"]');
  await drawer.waitFor();
  await page.waitForFunction(() => document.activeElement?.closest("#workspace-navigation"));
  await page.keyboard.press("Control+k");
  assert.equal(await page.locator(".command-dialog").count(), 0);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.activeElement?.id === "workspace-mobile-toggle");
  const names = await checkQuickNavigation(page);
  assert.equal(names.length, destinations[role]);
  await page.setViewportSize(desktop);
  const seen = new Set();
  for (const name of names) {
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog", { name: "Quick navigation" });
    await dialog.getByRole("searchbox").fill(name);
    await dialog.getByRole("button", { name, exact: true }).press("Enter");
    await dialog.waitFor({ state: "hidden" });
    await main.locator("h2:visible,h3:visible").first().waitFor();
    const id = await active.getAttribute("data-page");
    assert.equal(new URL(page.url()).searchParams.get("view") ?? "dashboard", id, name);
    assert.ok(!seen.has(id), "Duplicate destination " + id);
    seen.add(id);
    await inspect?.(page, id);
    for (const width of [320, 360, 390, 683, 768, 1024, 1920, desktop.width]) {
      await page.setViewportSize({ width, height: width === 683 ? desktop.height / 2 : desktop.height });
      const { overflow, mobile, wide } = await main.evaluate(el => ({
        overflow: Math.max(document.documentElement.scrollWidth - innerWidth, el.scrollWidth - el.clientWidth),
        mobile: !!document.getElementById("workspace-mobile-toggle")?.getClientRects().length,
        wide: !!document.getElementById("workspace-desktop-toggle")?.getClientRects().length,
      }));
      const screen = `${role} ${mode} ${theme} ${id} at ${width}px`;
      assert.ok(overflow <= 2, `${screen} overflows by ${overflow}px`);
      assert.equal(mobile, width <= 780, screen + " mobile navigation");
      assert.equal(wide, width > 780, screen + " desktop navigation");
    }
  }
  assert.ok(seen.has("help") && seen.has("settings") && seen.has("dashboard"));
  return [...seen];
}

// Start with a separate, empty disposable student. Do not reuse a learner's records.
export async function testScoreChart(page) {
  assert.equal(new URL(page.url()).hostname, "127.0.0.1");
  const layout = page.locator(".role-layout.role-student");
  await layout.waitFor();
  const profile = await page.request.get("/api/account/profile", { headers: { "x-sat-request": "1" } });
  assert.match((await profile.json()).user.email, /@example\.test$/);
  const workspace = await page.request.get("/api/workspace", { headers: { "x-sat-request": "1" } });
  assert.deepEqual((await workspace.json()).data.tests, []);
  for (const [mode, date, rw, math] of [
    ["ai", "02/29/2024", "580", "650"],
    ["dynamic", "03/01/2024", "610", "670"],
  ]) {
    await switchStudentWorkspace(page, mode);
    await page.goto("/?view=add-test");
    await page.locator("#test-date").fill(date);
    await page.locator("#rw-score").fill("199");
    await page.locator("#math-score").fill(math);
    const save = page.getByRole("button", { name: "Save test result" });
    await save.click();
    assert.equal(await page.locator("#rw-score").evaluate(input => input.validity.rangeUnderflow), true);
    assert.equal(await layout.getAttribute("data-page"), "add-test");
    await page.locator("#rw-score").fill(rw);
    const saved = page.waitForResponse(response =>
      new URL(response.url()).pathname === "/api/workspace" && response.request().method() === "PUT");
    await save.click();
    assert.ok((await saved).ok());
    await page.locator('.role-student[data-page="history"]').waitFor();
    await page.goto("/");
    const chart = page.locator(".score-chart");
    await chart.waitFor();
    const label = await chart.getByRole("img").getAttribute("aria-label");
    const first = mode === "ai";
    assert.ok(label.includes(first ? "Feb 29, 2024, 1230 total" : "Mar 1, 2024, 1280 total"), label);
    assert.equal(await chart.locator("circle").count(), first ? 3 : 6);
    await chart.locator("summary").press("Enter");
    const rows = chart.locator("tbody tr");
    assert.equal(await rows.count(), first ? 1 : 2);
    assert.match(await rows.last().innerText(), /Feb 29, 2024.*1230/);
    await page.goto("/?view=daily");
    await page.locator('.role-student[data-page="daily"]').waitFor();
  }
}

export async function testWeeklyAgenda(page) {
  assert.equal(new URL(page.url()).hostname, "127.0.0.1");
  const agenda = page.getByRole("region", { name: "Next seven days" });
  const days = agenda.getByRole("button", { name: /tasks complete/ });
  await days.first().waitFor();
  assert.equal(await days.count(), 7);
  for (const day of await days.all()) {
    const label = (await day.getAttribute("aria-label")).toLowerCase();
    // Grid rows create visual breaks without adding spaces to the text nodes.
    // Check both the visible mobile subset and the complete text alternative.
    for (const text of [await day.innerText(), await day.textContent()]) {
      assert.ok(label.startsWith(text.replace(/\s+/g, " ").trim().toLowerCase()),
        "The spoken name must include the weekday, progress and time");
    }
  }
  await days.nth(1).press("Enter");
  assert.equal(await days.nth(1).getAttribute("aria-pressed"), "true");
  await agenda.getByRole("button", { name: "Today", exact: true }).press("Enter");
  assert.equal(await days.first().getAttribute("aria-pressed"), "true");
}
