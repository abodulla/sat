// Run against a disposable loopback fixture with Playwright installed.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { publicPaths } from "./test-platform-pages-browser.mjs";

const requiredWidths = new Set([320, 390, 820, 1440]);
const accountForms = new Map([
  ["/?entry=login", "[data-auth-mode=login] #auth-password"],
  ["/?entry=register", ".platinum-registration-form #auth-email"],
  ["/?entry=verify", "#verification-email"],
  ["/?entry=reset", "#reset-password"],
]);

async function checkLayout(page, path, theme, width) {
  const label = `${path} ${theme} at ${width}`;
  const issues = await page.locator(".public-landing").evaluate(async (root, { theme, width, form }) => {
    const issues = [];
    const visible = (node) => node && node.getBoundingClientRect().width > 0 && node.checkVisibility();
    if (innerWidth !== width || getComputedStyle(root).colorScheme !== theme) issues.push("wrong viewport or theme");
    for (const selector of ["header .public-theme-toggle", "main h1", "footer nav a", form || "#public-main"]) {
      if (!visible(root.querySelector(selector))) issues.push("missing " + selector);
    }
    if (!form) {
      const desktop = visible(root.querySelector(".public-desktop-nav a"));
      const mobile = visible(root.querySelector(".public-mobile-navigation summary"));
      if (desktop === mobile) issues.push("expected one navigation layout");
    }
    for (const area of ["header", "footer"]) {
      const targets = [...root.querySelectorAll(`${area} :is(a, button, summary)`)].filter(visible);
      const boxes = targets.map(node => node.getBoundingClientRect());
      targets.forEach((node, i) => {
        const box = boxes[i];
        const name = node.getAttribute("href") || node.className || node.tagName;
        if (box.width < 24 || box.height < 24) issues.push("small target " + name);
        if (box.left < -1 || box.right > innerWidth + 1) issues.push("offscreen " + name);
        if (boxes.slice(0, i).some(other => box.left < other.right - 1 && box.right > other.left + 1 &&
          box.top < other.bottom - 1 && box.bottom > other.top + 1)) issues.push("overlapping " + name);
      });
    }
    for (const image of [...root.querySelectorAll("img")].filter(visible)) {
      try { await image.decode(); } catch { issues.push("broken image " + image.getAttribute("src")); }
    }
    return issues;
  }, { width, theme, form: accountForms.get(path) });
  assert.deepEqual(issues, [], label);
}

