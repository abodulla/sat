import assert from "node:assert/strict";
import { dynamicWorkspaceEnabled } from "../lib/domain/workspace-experience.ts";
import { join } from "node:path";
import { chromium } from "playwright";

async function verifyManualPlanning(page, mode, reason, title) {
  await page.goto("/?view=plan");
  await page.locator(`[data-workspace-variant="${mode}"]`).waitFor();
  await page.getByText(reason).waitFor({ timeout: 12000 });
  assert.ok(await page.getByRole("button", { name: "Generate my plan" }).isDisabled());
  const add = page.getByRole("button", { name: "Add study task" });
  assert.ok(await add.isEnabled());
  await page.getByLabel("New study task", { exact: true }).fill(title);
  const saved = page.waitForResponse(response =>
    new URL(response.url()).pathname === "/api/workspace" && response.request().method() === "PUT");
  await add.click();
  assert.equal((await saved).status(), 200);
  await page.reload();
  await page.getByLabel("Study task filter").selectOption("all");
  await page.getByText(title, { exact: true }).waitFor({ timeout: 12000 });
}

export async function verifyExhaustedPlanner(base, learnerCookie) {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ baseURL: base, viewport: { width: 390, height: 850 } });
    const [name, value] = learnerCookie.split("=");
    await context.addCookies([{ name, value, url: base, httpOnly: true, sameSite: "Lax" }]);
    await verifyManualPlanning(await context.newPage(), "ai", /used your adaptive planning allowance/, "Manual algebra review after quota");
    console.log("PASS: Studio AI shows exhausted planning allowance and keeps manual tasks available.");
  } finally {
    await browser.close();
  }
}

