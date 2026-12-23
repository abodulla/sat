import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";

export async function runBillingBrowser({
  base,
  studentCookie,
  parentCookie,
  adminCookie,
  paymob,
  studentEmail,
  parentName,
}) {
  const browser = await chromium.launch({ headless: true });
  const contexts = [];
  const issues = [];
  const artifacts = process.env.SAT_TEST_ARTIFACT_DIR;
  if (artifacts) await mkdir(artifacts, { recursive: true });
  async function open(cookie, destination) {
    const context = await browser.newContext({
      baseURL: base,
      viewport: { width: 1440, height: 1000 },
    });
    contexts.push(context);
    const [name, value] = cookie.split(";")[0].split("=");
    await context.addCookies([
      { name, value, url: base, httpOnly: true, sameSite: "Lax" },
    ]);
    const page = await context.newPage();
    page.on("pageerror", (error) => issues.push(error.message));
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("button", { name: destination, exact: true })
      .waitFor();
    return page;
  }
  async function navigate(page, destination) {
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    const personal = nav.getByRole("button", { name: "PERSONAL", exact: true });
    if (
      (await personal.count()) &&
      (await personal.getAttribute("aria-expanded")) === "false"
    )
      await personal.click();
    await nav.getByRole("button", { name: destination, exact: true }).click();
  }
  async function capture(page, name) {
    if (artifacts) {
      await page.evaluate(() => {
        if (document.activeElement instanceof HTMLElement)
          document.activeElement.blur();
        window.scrollTo({ top: 0, behavior: "instant" });
      });
      await page.screenshot({
        path: join(artifacts, name + ".png"),
        fullPage: true,
        animations: "disabled",
      });
    }
  }
  async function checkMobile(page, name) {
    await page.setViewportSize({ width: 390, height: 844 });
    if (await page.locator("#workspace-navigation.open").count())
      await page
        .getByRole("button", { name: "Close menu", exact: true })
        .click();
    await page.waitForFunction(() => {
      const sidebar = document.querySelector("#workspace-navigation");
      return !sidebar || sidebar.getBoundingClientRect().right <= 0;
    });
    const widths = await page.evaluate(() => ({
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
    }));
    assert.ok(
      widths.document <= widths.viewport + 2,
      `${name} must fit a 390px screen: ${JSON.stringify(widths)}`,
    );
    await capture(page, name + "-mobile");
    await page.setViewportSize({ width: 1440, height: 1000 });
  }
  try {
    const admin = await open(adminCookie, "User Management");
    await navigate(admin, "Billing & Plans");
    await admin
      .getByRole("heading", { name: "Billing & plans", exact: true })
      .waitFor();
    await admin
      .getByLabel("Plan ID", { exact: true })
      .fill("browser-checkout-pass");
    await admin
      .getByLabel("Plan name", { exact: true })
      .fill("Browser Review Pass");
    await admin
      .getByLabel("Description", { exact: true })
      .fill("Isolated browser checkout fixture");
    await admin
      .getByLabel("Total price in EGP", { exact: true })
      .fill("123.45");
    await admin.getByLabel("Duration in days", { exact: true }).fill("14");
    await admin
      .getByLabel("Included benefits, one per line")
      .fill("Browser fixture benefit");
    await admin
      .getByRole("checkbox", { name: "Make this plan available for purchase" })
      .check();
    await admin.getByRole("button", { name: "Save plan", exact: true }).click();
    await admin
      .getByRole("button", { name: "Edit Browser Review Pass" })
      .waitFor();
    await capture(admin, "admin-billing-desktop");
    await checkMobile(admin, "admin-billing");

    const student = await open(studentCookie, "My Classrooms");
    await navigate(student, "Plans & Billing");
    await student
      .getByRole("heading", { name: "Plans & billing", exact: true })
      .waitFor();
    await student.getByRole("radio", { name: /Browser Review Pass/ }).check();
    await student.getByLabel("Payer’s first name").fill("Browser");
    await student.getByLabel("Payer’s last name").fill("Fixture");
    await student
      .getByLabel("Payer’s phone number, including country code")
      .fill("+201000000002");
    await student
      .getByRole("checkbox", { name: /I have reviewed the pass/ })
      .check();
    assert.match(
      await student.locator("#workspace-main-content").innerText(),
      /no automatic renewal/i,
    );
    await capture(student, "student-billing-desktop");
    await checkMobile(student, "student-billing");
    const theme = student.getByRole("button", { name: /Switch to .* mode/ });
    await theme.click();
    await capture(student, "student-billing-alternate-theme");
    await theme.click();
    const before = paymob.intentions.size;
    let createdOrder = null;
    let checkoutCount = 0;
    await student.route("**/api/billing/checkout", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      checkoutCount += 1;
      const response = await route.fetch();
      const result = await response.json();
      assert.equal(response.status(), 200, JSON.stringify(result));
      createdOrder = result.order;
      // The provider accepted the order but the browser receives no response.
      await route.abort("failed");
    });
    await student
      .getByRole("button", { name: "Continue to test checkout", exact: true })
      .click();
    await student
      .getByRole("alert")
      .filter({ hasText: /Billing needs attention/ })
      .waitFor();
    assert.ok(createdOrder);
    assert.equal(paymob.intentions.size, before + 1);
    await student.unroute("**/api/billing/checkout");
    await student.reload({ waitUntil: "domcontentloaded" });
    await navigate(student, "Plans & Billing");
    await student
      .getByText("Saved checkout attempt", { exact: true })
      .waitFor();
    await student
      .getByRole("button", { name: "Continue saved checkout", exact: true })
      .click();
    await student.waitForURL(
      (url) => url.origin === paymob.origin && url.pathname === "/checkout",
    );
    await student
      .getByRole("heading", { name: "Isolated test checkout" })
      .waitFor();
    assert.equal(checkoutCount, 1);
    assert.equal(
      paymob.intentions.size,
      before + 1,
      "Reload recovery must reuse the existing provider intention.",
    );
    const declined = paymob.transaction(createdOrder.id, { success: false });
    await paymob.callback(base, declined);
    await student.route("**/api/billing", route => route.fulfill({
      status: 503, json: { error: "Billing temporarily unavailable" },
    }), { times: 1 });
    await student.goto(
      `${base}/?billingOrder=${createdOrder.id}&success=true`,
      {
        waitUntil: "domcontentloaded",
      },
    );
    const returnedStatus = student.getByRole("region", {
      name: "Returned payment status",
    });
    await returnedStatus.getByRole("heading", { name: "Couldn’t check this payment" }).waitFor();
    assert.doesNotMatch(await returnedStatus.innerText(), /Payment confirmed|Checking your payment/);
    await student.getByRole("button", { name: "Refresh billing", exact: true }).click();
    await returnedStatus
      .getByRole("heading", { name: "Payment unsuccessful", exact: true })
      .waitFor();
    const paymentHistory = student.getByRole("region", {
      name: "Payment history",
    });
    const purchase = paymentHistory
      .getByRole("article")
      .filter({ hasText: createdOrder.id });
    await purchase
      .getByText("Test · Payment unsuccessful", { exact: true })
      .waitFor();
    const learningPasses = student.getByRole("region", {
      name: "Your learning passes",
    });
    assert.equal(
      await learningPasses
        .getByText("Browser Review Pass", { exact: true })
        .count(),
      0,
      "The declined order must not appear in the buyer's passes.",
    );
    await student
      .getByRole("button", { name: "Continue saved checkout", exact: true })
      .click();
    await student.waitForURL(
      (url) => url.origin === paymob.origin && url.pathname === "/checkout",
    );
    assert.equal(
      paymob.intentions.size,
      before + 1,
      "Retrying a declined payment must reuse the existing provider intention.",
    );

    const tx = paymob.transaction(createdOrder.id);
    await paymob.callback(base, tx);
    await student.goto(
      `${base}/?billingOrder=${createdOrder.id}&success=false&is_live=true`,
      { waitUntil: "domcontentloaded" },
    );
    await returnedStatus
      .getByRole("heading", { name: "Payment confirmed", exact: true })
      .waitFor();
    assert.match(await learningPasses.innerText(), /Test pass/);
    await capture(student, "payment-confirmation");
    const refund = { ...tx, is_refunded: true, refunded_amount_cents: 2345 };
    paymob.transactions.set(String(tx.id), refund);
    await paymob.callback(base, refund);
    await student
      .getByRole("button", { name: "Refresh billing", exact: true })
      .click();
    await purchase.getByText(/Verified refund:.*23\.45/).waitFor();
    await purchase
      .getByText("Test · Partially refunded", { exact: true })
      .waitFor();
    const fullRefund = { ...refund, refunded_amount_cents: tx.amount_cents };
    paymob.transactions.set(String(tx.id), fullRefund);
    await paymob.callback(base, fullRefund);
    await student
      .getByRole("button", { name: "Refresh billing", exact: true })
      .click();
    await returnedStatus
      .getByRole("heading", { name: "Refunded", exact: true })
      .waitFor();
    await purchase.getByText("Test · Refunded", { exact: true }).waitFor();
    await purchase.getByText(/Verified refund:.*123\.45/).waitFor();
    await student.goto(
      `${base}/?billingOrder=sat_${"f".repeat(40)}&success=true`,
      { waitUntil: "domcontentloaded" },
    );
    await student.getByRole("region", { name: "Payment history" }).waitFor();
    assert.match(
      await student
        .getByRole("region", { name: "Payment history" })
        .innerText(),
      /Browser Review Pass/,
    );

    await returnedStatus.getByRole("heading", { name: "Payment order unavailable" }).waitFor();
    assert.doesNotMatch(await returnedStatus.innerText(), /Browser Review Pass/);

    const parent = await open(parentCookie, "My Children");
    await navigate(parent, "Plans & Gifts");
    await parent
      .getByRole("button", { name: "Manage child connections", exact: true })
      .click();
    await parent.getByLabel("Student's SAT Studio email").fill(studentEmail);
    await parent
      .getByRole("button", { name: "Request connection", exact: true })
      .click();
    await parent
      .locator(".consent-link-card")
      .filter({ hasText: studentEmail })
      .getByText("pending", { exact: true })
      .waitFor();
    await student.goto(base, { waitUntil: "domcontentloaded" });
    await navigate(student, "Parent Connections");
    const requestCard = student
      .locator(".consent-link-card")
      .filter({ hasText: parentName });
    await requestCard.waitFor();
    student.once("dialog", (dialog) => void dialog.accept());
    await requestCard
      .getByRole("button", { name: "Approve", exact: true })
      .click();
    await requestCard.getByText("approved", { exact: true }).waitFor();
    await navigate(parent, "Plans & Gifts");
    await parent.getByRole("radio", { name: /Browser Review Pass/ }).check();
    const recipient = parent.getByLabel("Child receiving this pass");
    await recipient.selectOption({ label: "Billing Fixture Learner" });
    await parent.getByLabel("Payer’s first name").fill("Gift");
    await parent.getByLabel("Payer’s last name").fill("Fixture");
    await parent
      .getByLabel("Payer’s phone number, including country code")
      .fill("+201000000003");
    await parent
      .getByRole("checkbox", { name: /I have reviewed the pass/ })
      .check();
    await capture(parent, "parent-gift-desktop");
    await checkMobile(parent, "parent-gift");
    const intentionsBeforeGift = paymob.intentions.size;
    let gift = null;
    let giftCheckoutCount = 0;
    await parent.route("**/api/billing/checkout", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      giftCheckoutCount += 1;
      const response = await route.fetch();
      const result = await response.json();
      assert.equal(response.status(), 200, JSON.stringify(result));
      // Capture the real response before fulfilling it: the app immediately
      // navigates to hosted checkout, which can discard a browser Response body.
      gift = result;
      await route.fulfill({ response });
    });
    await parent
      .getByRole("button", { name: "Continue to test checkout", exact: true })
      .click();
    await parent.waitForURL(
      (url) => url.origin === paymob.origin && url.pathname === "/checkout",
    );
    await parent.unroute("**/api/billing/checkout");
    assert.ok(
      gift,
      "Capture the actual gift checkout response before navigation.",
    );
    assert.equal(giftCheckoutCount, 1);
    assert.equal(
      paymob.intentions.size,
      intentionsBeforeGift + 1,
      "The gift checkout creates exactly one provider intention.",
    );
    assert.equal(gift.order.status, "pending");
    assert.equal(gift.order.pass, null);
    await paymob.callback(base, paymob.transaction(gift.order.id));
    await parent.goto(`${base}/?billingOrder=${gift.order.id}`, {
      waitUntil: "domcontentloaded",
    });
    await parent
      .getByRole("region", { name: "Returned payment status" })
      .getByRole("heading", { name: "Payment confirmed", exact: true })
      .waitFor();
    assert.match(
      await parent.getByRole("region", { name: "Payment history" }).innerText(),
      /For Billing Fixture Learner/,
    );
    await navigate(admin, "Billing & Plans");
    await admin
      .getByRole("button", { name: "Refresh billing settings", exact: true })
      .click();
    const orderRow = admin
      .locator("details")
      .filter({ hasText: gift.order.id });
    await orderRow.locator("summary").click();
    await orderRow
      .getByRole("button", { name: "Refresh latest payment", exact: true })
      .click();
    await admin
      .getByRole("status")
      .filter({ hasText: /Browser Review Pass: Payment confirmed/ })
      .waitFor();
    assert.deepEqual(
      issues,
      [],
      "Billing screens must not throw browser JavaScript errors.",
    );
    console.log(
      "PASS: Chromium admin pricing, EGP checkout recovery after reload and decline, verified receipts and partial/full refunds, approved parent gifts and mobile/theme layouts.",
    );
  } finally {
    for (const context of contexts) await context.close().catch(() => {});
    await browser.close();
  }
}
