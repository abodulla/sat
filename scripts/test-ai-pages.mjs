import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import {
  availableWorkspaceModes,
  dynamicWorkspaceEnabled,
} from "../lib/domain/workspace-experience.ts";
import {
  HELP_NAVIGATION,
  navigationForRole,
} from "../features/studio/navigation.ts";
import { switchStudentWorkspace } from "./test-student-workspaces-browser.mjs";

import { inspectLayout, testNavigationReflow } from "./test-workspace-ui.mjs";
import { checkNamedDestination } from "./test-forced-colors-ui.mjs";

const widths = [1440, 1366, 1920, 1024, 820, 768, 683, 320, 360, 390];
const sample = {
  student: "practice",
  instructor: "instructor-gradebook",
  parent: "parent-progress",
  center: "center-calendar",
  admin: "admin-users",
};
const roles = Object.keys(sample);

// This hook is only called from the isolated, populated overview fixture.
export async function verifyPages(openSession, folder) {
  assert.ok(
    folder,
    "Set SAT_TEST_ARTIFACT_DIR to a folder outside the source tree",
  );
  const target = process.env.SAT_CAPTURE_LAYOUT;
  assert.ok(
    !target || availableWorkspaceModes.includes(target),
    "Requested layout is unavailable in this build",
  );
  const modes = target ? [target] : availableWorkspaceModes;
  await mkdir(folder, { recursive: true });
  const browser = await chromium.launch();
  const results = [],
    errors = [],
    network = [];
  async function check(role) {
    const context = await openSession(browser, role);
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    page.on("close", () => console.log("Last page", screen));
    let screen = role;
    page.on("pageerror", (err) => errors.push([screen, err.name]));
    page.on("console", (m) => {
      if (m.type() === "error")
        errors.push([
          screen,
          m
            .text()
            .slice(0, 90)
            .replace(/https?:\S+/g, "[URL]"),
        ]);
    });
    page.on("response", (r) => {
      if (r.status() >= 400)
        network.push([
          screen,
          new URL(r.url()).pathname.split("/").slice(0, 3).join("/"),
          r.status(),
        ]);
    });
    page.on("requestfailed", (r) => {
      if (!r.failure()?.errorText.includes("ERR_ABORTED"))
        network.push([screen, r.resourceType(), r.failure()?.errorText]);
    });
    await page.goto("/?view=dashboard");
    assert.equal(new URL(page.url()).hostname, "127.0.0.1");
    const root = page.locator(".role-layout.role-" + role);
    await root.waitFor();
    if (!dynamicWorkspaceEnabled) {
      assert.equal(await root.getAttribute("data-workspace-variant"), "ai");
      assert.equal(
        await root
          .locator("#role-mode-choice, #workspace-experience-switch")
          .count(),
        0,
      );
      if (role === "student") {
        await page.goto("/?view=settings");
        await page.reload();
        await page
          .locator(
            '.role-student[data-page="settings"][data-workspace-variant="ai"]',
          )
          .waitFor();
        assert.equal(
          await page.locator("#student-workspace-setting").count(),
          0,
        );
        await page.goto("/?view=dashboard");
        await root.waitFor();
      }
    } else if (role === "student" && modes.includes("ai")) {
      await switchStudentWorkspace(page, "dynamic");
      await page.goto("/?view=settings");
      const settings = page.getByRole("region", {
        name: "Student workspace",
        exact: true,
      });
      await settings.getByText("AI Workspace", { exact: true }).click();
      await settings
        .getByRole("button", { name: "Apply workspace design", exact: true })
        .click();
      const applied = page.locator(
        '.role-student[data-workspace-variant="ai"][data-page="settings"]',
      );
      await applied.waitFor();
      await page.reload();
      await applied.waitFor();
      console.log(
        "PASS AI layout applied from settings and persisted across reload",
      );
      await page.goto("/?view=dashboard");
      await root.waitFor();
    }
    const pages = [
      ...navigationForRole(role).flatMap((g) => g.items),
      HELP_NAVIGATION,
    ];
    if (role === "student") pages.push({ id: "daily" }, { id: "add-test" });
    const main = page.locator("#workspace-main-content");
    const viewport = (width) =>
      page.setViewportSize({
        width,
        height:
          width === 1366
            ? 768
            : width === 1440
              ? 960
              : width === 683
                ? 440
                : width === 320
                  ? 740
                  : width === 390
                    ? 844
                    : width === 820
                      ? 1024
                      : 900,
      });
    for (const mode of modes) {
      await viewport(1440);
      if (role === "student") await switchStudentWorkspace(page, mode);
      else if ((await root.getAttribute("data-workspace-variant")) !== mode)
        await page.locator("#role-mode-choice").selectOption(mode);
      await page.locator(`[data-workspace-variant="${mode}"]`).waitFor();
      await testNavigationReflow(page);
      for (const theme of ["light", "dark"]) {
        await viewport(1440);
        if ((await root.getAttribute("data-workspace-theme")) !== theme)
          await page
            .getByRole("button", {
              name: "Switch to " + theme + " mode",
              exact: true,
            })
            .click();
        await page.locator(`[data-workspace-theme="${theme}"]`).waitFor();
        for (const { id, label } of pages) {
          try {
            const representative = id === "dashboard" || id === sample[role];
            screen = [role, mode, theme, id].join("-");
            await viewport(1440);
            if (!label) await page.goto("/?view=" + id);
            else {
              await page.keyboard.press("Control+k");
              const dialog = page.getByRole("dialog", {
                name: "Quick navigation",
              });
              await dialog.getByRole("searchbox").fill(label);
              await dialog
                .getByRole("button", { name: label, exact: true })
                .press("Enter");
              await dialog.waitFor({ state: "hidden" });
            }
            await page
              .locator(
                `.role-layout[data-page="${id}"][data-workspace-variant="${mode}"][data-workspace-theme="${theme}"]`,
              )
              .waitFor();
            await checkNamedDestination(page);
            await main
              .locator("h2:visible,h3:visible")
              .filter({ hasNotText: "Studio Assistant" })
              .first()
              .waitFor();
            await page
              .waitForFunction(
                () =>
                  !document.querySelector(
                    ".content .studio-status--loading,.content [aria-busy=true]",
                  ) &&
                  ![
                    ...document.querySelectorAll(".content [role=status]"),
                  ].some(
                    (el) =>
                      el.clientWidth &&
                      /^(Loading|Checking|Refreshing|Updating) .*(…|\.\.\.)$/.test(
                        el.textContent.trim(),
                      ),
                  ),
                null,
                { timeout: 8000 },
              )
              .catch(() => console.warn("Pending status at capture", screen));
            await page.evaluate(async () => {
              await document.fonts.ready;
              window.scrollTo(0, 0);
            });
            const snap = async (name, fullPage = false) =>
              page.screenshot({
                fullPage,
                mask: [
                  page.locator(".room-invite strong,input[type=password]"),
                ],
                path: join(folder, name + ".jpg"),
                type: "jpeg",
                quality: 87,
                animations: "disabled",
                caret: "hide",
              });
            if (mode === "ai" && id === sample[role]) {
              const panel = main.locator(".ov-helper aside");
              await panel
                .getByRole("button", { name: "Close assistant" })
                .press("Enter");
              await panel.waitFor({ state: "hidden" });
              await page.waitForFunction(() =>
                document.activeElement?.classList.contains("ov-toggle"),
              );
              await page.keyboard.press("Enter");
              await panel.waitFor();
              await page.waitForFunction(
                () => document.activeElement?.id === "overview-assistant",
              );
              await main.focus();
            }
            for (const width of widths) {
              await viewport(width);
              if (
                (mode === "ai" || representative) &&
                (width === 1440 ||
                  width === 390 ||
                  (width === 820 && representative))
              ) {
                await page.evaluate(
                  () =>
                    new Promise((r) =>
                      requestAnimationFrame(() =>
                        requestAnimationFrame(() => r()),
                      ),
                    ),
                );
                await snap(screen + "-" + width);
                if (
                  width === 1440 &&
                  mode === "ai" &&
                  (representative ||
                    [
                      "history",
                      "plan",
                      "admin-users",
                      "settings",
                      "instructor-question-bank",
                      "parent-assignments",
                      "center-reports",
                    ].includes(id))
                )
                  await snap(screen + "-full", true);
              }
              const issues = await main.evaluate(inspectLayout, {
                role,
                mode,
                theme,
                id,
                width,
              });
              if (issues.length) console.warn(screen, width, issues);
              const layout = await main.evaluate((el) => {
                const shell = el.closest(".role-layout");
                const visible = (node) =>
                  node.getClientRects().length > 0 &&
                  getComputedStyle(node).visibility !== "hidden";
                const buttons = [
                  ...el.querySelectorAll("button:not([hidden])"),
                ].filter(visible);
                const bad = buttons.filter((b) => {
                  const box = b.getBoundingClientRect();
                  return (
                    !b.closest("dialog,[role=dialog]") &&
                    (box.left < -2 || box.right > innerWidth + 2) &&
                    !b.closest("table,[role=region],[role=tablist]") &&
                    !getComputedStyle(b).clipPath.includes("inset")
                  );
                });
                return {
                  overflow: Math.max(
                    0,
                    document.documentElement.scrollWidth - innerWidth,
                    el.scrollWidth - el.clientWidth,
                  ),
                  outside: bad.map((b) => b.className).slice(0, 4),
                  assistant: !!el.querySelector(".ov-helper"),
                  panel: !!el.querySelector(".ov-helper aside")?.clientWidth,
                  rail: shell.querySelector(".sidebar")?.clientWidth,
                  content: el.clientWidth,
                  headings: el.querySelectorAll("h2,h3").length,
                };
              });
              results.push({ role, mode, theme, id, width, issues, ...layout });
            }
            if (mode === "ai" && id === sample[role]) {
              const trigger = main.getByRole("button", {
                name: "Studio Assistant",
                exact: true,
              });
              await trigger.press("Enter");
              const panel = main.getByRole("complementary", {
                name: "Studio Assistant",
              });
              await panel.waitFor();
              await panel.locator(".ov-prompts button").first().press("Enter");
              await panel.locator(".ov-answer p").first().waitFor();
              await snap(screen + "-assistant");
              await page.keyboard.press("Escape");
              await page.waitForFunction(() =>
                document.activeElement?.classList.contains("ov-toggle"),
              );
            }
          } catch (error) {
            console.error("Failed", screen, error.message.slice(0, 220));
            errors.push([screen, error.name]);
            await page.goto("/?view=dashboard");
            await root.waitFor();
          }
        }
        console.log("Checked", role, mode, theme);
        await writeFile(
          join(folder, role + ".json"),
          JSON.stringify(results.filter((r) => r.role === role)),
        );
      }
    }
    await context.close();
  }
  try {
    for (let i = 0; i < roles.length; i += 2)
      await Promise.all(roles.slice(i, i + 2).map(check));
  } finally {
    await writeFile(
      join(folder, "report.json"),
      JSON.stringify({ results, errors, network }),
    );
    await browser.close();
  }
  assert.deepEqual(
    results.filter(
      (r) => r.issues.length || r.overflow > 2 || !r.content || !r.headings,
    ),
    [],
  );
  assert.ok(results.every((r) => r.mode !== "dynamic" || !r.assistant));
  assert.ok(
    results.every(
      (r) =>
        r.mode !== "ai" || r.assistant === !["tutor", "agent"].includes(r.id),
    ),
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(network, []);
  console.log("PASS", results.length, "layouts for", modes.join(" and "));
}
