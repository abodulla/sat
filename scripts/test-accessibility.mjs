import { chromium } from "playwright";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import assert from "node:assert/strict";
import { publicPaths } from "./test-platform-pages-browser.mjs";

// Isolated integration fixture only. Record the rule IDs and selectors, never
// cookies, user text, answers or the DOM. Manual checks are still required.
export async function inspectAccessibility(base, sessions) {
  assert.equal(new URL(base).hostname, "127.0.0.1");
  const script = await readFile(
    new URL(import.meta.resolve("axe-core/axe.min.js")),
    "utf8",
  );
  const browser = await chromium.launch({ headless: true });
  const results = [];
  const options = {
    baseURL: base,
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
    locale: "en-US",
  };
  async function inspect(page, screen) {
    // Allow focus, transition and deferred renders to settle after navigation.
    await page.waitForTimeout(300);
    const checks = await page.evaluate(async () => {
      const { violations, incomplete, testEngine } = await window.axe.run(
        document,
        {
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
          },
        },
      );
      return {
        axe: testEngine.version,
        manualReview: incomplete.map((rule) => rule.id),
        violations: violations.map((rule) => ({
          id: rule.id,
          impact: rule.impact,
          targets: rule.nodes.map((node) => node.target),
        })),
      };
    });
    if (checks.violations.length) console.error(screen, checks.violations);
    results.push({ screen, ...checks });
  }
  try {
    const entry = await browser.newPage(options);
    assert.equal(publicPaths.length, 12);
    for (const pathname of [
      ...publicPaths,
      "/?entry=login",
      "/?entry=register",
    ]) {
      const response = await entry.goto(pathname);
      assert.equal(response?.ok(), true, pathname);
      await entry.evaluate(script);
      await inspect(entry, pathname);
      results.at(-1).loadMs = await entry.evaluate(() =>
        Math.round(performance.getEntriesByType("navigation")[0].loadEventEnd),
      );
    }
    await entry.context().close();
    const roles = { student: 23, teacher: 13, parent: 8, center: 9, admin: 15 };
    for (const theme of ["light", "dark"])
      for (const [role, expected] of Object.entries(roles)) {
        const page = await browser.newPage(options);
        const pair = sessions.get(role).split(";")[0];
        const separator = pair.indexOf("=");
        assert.ok(separator > 0);
        await page
          .context()
          .addCookies([
            {
              name: pair.slice(0, separator),
              value: pair.slice(separator + 1),
              url: base,
              httpOnly: true,
              sameSite: "Lax",
            },
          ]);
        page.setDefaultTimeout(15000);
        await page.goto("/");
        const layout = page.locator(".role-layout");
        await layout.waitFor();
        if ((await layout.getAttribute("data-workspace-theme")) !== theme)
          await page
            .getByRole("button", {
              name: "Switch to " + theme + " mode",
              exact: true,
            })
            .click();
        await page
          .locator(".role-layout[data-workspace-theme=" + theme + "]")
          .waitFor();
        const nav = page.locator(".nav-group-items .nav-btn");
        await nav.first().waitFor({ state: "attached" });
        assert.equal(await nav.count(), expected);
        await page.evaluate(script);
        for (let index = 0; index < expected; index++) {
          const dest = nav.nth(index);
          if (!(await dest.isVisible()))
            await dest.locator("../..").locator(".nav-group-toggle").click();
          await dest.click();
          await page.waitForFunction(
            (i) =>
              document
                .querySelectorAll(".nav-group-items .nav-btn")
                [i]?.getAttribute("aria-current") === "page",
            index,
          );
          await page
            .locator("#workspace-main-content")
            .locator("h2:visible,h3:visible")
            .first()
            .waitFor();
          const label = await dest.innerText();
          await inspect(page, [role, theme, label].join("/"));
          if (role === "student" && label === "Calendar") {
            const days = page.getByRole("button", {
              name: /^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day, /,
            });
            assert.ok((await days.count()) >= 28);
          }
        }
        console.log("Checked", theme, role, expected);
        await page.context().close();
      }
    assert.equal(results.length, 150);
    assert.equal(
      results.filter((item) => item.violations.length).length,
      0,
      "Automated accessibility violations",
    );
    console.log(
      "PASS: axe-core checked 14 entry points and 68 workspace entries in both themes.",
    );
  } finally {
    await browser.close();
    const directory = process.env.SAT_TEST_ARTIFACT_DIR;
    if (directory) {
      await mkdir(directory, { recursive: true });
      await writeFile(
        join(directory, "accessibility.json"),
        JSON.stringify(results, null, 2),
      );
    }
  }
}
