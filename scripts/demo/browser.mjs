import { availableWorkspaceModes } from "../../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { switchStudentWorkspace } from "../test-student-workspaces-browser.mjs";
import { checkServer, base, root } from "./runtime.mjs";
export { base };
export const roles = ["student", "instructor", "parent", "center", "admin"];
export const evidence = join(process.cwd(), "DEMO-EVIDENCE");
const sessions = new WeakMap();
const safePath = (url) =>
  new URL(url).pathname.replace(/[0-9a-f-]{20,}/gi, "id");

export async function openPage(browser, role = "public", present = false) {
  const context = await browser.newContext({
    baseURL: base,
    timezoneId: "Africa/Cairo",
    locale: "en-US",
    reducedMotion: present ? "no-preference" : "reduce",
    viewport: present ? null : { width: 1440, height: 900 },
    serviceWorkers: "block",
  });
  const stats = {
    role,
    network: [],
    external: [],
    console: [],
    exceptions: [],
  };
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === base || ["data:", "blob:"].includes(url.protocol))
      return route.continue();
    stats.external.push(url.hostname);
    return route.abort("blockedbyclient");
  });
  const page = await context.newPage();
  sessions.set(page, stats);
  page.setDefaultTimeout(90000);
  page.setDefaultNavigationTimeout(120000);
  page.on("pageerror", (error) => stats.exceptions.push(error.name));
  page.on("console", (message) => {
    if (message.type() === "error")
      stats.console.push(
        message
          .text()
          .replace(/https?:\/\/\S+/g, "[url]")
          .replace(/\S{22,}|\S+@\S+/g, (value) =>
            /^net::ERR_[A-Z_]+$/.test(value) ? value : "[…]",
          )
          .slice(0, 105),
      );
  });
  page.on("response", (response) => {
    if (response.status() >= 400)
      stats.network.push(response.status() + " " + safePath(response.url()));
  });
  page.on("requestfailed", (request) => {
    const reason = request.failure()?.errorText;
    if (reason === "net::ERR_ABORTED")
      stats.cancelled = (stats.cancelled ?? 0) + 1;
    else stats.network.push(reason + " " + safePath(request.url()));
  });
  return page;
}

export async function signIn(page, role) {
  await checkServer();
  const account = JSON.parse(
    await readFile(join(root, "credentials.json"), "utf8"),
  )[role];
  assert.ok(
    account?.email && account?.password,
    "Prepare the isolated accounts before signing in.",
  );
  await page.goto("/?entry=login", { waitUntil: "domcontentloaded" });
  const form = page.locator("[data-auth-mode=login]");
  await form.locator("#auth-password").waitFor();
  assert.equal(new URL(page.url()).origin, base);
  try {
    await form.getByLabel("Email address", { exact: true }).fill(account.email);
    await form.locator("#auth-password").fill(account.password);
  } catch {
    throw Error("Unable to complete the local sign-in fields for " + role);
  }
  const [reply] = await Promise.all([
    page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === "/api/auth/login" &&
        r.request().method() === "POST",
    ),
    form.getByRole("button", { name: "Sign in", exact: true }).click(),
  ]);
  if (!reply.ok())
    throw Error(
      "Sign-in failed for " +
        role +
        " (" +
        reply.status() +
        "). Check demo:verify. For 429 wait 15 minutes.",
    );
  assert.equal(
    (await reply.json()).user.role,
    role.startsWith("learner") ? "student" : role,
  );
}

export async function login(browser, role, present = false) {
  assert.ok([...roles, "learner2"].includes(role));
  await checkServer();
  const page = await openPage(browser, role, present);
  // Optional local rehearsal only. A real browser sign-in supplies each session.
  // Never export cookies to the evidence directory or reuse them for presentation.
  const reuse = !present && process.env.SAT_DEMO_REUSE === "1";
  const dir = join(root, "qa"),
    file = join(dir, role + ".json");
  let restored = false;
  if (reuse) {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    let cookies;
    try {
      cookies = JSON.parse(await readFile(file, "utf8"));
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
    }
    if (cookies) {
      await page.context().addCookies(cookies);
      const me = (await (await page.request.get("/api/auth/me")).json()).user;
      const account = JSON.parse(
        await readFile(join(root, "credentials.json"), "utf8"),
      )[role];
      restored = !!me && me.email === account.email;
      if (restored)
        await page.goto("/?view=dashboard", { waitUntil: "domcontentloaded" });
      else await page.context().clearCookies();
    }
  }
  if (!restored) await signIn(page, role);
  const name = role === "learner2" ? "student" : role;
  await page.locator(".role-layout.role-" + name).waitFor();
  if (reuse && !restored)
    await writeFile(file, JSON.stringify(await page.context().cookies(base)), {
      mode: 0o600,
    });
  return page;
}

export async function mode(page, variant) {
  assert.ok(availableWorkspaceModes.includes(variant));
  if (availableWorkspaceModes.length === 1) {
    assert.equal(await page.locator(".role-layout").getAttribute("data-workspace-variant"), variant);
    assert.equal(await page.locator("#role-mode-choice, #workspace-experience-switch, .ov-mode").count(), 0);
    return;
  }
  const shell = page.locator(".role-layout");
  if ((await shell.getAttribute("data-workspace-variant")) === variant) return;
  if (await page.locator(".role-student").count())
    await switchStudentWorkspace(page, variant);
  else await page.locator("#role-mode-choice").selectOption(variant);
  await page
    .locator('.role-layout[data-workspace-variant="' + variant + '"]')
    .waitFor();
}
export async function theme(page, choice) {
  if (
    (await page
      .locator(".role-layout")
      .getAttribute("data-workspace-theme")) !== choice
  )
    await page
      .getByRole("button", {
        name: "Switch to " + choice + " mode",
        exact: true,
      })
      .click();
  await page
    .locator('.role-layout[data-workspace-theme="' + choice + '"]')
    .waitFor();
}
export async function capture(page, name) {
  assert.match(name, /^[a-z0-9-]+$/i);
  assert.equal(new URL(page.url()).origin, base);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      Array.from(document.images)
        .filter((i) => i.loading !== "lazy")
        .map((i) => i.decode()),
    );
  });
  await mkdir(evidence, { recursive: true });
  // Redact the synthetic sign-in identifiers and enrollment codes even when
  // they are visible as text in an otherwise safe dashboard.
  await page.screenshot({
    path: join(evidence, name + ".png"),
    animations: "disabled",
    maskColor: "#66728a",
    mask: [
      page.getByText(/^Submission receipt/),
      page.locator(
        'input[type=password],input[type=email],input[autocomplete="one-time-code"]',
      ),
      page.getByText(/@example\.test|\b[A-F\d]{10}\b/i),
      page.locator("select").filter({ hasText: /@example\.test/ }),
    ],
  });
}
export function statsFor(page) {
  return sessions.get(page);
}
export async function finish(page) {
  const stats = statsFor(page);
  if (
    stats?.exceptions.length ||
    stats?.console.length ||
    stats?.network.length ||
    stats?.external.length
  )
    console.log(
      "Inspect browser diagnostics",
      JSON.stringify(stats).slice(0, 900),
    );
  await page.context().close();
  assert.equal(
    stats?.exceptions.length,
    0,
    "Browser exception during " + stats?.role + " journey",
  );
  return stats;
}
