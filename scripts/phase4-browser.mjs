import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

// Each workflow uses fresh sessions with the actual saved workspace preference.
export async function exercise(ctx, scenario) {
  const { base, mode, cookieJars } = ctx;
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.SAT_TEST_CHROMIUM || undefined,
  });
  const pages = [],
    errors = [];
  const open = async (user, view, withDesk = false) => {
    const page = await browser.newPage({
      baseURL: base,
      timezoneId: user === "peer" ? "America/New_York" : "Africa/Cairo",
      locale: "en-US",
      viewport: { width: 1366, height: 880 },
      reducedMotion: "reduce",
    });
    pages.push(page);
    page.setDefaultTimeout(10000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (d) => d.accept());
    await page.context().addCookies([
      {
        name: "sat_session_next",
        value: cookieJars.get(user).split("=")[1],
        url: base,
      },
    ]);
    await page.goto("/?view=" + view, { waitUntil: "domcontentloaded" });
    await page
      .locator(
        '.role-layout[data-workspace-variant="' +
          mode +
          '"][data-page="' +
          view +
          '"]',
      )
      .waitFor();
    if (withDesk) await openDesk(page);
    return page;
  };
  try {
    await scenario({ ...ctx, open });
    assert.deepEqual(errors, []);
    console.log("PASS Chromium", mode, scenario.name);
  } catch (error) {
    console.error("Phase 4", mode, scenario.name, errors);
    for (const [i, page] of pages.entries()) {
      if (!page.isClosed())
        await capture(page, mode + "-" + scenario.name + "-" + i + "-error");
    }
    throw error;
  } finally {
    await browser.close();
  }
}

export async function openDesk(page) {
  const desk = page.locator(".lesson-desk").first();
  await desk.locator("summary").first().press("Enter");
  await desk
    .getByRole("combobox", { name: "Classroom", exact: true })
    .selectOption({ label: "Phase Four Algebra" });
  await desk.getByRole("heading", { name: /Phase Four Algebra/ }).waitFor();
  return desk;
}

export async function capture(page, name) {
  const dir = process.env.SAT_TEST_ARTIFACT_DIR;
  if (!dir) return;
  await mkdir(dir, { recursive: true });
  await page
    .screenshot({
      path: join(dir, "phase4-" + name + ".png"),
      animations: "disabled",
      timeout: 5000,
    })
    .catch(() => {});
}