const base = new URL(process.argv[2]);
assert.equal(base.protocol, "http:");
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(base.hostname));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ reducedMotion: "reduce", viewport: { width: 320, height: 640 } });
  // The loader restores dark mode before the account header mounts. Capture
  // its first frame, before waiting for fonts or retrying a locator.
  await page.addInitScript(() => {
    if (!location.search.includes("entry=")) return;
    const observer = new MutationObserver(() => {
      const toggle = document.querySelector(".platinum-auth-header-actions .public-theme-toggle");
      if (!toggle) return;
      observer.disconnect();
      requestAnimationFrame(() => {
        window.initialThemeButton = [document.documentElement.dataset.publicTheme, toggle.getAttribute("aria-label")];
      });
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  const artwork = new Set();
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (["/auth-laptop.webp", "/auth-graduation.webp"].includes(path)) artwork.add(path);
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      const url = new URL(message.location().url || page.url(), base);
      errors.push(url.pathname + " " + message.text());
    }
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const menu = page.locator(".public-mobile-navigation summary");
  const active = (locator) => locator.evaluate((node) => node === document.activeElement);
  const ids = new Map();
  const links = new Set();
  const publicChecks = new Set();
  const accountChecks = new Set();
  for (const path of [...publicPaths, ...accountForms.keys()]) {
    console.log("Checking", path);
    await page.setViewportSize({ width: 320, height: 640 });
    const response = await page.goto(new URL(path, base).href);
    assert.equal(response.status(), 200, path);
    await page.locator("main h1").waitFor();
    if (accountForms.has(path)) {
      await page.locator(accountForms.get(path)).waitFor();
      // Each preceding screen finishes in dark mode.
      await page.waitForFunction(() => !!window.initialThemeButton);
      assert.deepEqual(await page.evaluate(() => window.initialThemeButton), ["dark", "Switch to light mode"], path);
      await page.locator(".public-theme-toggle").click();
      assert.equal(await page.evaluate(() => document.documentElement.dataset.publicTheme), "light", path);
    }
    await page.evaluate(() => document.fonts.ready);
    const authArt = page.locator(".auth-showcase img,.auth-graduation img");
    if (path === "/?entry=register" || path === "/?entry=login") {
      assert.equal(await authArt.count(), 1);
      assert.equal(await authArt.isVisible(), false);
      assert.ok(!artwork.has(await authArt.getAttribute("src")), path + " downloads hidden artwork");
    }
    if (publicPaths.includes(path)) {
      ids.set(path, await page.locator("[id]").evaluateAll((nodes) => nodes.map((node) => node.id)));
      for (const href of await page.locator("a[href]").evaluateAll((nodes) =>
        nodes.filter((node) => node.origin === location.origin).map((node) => node.href)
      )) links.add(href);
    }
    await page.waitForFunction(() => Boolean(document.documentElement.dataset.publicTheme));
    for (const theme of ["light", "dark"]) {
      if (await page.evaluate(() => document.documentElement.dataset.publicTheme) !== theme)
        await page.locator(".public-theme-toggle").click();
      await page.waitForFunction((value) => document.documentElement.dataset.publicTheme === value, theme);
      for (const width of [320, 360, 390, 683, 768, 820, 1024, 1366, 1440, 1920]) {
        await page.setViewportSize({ width, height: width === 683 ? 384 : 800 });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(overflow <= 1, path + " " + theme + " at " + width + ": overflow " + overflow);
        if (requiredWidths.has(width)) {
          await checkLayout(page, path, theme, width);
          const checks = accountForms.has(path) ? accountChecks : publicChecks;
          checks.add(`${path} ${theme} ${width}`);
        }
      }
    }
  }
  assert.equal(publicChecks.size, 96);
  assert.equal(accountChecks.size, 32);
  console.log(`PASS: ${publicChecks.size}/96 public and ${accountChecks.size}/32 account layouts.`);
  assert.equal(artwork.size, 2, "Both desktop illustrations should load");
  for (const href of links) {
    const { pathname, hash } = new URL(href);
    assert.ok(ids.has(pathname), href);
    if (hash) assert.ok(ids.get(pathname).includes(decodeURIComponent(hash.slice(1))), href);
  }

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(base.href);
  await menu.waitFor();
  assert.equal(await page.locator(".public-ambient").evaluate((node) =>
    node.getAnimations({ subtree: true }).length), 0);
  assert.ok(await page.locator(".public-footer__navigation a").evaluateAll((items) =>
    items.every((item) => item.getBoundingClientRect().height >= 24)));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await button("Pause background motion").click();
  await page.reload();
  await button("Resume background motion").waitFor();
  await button("Resume background motion").click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await menu.click();
  // Tap header padding, outside the disclosure and away from focusable controls.
  const header = page.locator(".public-header");
  await header.scrollIntoViewIfNeeded();
  assert.ok(await header.evaluate((node) => {
    const { x, y } = node.getBoundingClientRect();
    const target = document.elementFromPoint(x + 4, y + 4);
    return target && node.contains(target) && !target.closest("details,button,a");
  }));
  await header.click({ position: { x: 4, y: 4 } });
  assert.ok(!await page.locator(".public-mobile-navigation nav").isVisible());
  await menu.press("Enter");
  await page.keyboard.press("Tab");
  assert.ok(await active(page.locator(".public-mobile-navigation nav a").first()));
  await page.keyboard.press("Escape");
  assert.ok(await active(menu));
  assert.ok(!await page.locator(".public-mobile-navigation nav").isVisible());

  const preview = page.getByRole("region", { name: "Interactive study preview" });
  await button("3").click();
  assert.match(await preview.getByRole("status").innerText(), /Try again/);
  await button("4").click();
  assert.match(await preview.getByRole("status").innerText(), /Correct!/);
  await button("Exam").click();
  await preview.getByText("134 min of testing").waitFor();
  await button("Plan").click();
  await preview.getByRole("checkbox").first().check();
  assert.match(await preview.getByRole("status").innerText(), /1 of 3 complete/);
  await button("Practice").click();
  assert.equal(await button("4").getAttribute("aria-pressed"), "true");

  await menu.click();
  await page.locator(".public-mobile-navigation").getByRole("link", { name: "Help" }).click();
  const search = page.getByRole("searchbox", { name: "Search guides" });
  await search.fill("nonexistentzzzz");
  await page.getByText(/No guides match/).waitFor();
  await search.press("Escape");
  assert.equal(await search.inputValue(), "");
  await search.fill("exam history");
  await search.press("Enter");
  assert.ok(await active(page.locator(".help-center summary").first()));
  await page.keyboard.press("Space");
  await page.locator(".help-center details[open]").first().waitFor();
  await button("Back to search").first().click();
  assert.ok(await active(search));
  assert.equal(await search.inputValue(), "exam history");

  await page.goto(base.href);
  await button("Sign in").click();
  const email = page.locator("#auth-email");
  await email.waitFor();
  await page.reload();
  await email.fill("invalid-address");
  await email.press("Enter");
  assert.ok(await email.evaluate((input) => input.validity.typeMismatch && input === document.activeElement));
  await email.fill("web-ui@example.invalid");
  await page.locator("#auth-password").fill("temporary-password");
  await button("Show password").click();
  assert.equal(await page.locator("#auth-password").getAttribute("type"), "text");
  await page.getByText("Administrator sign-in", { exact: true }).click();
  await page.getByLabel("Authenticator code").waitFor();
  await button("Forgot password?").click();
  await button("Back to sign in").click();
  assert.equal(await page.locator("#auth-password").inputValue(), "");
  assert.equal(await page.locator("#auth-password").getAttribute("type"), "password");

  await button("Create account").click();
  await email.fill("web-ui@example.invalid");
  await page.locator("#auth-password").fill("temporary-password");
  await page.locator("#auth-confirm").fill("temporary-password");
  await button("Continue").click();
  await page.getByRole("heading", {name:"Choose your role"}).waitFor();
  for (const name of ["Student", "Parent", "Instructor", "Learning center"])
    await button(name).waitFor();
  assert.equal(await page.getByRole("button", {name:/admin/i}).count(), 0);
  assert.deepEqual(errors, []);
  console.log("PASS: public links, both themes, viewport reflow, keyboard navigation, preview, Help, login and public signup.");
} finally {
  await browser.close();
}
