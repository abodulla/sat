import { login, openPage, roles, base } from "./browser.mjs";
import { checkServer } from "./runtime.mjs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
try {
  await checkServer();
  const { chromium } = require("playwright");
  const headed = !process.argv.includes("--check");
  const browser = await chromium.launch({
    headless: !headed,
    ...(headed && process.platform === "win32" ? { channel: "msedge" } : {}),
  });
  try {
    const pages = [];
    for (const role of roles) {
      const page = await login(browser, role, true);
      await page.locator(".ov-body").waitFor();
      if (!headed && role === "student") {
        const { user } = await (await page.request.get("/api/auth/me")).json();
        const headers = {
          "x-sat-account": user.id,
          "x-sat-request": "1",
          origin: base,
        };
        const plans = await page.request.get("/api/billing/plans", { headers });
        const chat = await page.request.get("/api/student-chat", { headers });
        if (
          !plans.ok() ||
          (await plans.json()).checkoutAvailable !== false ||
          !chat.ok() ||
          (await chat.json()).disabled !== true
        ) {
          throw new Error("Expected both checkout and community to be closed.");
        }
        console.log("Checkout and community confirmed closed.");
      }
      pages.push(page);
      console.log(role + " ready in its own browser context");
    }
    const landing = await openPage(browser, "public", true);
    await landing.goto(base);
    await landing.locator("#public-main").waitFor();
    await landing.bringToFront();
    if (headed) {
      console.log(
        "Start on the public page. Switch windows with Alt+Tab. Keep this terminal open. Press Ctrl+C to close.",
      );
      await new Promise((resolve) => {
        browser.once("disconnected", resolve);
        process.once("SIGINT", resolve);
      });
    }
  } finally {
    await browser.close();
  }
} catch (error) {
  console.error(
    "Could not open the demo. Check demo:start, Playwright and your local browser. " +
      (error.code === "MODULE_NOT_FOUND"
        ? "Install Playwright as described in DEMO-READY.md."
        : error.message.split("\n")[0].slice(0, 180)),
  );
  process.exitCode = 1;
}
