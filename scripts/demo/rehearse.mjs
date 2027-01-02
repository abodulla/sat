import { availableWorkspaceModes } from "../../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import {
  navigationForRole,
  HELP_NAVIGATION,
} from "../../features/studio/navigation.ts";
import { checkServer, root, base } from "./runtime.mjs";
import {
  login,
  roles,
  signIn,
  openPage,
  mode,
  theme,
  finish,
  capture,
  evidence,
  statsFor,
} from "./browser.mjs";

const sizes = [
  [1366, 768],
  [1920, 1080],
  [768, 1024],
  [390, 844],
  [1440, 900],
];
const readySelector = {
  student: ".study-score-total",
  parent: ".family-total",
  instructor: ".teaching-next",
  center: ".ov-card[aria-pressed]",
  admin: ".ov-banner .btn.primary",
};
const prompts = {
  student: "How is my weekly progress?",
  parent: "Explain this score",
  instructor: "What needs feedback?",
  center: "What is shared?",
  admin: "Suggest a reviewer",
};
const writeResult = async (name, result) =>
  writeFile(
    join(evidence, name + ".json"),
    JSON.stringify(result, null, 2) + "\n",
  );
async function ready(page, role) {
  await page.locator(".ov-layout").waitFor();
  const marker = page.locator(readySelector[role]).first();
  await marker.waitFor();
  if (role === "parent") {
    await page.locator(".family-subjects").waitFor();
    await page.getByText(/Checking meetings/).waitFor({ state: "hidden" });
  }
  if (["student", "parent"].includes(role))
    assert.match(await marker.innerText(), /1,390/);
  await page.evaluate(() => document.fonts.ready);
}
async function overview(page, role, variant, color) {
  await theme(page, color);
  // The UI reflects a theme change immediately. Wait for the application to
  // acknowledge it before testing persistence in a separate page load.
  await page.waitForFunction(
    () =>
      !Object.keys(sessionStorage).some((key) =>
        key.startsWith("sat:display-pending:"),
      ),
  );
  await page.reload({ waitUntil: "domcontentloaded" });
  const layout = page.locator(
    ".role-layout.role-" +
      role +
      '[data-workspace-variant="' +
      variant +
      '"][data-workspace-theme="' +
      color +
      '"]',
  );
  await layout.waitFor();
  await ready(page, role);
  assert.equal(
    await layout.locator(".ov-helper").count(),
    variant === "ai" ? 1 : 0,
  );
  const checks = [];
  const id = role + "-" + variant + "-" + color;
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    const result = await page.evaluate(async () => {
      window.scrollTo(0, 0);
      await new Promise((r) =>
        requestAnimationFrame(() => requestAnimationFrame(r)),
      );
      const main = document.querySelector("#workspace-main-content");
      return {
        overflow: Math.max(
          document.documentElement.scrollWidth - innerWidth,
          main.scrollWidth - main.clientWidth,
        ),
        english:
          document.documentElement.lang === "en" &&
          !/[\u0600-\u06ff]/.test(main.innerText),
        reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
      };
    });
    assert.ok(
      result.overflow <= 2 && result.english && result.reduced,
      id + " " + width + " " + JSON.stringify(result),
    );
    checks.push(width);
    if (width === 390) {
      if (color === "light")
        await capture(page, "mobile-" + role + "-" + variant);
      if (variant === "ai") {
        await page.locator(".ov-toggle").click();
        await page.locator("#overview-assistant:focus").waitFor();
        await page.locator(".ov-prompts button").first().click();
        await page.locator(".ov-answer p").first().waitFor();
        await page.keyboard.press("Escape");
        await page.locator(".ov-toggle:focus").waitFor();
      }
    }
    if (width === 1440) await capture(page, "desktop-" + id);
  }
  console.log("PASS", id, "5 viewports + reload");
  return { variant, color, widths: checks };
}
async function navigate(page, item) {
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Quick navigation" });
  await dialog.getByRole("searchbox").fill(item.label);
  await dialog
    .getByRole("button", { name: item.label, exact: true })
    .press("Enter");
  await dialog.waitFor({ state: "hidden" });
  await page.locator('.role-layout[data-page="' + item.id + '"]').waitFor();
  await page
    .locator("#workspace-main-content :is(h2,h3):visible")
    .first()
    .waitFor();
}
async function explore(page, role) {
  const pages = [
    ...navigationForRole(role).flatMap((g) => g.items),
    HELP_NAVIGATION,
  ];
  const toggle = page.locator("#workspace-desktop-toggle");
  if (await toggle.isVisible()) {
    await toggle.click();
    await toggle.click();
  }
  // Walk the actual authorized menu. Skip the current overview and return to it last.
  for (const item of [...pages.slice(1), pages[0]]) await navigate(page, item);
  await ready(page, role);
  await page.goBack();
  await page.locator('.role-layout[data-page="help"]').waitFor();
  await page.goForward();
  await ready(page, role);
  return pages.map((p) => p.label);
}
async function assist(page, role) {
  await page.locator("#overview-assistant").waitFor();
  await page.getByRole("button", { name: prompts[role], exact: true }).click();
  await page.locator(".ov-answer p").first().waitFor();
  const action = page.locator(".ov-answer button").first();
  const label = (await action.innerText()).trim();
  await capture(page, "guidance-" + role);
  await action.click();
  await page.waitForFunction(
    () => document.querySelector(".role-layout")?.dataset.page !== "dashboard",
  );
  const destination = await page
    .locator(".role-layout")
    .getAttribute("data-page");
  assert.ok(
    navigationForRole(role)
      .flatMap((g) => g.items)
      .some((p) => p.id === destination),
  );
  await page.goto("/?view=dashboard");
  await ready(page, role);
  if (role === "student") {
    await page.locator("#overview-question").fill("How can I plan my week?");
    // Interrupt only this request. No fabricated reply or provider credentials.
    const diagnostics = statsFor(page);
    const networkBefore = diagnostics.network.length,
      consoleBefore = diagnostics.console.length;
    await page.route(
      "**/api/tutor",
      (route) => route.abort("internetdisconnected"),
      { times: 1 },
    );
    await page.getByRole("button", { name: "Send to AI Study Tutor" }).click();
    await page.getByText(/Couldn’t reach the tutor/).waitFor();
    assert.equal(
      await page.locator("#overview-question").inputValue(),
      "How can I plan my week?",
    );
    assert.equal(
      diagnostics.network[networkBefore],
      "net::ERR_INTERNET_DISCONNECTED /api/tutor",
    );
    diagnostics.intentionalInterruption = {
      network: diagnostics.network.splice(networkBefore, 1),
      console: [],
    };
    if (
      diagnostics.console[consoleBefore]?.includes("ERR_INTERNET_DISCONNECTED")
    )
      diagnostics.intentionalInterruption.console.push(
        ...diagnostics.console.splice(consoleBefore, 1),
      );
    const reply = page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/tutor",
    );
    await page.getByRole("button", { name: "Send to AI Study Tutor" }).click();
    assert.equal((await (await reply).json()).mode, "guided");
    await page.getByText("Guided response · Live AI unavailable").waitFor();
    await capture(page, "guided-tutor");
  }
  console.log("PASS", role, "guidance", prompts[role], label, destination);
  return { prompt: prompts[role], label, destination };
}
async function publicCheck(browser) {
  const page = await openPage(browser);
  const paths = [
    "/",
    "/students",
    "/teachers",
    "/families",
    "/digital-sat",
    "/about",
    "/pricing",
    "/resources",
    "/help",
    "/privacy",
    "/terms",
    "/refunds",
  ];
  for (const path of paths) {
    const response = await page.goto(path, { waitUntil: "domcontentloaded" });
    assert.equal(response.status(), 200);
    await page.locator("main h1").first().waitFor();
    if (path === "/") {
      await capture(page, "landing");
      await page
        .getByText("For parents and learning centers", { exact: true })
        .waitFor();
      await page
        .getByRole("link", { name: "Explore student tools", exact: true })
        .click();
      await page.waitForURL("**/students");
      await page.locator("main h1").first().waitFor();
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator(".public-mobile-navigation summary").click();
  await page
    .locator(".public-mobile-navigation")
    .getByRole("link", { name: "Help" })
    .click();
  await page
    .getByRole("searchbox", { name: "Search guides" })
    .fill("Exam history");
  await page.goto("/");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Sign in");
  await click("Forgot password?");
  await page.getByRole("button", { name: "Create recovery link" }).waitFor();
  await click("Back to sign in");
  await click("Create account");
  await page.getByRole("heading", {name:"Create your account"}).waitFor();
  assert.equal(await page.getByLabel("Private invitation link").count(), 0);
  await writeResult("public", { paths, diagnostics: await finish(page) });
  console.log(
    "PASS public pages, mobile Help, public registration and local reset",
  );
}

async function matrix(browser, chosen) {
  const contexts = new Map();
  for (const role of chosen) {
    const start = Date.now();
    const page = await login(browser, role);
    await ready(page, role);
    const openedMs = Date.now() - start;
    const scope = await page.request.get("/api/admin/overview");
    assert.equal(scope.status(), role === "admin" ? 200 : 403);
    if (role === "admin") {
      const { services } = await scope.json();
      assert.ok(
        Number.isInteger(services.localProcessSeconds) &&
          services.localProcessSeconds >= 0,
      );
      assert.equal(services.aiAgentConfigured, false);
    }
    contexts.set(role, page);
    const results = { role, openedMs, checks: [], menus: {} };
    for (const variant of availableWorkspaceModes.toReversed()) {
      await mode(page, variant);
      for (const color of ["light", "dark"])
        results.checks.push(await overview(page, role, variant, color));
      if (variant === "ai") results.guidance = await assist(page, role);
      results.menus[variant] = await explore(page, role);
      console.log(
        "PASS",
        role,
        variant,
        results.menus[variant].length,
        "menu destinations",
      );
    }
    await writeResult("matrix-" + role, {
      ...results,
      diagnostics: statsFor(page),
    });
  }
  await verifySessions(contexts);
}

async function verifySessions(contexts) {
  for (const [role, page] of contexts) {
    const res = await page.request.get("/api/auth/me");
    assert.equal((await res.json()).user.role, role);
  }
  if (contexts.size === roles.length) {
    const page = contexts.get("student");
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await page
      .getByRole("heading", { name: "Welcome back", exact: true })
      .waitFor();
    assert.equal(
      (await (await page.request.get("/api/auth/me")).json()).user,
      null,
    );
    for (const [role, other] of contexts)
      if (role !== "student") {
        assert.equal(
          (await (await other.request.get("/api/auth/me")).json()).user.role,
          role,
        );
      }
    await signIn(page, "student");
    await ready(page, "student");
    await writeResult("sessions", {
      roles,
      signOut: true,
      otherSessionsRetained: true,
      studentSignIn: true,
    });
    console.log("PASS independent sessions, sign-out and re-entry");
  }
  for (const page of contexts.values()) await finish(page);
}

async function state(browser, check) {
  const current = {};
  const windows = new Map();
  for (const role of roles) {
    const page = await login(browser, role);
    await ready(page, role);
    const shell = page.locator(".role-layout");
    const { user } = await (await page.request.get("/api/auth/me")).json();
    assert.equal(user.role, role);
    const pref = await page.request.get("/api/account/display?role=" + role, {
      headers: { "x-sat-account": user.id, "x-sat-request": "1", origin: base },
    });
    assert.equal(pref.status(), 200);
    const { theme: savedTheme } = await pref.json();
    if (savedTheme === "dark" || savedTheme === "light") {
      await page
        .locator('.role-layout[data-workspace-theme="' + savedTheme + '"]')
        .waitFor();
    }
    current[role] = {
      mode: await shell.getAttribute("data-workspace-variant"),
      theme: await shell.getAttribute("data-workspace-theme"),
    };
    if (role === "student") {
      const { data } = await (await page.request.get("/api/workspace")).json();
      Object.assign(current[role], {
        practices: data.practices.length,
        latest: data.practices.map((p) => p.id).sort(),
        exams: data.mockExams.length,
        tests: data.tests.length,
      });
      assert.ok(
        data.practices.length > 8 &&
          data.mockExams.length &&
          data.tests.length >= 6,
      );
    }
    console.log("Verified", role, current[role].mode, current[role].theme);
    windows.set(role, page);
  }
  if (check) await verifySessions(windows);
  else for (const page of windows.values()) await finish(page);
  const path = join(root, "qa-restart.json");
  if (check) {
    assert.ok(
      JSON.stringify(current) === (await readFile(path, "utf8")),
      "Saved preferences or practice IDs changed after restart",
    );
    await writeResult("restart", {
      roles,
      practices: current.student.practices,
      exams: current.student.exams,
      preferences: true,
    });
  } else await writeFile(path, JSON.stringify(current), { mode: 0o600 });
  console.log(
    "PASS",
    check ? "after restart" : "before restart",
    roles.length,
    "roles and",
    current.student.practices,
    "saved practice records",
  );
}

await checkServer();
await mkdir(evidence, { recursive: true });
const browser = await chromium.launch();
try {
  const arg = process.argv[2];
  if (!arg || arg === "public") await publicCheck(browser);
  if (!arg || arg === "matrix" || roles.includes(arg))
    await matrix(browser, roles.includes(arg) ? [arg] : roles);
  else if (["before", "after"].includes(arg))
    await state(browser, arg === "after");
  else assert.equal(arg, "public");
} finally {
  await browser.close();
}
