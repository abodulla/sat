import assert from "node:assert/strict";
import { chromium } from "playwright";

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
    await restricted.locator('[data-workspace-variant="dynamic"]').waitFor();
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
      .locator("strong")
      .filter({ hasText: /^Browser entitlement pass$/ })
      .waitFor();
    await mine
      .getByText("Current benefits and remaining usage", { exact: true })
      .click();
    await mine.getByText("3 of 3 remaining", { exact: true }).waitFor();
    await mine.getByText("Plan history", { exact: true }).click();
    await mine
      .getByText(/Isolated Student Plan · ended/)
      .first()
      .waitFor();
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
