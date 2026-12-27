import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

export async function checkLayout(page, name, control) {
  const layout = page.locator(".role-layout");
  const mode = await layout.getAttribute("data-workspace-variant");
  const initial = await layout.getAttribute("data-workspace-theme");
  assert.ok(["light", "dark"].includes(initial));
  const original = page.viewportSize();
  const dir = process.env.SAT_TEST_ARTIFACT_DIR;
  if (dir) await mkdir(dir, { recursive: true });
  for (const theme of [initial === "light" ? "dark" : "light", initial]) {
    await page.setViewportSize(original);
    const toggle = page.getByRole("button", {
      name: "Switch to " + theme + " mode",
      exact: true,
    });
    await toggle.press("Enter");
    await page
      .locator('.role-layout[data-workspace-theme="' + theme + '"]')
      .waitFor();
    for (const [width, zoom = 100] of [
      [1920],
      [1366],
      [768],
      [390],
      [375],
      [320],
      [1366, 200],
    ]) {
      await page.setViewportSize({ width, height: 880 });
      await page.evaluate((zoom) => {
        document.body.style.zoom = zoom === 100 ? "" : zoom + "%";
      }, zoom);
      await control.waitFor();
      await control.focus();
      await control.scrollIntoViewIfNeeded();
      const tag = [mode, name, theme, width, zoom].join("-");
      const issues = await control.evaluate(async (el) => {
        await document.fonts.ready;
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        const problems = [];
        if (document.activeElement !== el) problems.push("Focus lost");
        if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
          problems.push("Motion enabled");
        if (document.documentElement.scrollWidth > innerWidth + 2)
          problems.push("Page overflows");
        const recovery = document.querySelector('[data-page="admin-backups"]');
        if (recovery) {
          const metrics = recovery.querySelector(".role-operation-metrics");
          if (metrics && metrics.scrollWidth > metrics.clientWidth + 2)
            problems.push("Backup metrics overflow their card");
          const bar = recovery.querySelector(".topbar");
          const title = bar?.querySelector("h1")?.getBoundingClientRect();
          if (bar && title) {
            const bounds = bar.getBoundingClientRect();
            if (title.top < bounds.top - 2 || title.bottom > bounds.bottom + 2)
              problems.push("Backup title overlaps the page");
          }
        }
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.left < -2 || rect.right > innerWidth + 2)
          problems.push("Control clipped: " + rect.left + " to " + rect.right);
        return problems;
      });
      if (dir && (width === 320 || zoom === 200 || issues.length))
        await page.screenshot({
          path: join(dir, tag + ".png"),
          animations: "disabled",
        });
      assert.deepEqual(issues, [], tag);
    }
    await page.evaluate(() => {
      document.body.style.zoom = "";
    });
  }
  await page.setViewportSize(original);
  console.log(
    "PASS Chromium",
    mode,
    name,
    "light/dark 320–1920, focus, reduced motion, zoom",
  );
}

export async function checkHelp({ open, call }) {
  // Compare the visible feed with the authorized projection for each audience.
  for (const user of ["center", "student"]) {
    const { updates, notices } = await call(user, "/api/service-status");
    assert.equal(notices.length, user === "center" ? 1 : 0);
    const help = await open(user, "help");
    const panel = help.getByRole("region", {
      name: "Service status",
      exact: true,
    });
    const messages = [...updates, ...notices].map((row) => row.message);
    await panel.getByText(messages[0], { exact: true }).first().waitFor();
    assert.deepEqual(await panel.locator("li p").allTextContents(), messages);
  }
  const feed = await call("admin", "/api/service-status");
  const page = await open("admin", "help");
  const region = page.getByRole("region", {
    name: "Service status",
    exact: true,
  });
  const refresh = region.getByRole("button", { name: "Refresh status" });
  const expected = [...feed.updates, ...feed.notices].map((row) => row.message);
  assert.ok(expected.length, "Exercise a published update in Help");
  await region.getByText(expected[0], { exact: true }).first().waitFor();
  assert.equal(await region.count(), 1);
  assert.deepEqual(await region.locator("li p").allTextContents(), expected);
  await page.route(
    "**/api/service-status",
    (route) =>
      route.fulfill({ status: 403, json: { error: "Access changed." } }),
    { times: 1 },
  );
  await refresh.press("Enter");
  await region.getByText("Access changed.").waitFor();
  assert.equal(await region.locator("li").count(), 0);
  await region
    .getByRole("button", { name: "Retry service status" })
    .press("Enter");
  await region.getByText(expected[0], { exact: true }).first().waitFor();
  await checkLayout(page, "status-help", refresh);
}