export async function verifyCommercialBrowser({
  base,
  adminCookie,
  learnerCookie,
  learnerEmail,
}) {
  const browser = await chromium.launch({ headless: true });
  const issues = [];
  async function open(view, cookie, viewport) {
    const context = await browser.newContext({ baseURL: base, viewport });
    const [name, value] = cookie.split("=");
    await context.addCookies([
      { name, value, url: base, httpOnly: true, sameSite: "Lax" },
    ]);
    const page = await context.newPage();
    page.on("pageerror", (error) => issues.push(error.message));
    await page.goto("/?view=" + view);
    return page;
  }
  try {
    const restricted = await open("settings", learnerCookie, {
      width: 1200,
      height: 900,
    });
    const mode = dynamicWorkspaceEnabled ? "dynamic" : "ai";
    await restricted.locator(`[data-workspace-variant="${mode}"]`).waitFor();
    const appearance = restricted.getByRole("region", {
      name: "Workspace appearance",
      exact: true,
    });
    const accent = appearance.getByRole("combobox", {
      name: "Accent theme",
      exact: true,
    });
    await accent.waitFor();
    assert.equal(await accent.isDisabled(), true);
    assert.equal(await accent.inputValue(), "default");
    assert.equal(
      await appearance
        .getByRole("combobox", { name: "Button shape", exact: true })
        .isEnabled(),
      true,
    );
    await restricted.goto("/?view=vocabulary");
    await restricted
      .getByText("Vocabulary and resources is unavailable for this account.", {
        exact: true,
      })
      .waitFor();
    assert.equal(
      await restricted.getByRole("button", { name: "Make a card" }).count(),
      0,
    );
    await verifyManualPlanning(restricted, mode, /Your plan doesn’t include adaptive planning/, "Manual geometry review without adaptive access");
    await restricted.context().close();
    const admin = await open("admin-billing", adminCookie, {
      width: 1200,
      height: 900,
    });
    const matrix = admin.getByRole("region", { name: "Feature entitlements" });
    await matrix.getByRole("table", { name: "Features by plan" }).waitFor();
    await matrix.getByRole("button", { name: "Create a plan" }).click();
    await matrix
      .getByLabel("Plan ID", { exact: true })
      .fill("browser-entitlements");
    await matrix
      .getByLabel("Plan name", { exact: true })
      .fill("Browser entitlement pass");
    await matrix
      .getByLabel("Description", { exact: true })
      .fill("Isolated UI verification");
    await matrix.getByLabel("Duration in days").fill("14");
    await matrix.getByLabel("Available for new assignments").check();
    await matrix
      .getByLabel("AI tutoring access", { exact: true })
      .selectOption("true");
    await matrix.getByLabel("AI tutoring limit", { exact: true }).fill("3");
    await matrix
      .getByLabel("AI tutoring usage window", { exact: true })
      .selectOption("assignment");
    await matrix
      .getByLabel("Reason for this change")
      .fill("Browser verification");
    await matrix.getByRole("button", { name: "Publish plan version" }).click();
    await matrix
      .getByRole("button", { name: /Browser entitlement pass/ })
      .waitFor();
    const account = matrix.getByRole("region", {
      name: "Account plan assignments",
    });
    await account.getByLabel("Account email or ID").fill(learnerEmail);
    await account.getByRole("button", { name: "Open account" }).click();
    await account
      .getByLabel("Eligible plan")
      .selectOption("browser-entitlements");
    await account
      .getByLabel("Reason for assignment or grant changes")
      .fill("Browser assignment");
    await account.getByRole("button", { name: "Replace current plan" }).click();
    await account
      .getByText("Account access updated.", { exact: true })
      .waitFor();

    const learner = await open("billing", learnerCookie, {
      width: 390,
      height: 844,
    });
    await learner
      .locator('[data-workspace-variant="ai"][data-appearance-accent="custom"]')
      .waitFor();
    const mine = learner.getByRole("region", { name: "My Plan" });
    await mine
      .locator("header strong")
      .filter({ hasText: /^Browser entitlement pass$/ })
      .waitFor();
    const benefits = mine.getByRole("tab", { name: "Benefits & usage" });
    const compare = mine.getByRole("tab", { name: "Compare plans" });
    const history = mine.getByRole("tab", { name: "Plan history" });
    assert.equal(await benefits.getAttribute("aria-selected"), "true");
    await mine.getByText("3 of 3 remaining", { exact: true }).waitFor();
    const allowance = mine.getByRole("progressbar", {
      name: "AI tutoring remaining",
    });
    assert.equal(await allowance.getAttribute("value"), "3");
    const hourly = mine.getByRole("region", { name: "Hourly AI limits" });
    await hourly.getByText("Live AI Tutor", { exact: true }).waitFor();
    await hourly.getByText("AI Study Agent", { exact: true }).waitFor();
    await hourly.getByText("Interactive AI lessons", { exact: true }).waitFor();
    if (process.env.SAT_TEST_ARTIFACT_DIR) {
      await learner.screenshot({
        path: join(
          process.env.SAT_TEST_ARTIFACT_DIR,
          "my-plan-mobile-allowance.png",
        ),
        fullPage: true,
        animations: "disabled",
      });
    }
    await benefits.press("ArrowRight");
    assert.equal(await compare.getAttribute("aria-selected"), "true");
    await mine
      .getByLabel("Plan to review")
      .selectOption("browser-entitlements");
    await mine.getByText("Isolated UI verification", { exact: true }).waitFor();
    await mine.getByRole("cell", { name: "3 / pass" }).first().waitFor();
    await history.click();
    const previous = mine
      .getByRole("listitem")
      .filter({ hasText: "Isolated Student Plan" });
    await previous.getByText("ended", { exact: true }).first().waitFor();
    await history.press("Home");
    await mine.getByRole("button", { name: "Refresh plan" }).click();
    await allowance.waitFor();
    assert.equal(await benefits.getAttribute("aria-selected"), "true");
    const fits = await learner.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 2,
    );
    assert.equal(fits, true, "My Plan should fit a 390px viewport");
    assert.deepEqual(issues, []);
    console.log(
      "PASS: Chromium plan matrix, manual replacement, remaining allowance and mobile My Plan history.",
    );
  } finally {
    await browser.close();
  }
}
