/**
 * Isolated local-development authentication regression.
 * Run: node --experimental-strip-types scripts/test-local-auth.mjs
 * Add --require-browser to fail instead of skipping an unavailable Chromium.
 * Only source and dependencies are reused: accounts, mail, and Next output live
 * in a disposable directory. No .env files or external credentials are copied.
 */
import { availableWorkspaceModes, dynamicWorkspaceEnabled } from "../lib/domain/workspace-experience.ts";
import { verifyRegistrationContinuity, studyPreferencesLabel, assertNoWorkspacePicker } from "./phase8-auth.mjs";
import { switchStudentWorkspace } from "./test-student-workspaces-browser.mjs";
import { LocalFileStore } from "../lib/server/storage/local-file.ts";
import { issueInvitation } from "../lib/server/auth/invitations.ts";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  access,
  appendFile,
  chmod,
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  symlink,
} from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

const source = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const secrets = new Set();
const requireBrowser = process.argv.includes("--require-browser");
const oldPassword = "isolated-local-old-password";
const newPassword = "isolated-local-new-password";
secrets.add(oldPassword);
secrets.add(newPassword);
const safeError = (error) => {
  let message = error instanceof Error ? error.message : String(error);
  for (const value of secrets)
    message = message.replaceAll(value, "[redacted]");
  return message
    .replace(
      /(?:https?:\/\/[^\s]*[?#&])(?:token|invite)=[^\s"'<>]+/g,
      "[private local link]",
    )
    .replace(/sat_session_next=[^;\s"']+/g, "sat_session_next=[redacted]");
};

function cleanEnvironment(extra = {}) {
  // Deliberately do not spread process.env: parent credentials, deployment
  // markers, Node preload options, proxies, and provider endpoints stay out.
  return {
    PATH: process.env.PATH ?? "/usr/bin:/bin",
    ...(process.env.HOME ? { HOME: process.env.HOME } : {}),
    ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
    LANG: "C.UTF-8",
    TZ: "UTC",
    NODE_ENV: "development",
    NEXT_TELEMETRY_DISABLED: "1",
    NEXT_PUBLIC_ENABLE_DYNAMIC_WORKSPACE: String(dynamicWorkspaceEnabled),
    SAT_DEV_LOCAL_STORAGE: "1",
    ...extra,
  };
}

async function capture(command, args, options) {
  const child = spawn(command, args, {
    ...options,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "",
    stderr = "";
  child.stdout.on("data", (chunk) => {
    stdout += chunk;
  });
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });
  const timer = setTimeout(() => child.kill("SIGKILL"), 15000);
  try {
    const [code] = await once(child, "close");
    return { code, stdout, stderr };
  } finally {
    clearTimeout(timer);
  }
}

async function copyProject(directory) {
  for (const name of ["app", "components", "features", "lib", "public"])
    await cp(join(source, name), join(directory, name), { recursive: true });
  for (const name of [
    "package.json",
    "package-lock.json",
    "next.config.ts",
    "tsconfig.json",
    "next-env.d.ts",
  ])
    await cp(join(source, name), join(directory, name));
  // Long browser journeys can outlive Next dev's route cache. Keep the
  // tested routes compiled in this disposable project between transitions.
  await appendFile(join(directory, "next.config.ts"),
    "\nnextConfig.onDemandEntries = { maxInactiveAge: 3_600_000, pagesBufferLength: 64 };\n");
  await mkdir(join(directory, "scripts"));
  await cp(
    join(source, "scripts/local-mail.mjs"),
    join(directory, "scripts/local-mail.mjs"),
  );
  await symlink(
    join(source, "node_modules"),
    join(directory, "node_modules"),
    process.platform === "win32" ? "junction" : "dir",
  );
  assert.ok(
    !(await readdir(directory)).some((name) => name.startsWith(".env")),
    "The isolated app must not receive project environment files.",
  );
}

async function checkPolicy(directory, base) {
  const {
    resolveEmailConfiguration,
    hostedEnvironmentMarkers,
    cloudStorageCredentials,
  } = await import(
    pathToFileURL(join(directory, "lib/server/auth/email-policy.ts")).href
  );
  const environment = { NODE_ENV: "development", SAT_DEV_LOCAL_STORAGE: "1" };
  const context = {
    url: base + "/api/auth/register",
    host: new URL(base).host,
    origin: base,
  };
  let cases = 0;
  const denied = (
    name,
    env = environment,
    provider = "local-file-dev",
    request = context,
  ) => {
    assert.throws(
      () => resolveEmailConfiguration(env, provider, request),
      undefined,
      name + " must not enable the local mailbox.",
    );
    cases++;
  };
  assert.equal(
    resolveEmailConfiguration(environment, "local-file-dev", context).delivery,
    "local-outbox",
  );
  cases++;
  denied("Missing request context", environment, "local-file-dev", null);
  denied("Missing Host header", environment, "local-file-dev", {
    url: context.url,
  });
  for (const nodeEnv of ["production", "test"])
    denied(nodeEnv + " runtime", { ...environment, NODE_ENV: nodeEnv });
  denied("Explicit storage disable", {
    ...environment,
    SAT_DEV_LOCAL_STORAGE: "0",
  });
  for (const provider of ["redis", "private-blob", "not-configured"])
    denied(provider + " storage", environment, provider);
  for (const marker of hostedEnvironmentMarkers)
    denied(marker + " hosted marker", {
      ...environment,
      [marker]: "fixture-only",
    });
  for (const credential of cloudStorageCredentials)
    denied(credential + " cloud configuration", {
      ...environment,
      [credential]: "fixture-only",
    });
  for (const partial of [
    { RESEND_API_KEY: "fixture-only" },
    { SAT_RESET_EMAIL_FROM: "SAT Studio <mail@example.test>" },
    { SAT_PUBLIC_BASE_URL: "https://outside.example.test" },
    { SAT_EMAIL_TEST_MODE: "isolated-http-fixture" },
    { SAT_EMAIL_FIXTURE_URL: "http://127.0.0.1:9/emails" },
  ])
    denied("Partial or conflicting mail configuration", {
      ...environment,
      ...partial,
    });
  for (const override of [
    {
      url: "http://outside.example.test/api/auth/register",
      host: "outside.example.test",
    },
    { host: "outside.example.test" },
    { origin: "https://outside.example.test" },
    { forwarded: "for=127.0.0.1" },
    { forwardedHost: "outside.example.test" },
    { forwardedProto: "https" },
    { forwardedPort: "1" },
    { forwardedFor: "192.0.2.10" },
    { realIp: "192.0.2.10" },
    { forwardedFor: "127.0.0.1, 192.0.2.10" },
  ])
    denied("Nonlocal or ambiguous routing", environment, "local-file-dev", {
      ...context,
      ...override,
    });
  const configuredProvider = resolveEmailConfiguration(
    {
      NODE_ENV: "production",
      RESEND_API_KEY: "fixture-only-never-used",
      SAT_RESET_EMAIL_FROM: "SAT Studio <mail@example.test>",
      SAT_PUBLIC_BASE_URL: "https://mail.example.test",
    },
    "redis",
  );
  assert.equal(
    configuredProvider.delivery,
    "resend",
    "A fully configured provider must keep the normal provider path.",
  );
  cases++;
  console.log(
    `PASS: ${cases} local-mail policy cases, including provider, production, hosted, storage and loopback guards.`,
  );
}

async function run() {
  const directory = await mkdtemp(join(tmpdir(), "sat-studio-local-auth-"));
  await chmod(directory, 0o700);
  let app, browser;
  let appOutput = "";
  const authBodies = [],
    browserIssues = [],
    observedRequestUrls = [];
  const artifactDir = process.env.SAT_TEST_ARTIFACT_DIR;
  try {
    await copyProject(directory);
    const reservation = createServer();
    reservation.listen(0, "127.0.0.1");
    await once(reservation, "listening");
    const port = reservation.address().port;
    await new Promise((done, reject) =>
      reservation.close((error) => (error ? reject(error) : done())),
    );
    const base = `http://127.0.0.1:${port}`;
    await checkPolicy(directory, base);
    const environment = cleanEnvironment();
    app = spawn(
      process.execPath,
      [
        join(source, "node_modules/next/dist/bin/next"),
        "dev",
        "--hostname",
        "127.0.0.1",
        "--port",
        String(port),
      ],
      {
        cwd: directory,
        env: environment,
        detached: process.platform !== "win32",
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    for (const stream of [app.stdout, app.stderr])
      stream.on("data", (chunk) => {
        appOutput = (appOutput + chunk).slice(-60000);
      });
    const readyDeadline = Date.now() + 150000;
    let ready = false;
    while (Date.now() < readyDeadline) {
      if (app.exitCode !== null)
        throw Error("The isolated Next dev server exited before readiness.");
      try {
        const response = await fetch(base + "/api/auth/me", {
          signal: AbortSignal.timeout(10000),
        });
        if (response.ok) {
          ready = true;
          break;
        }
      } catch {
        /* Dev compilation and port startup are asynchronous. */
      }
      await delay(250);
    }
    assert.ok(ready, "The isolated Next dev server must become ready.");

    const assertSafeBody = (text, description) => {
      authBodies.push(text);
      assert.ok(
        !/https?:\/\/|#token=|"(?:token|verificationToken|resetToken|verificationUrl|resetUrl)"/i.test(
          text,
        ),
        description + " must not expose a one-time token or private link.",
      );
      for (const secret of secrets)
        assert.ok(
          !text.includes(secret),
          description + " must not expose a credential.",
        );
    };
    const http = async (
      path,
      { method = "GET", body, status = 200, cookie = "", headers = {} } = {},
    ) => {
      const response = await fetch(base + path, {
        method,
        headers: {
          "Content-Type": "application/json",
          "X-SAT-Request": "1",
          Origin: base,
          ...(cookie ? { Cookie: cookie } : {}),
          ...headers,
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(45000),
      });
      const text = await response.text();
      assertSafeBody(text, `${method} ${path}`);
      const expected = Array.isArray(status) ? status : [status];
      assert.ok(
        expected.includes(response.status),
        `${method} ${path} returned ${response.status}; expected ${expected.join(" or ")}.`,
      );
      assert.ok(
        /no-store/i.test(response.headers.get("cache-control") ?? ""),
        "Authentication responses must not be cached.",
      );
      const session = response.headers
        .getSetCookie()
        .find((value) => value.startsWith("sat_session_next="))
        ?.split(";")[0];
      if (session) secrets.add(session);
      return { result: JSON.parse(text), session };
    };
    const mailDirectory = join(directory, ".sat-studio-local/mail");
    const allMail = async () => {
      let names;
      try {
        names = await readdir(mailDirectory);
      } catch (error) {
        if (error.code === "ENOENT") return [];
        throw error;
      }
      return Promise.all(
        names
          .filter((name) => name.endsWith(".json"))
          .map(async (name) => {
            const path = join(mailDirectory, name);
            if (process.platform !== "win32")
              assert.equal(
                (await stat(path)).mode & 0o077,
                0,
                "Mailbox files must be private to their owner.",
              );
            const message = JSON.parse(await readFile(path, "utf8"));
            assert.equal(message.version, 1);
            assert.equal(message.delivery, "local-outbox");
            assert.ok(
              message.to.endsWith("@example.test"),
              "Only isolated test recipients may be used.",
            );
            assert.ok(
              Date.parse(message.expiresAt) > Date.parse(message.createdAt),
              "A local message must carry an explicit expiry.",
            );
            return message;
          }),
      );
    };
    const latestMail = async (email, purpose, excludedIds = []) => {
      const matches = (await allMail()).filter(
        (message) =>
          message.to === email &&
          message.purpose === purpose &&
          !excludedIds.includes(message.id),
      );
      assert.ok(
        matches.length > 0,
        "The requested one-time message must exist in the private local mailbox.",
      );
      return matches.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    };
    const privateLink = (message, entry) => {
      const linkText = message.text.match(/https?:\/\/[^\s]+/)?.[0];
      assert.ok(linkText, "Local mail must contain its actual one-time link.");
      const link = new URL(linkText);
      assert.equal(
        link.origin,
        base,
        "Private local mail must point only to this isolated server.",
      );
      assert.equal(link.searchParams.get("entry"), entry);
      assert.equal(
        link.searchParams.get("token"),
        null,
        "One-time credentials must stay out of query strings.",
      );
      const token = new URLSearchParams(link.hash.slice(1)).get("token");
      assert.ok(
        /^[A-Za-z0-9_-]{40,100}$/.test(token ?? ""),
        "The private fragment must contain a valid one-time token.",
      );
      secrets.add(token);
      secrets.add(link.href);
      return { href: link.href, token };
    };
    const sessionAbsent = (response) =>
      assert.equal(
        response.session,
        undefined,
        "Pending registration and verification must not establish a login session.",
      );
    const email = "local-auth-student@example.test";
    const pendingEmail = "local-auth-pending@example.test";
    const unknownEmail = "local-auth-unknown@example.test";
    const guest = await http("/api/auth/me");
    assert.equal(guest.result.user, null);
    assert.equal(guest.result.storageProvider, "local-file-dev");
    assert.equal(guest.result.emailDelivery, "local-outbox");
    const invite = async (email, role = "student") => (await issueInvitation(
      new LocalFileStore(join(directory, ".sat-studio-local")), email, role, "fixture")).token;
    const registered = await http("/api/auth/register", {
      method: "POST",
      status: 202,
      body: {
        name: "Isolated Local Learner", invitation: await invite(email),
        email,
        password: oldPassword,
        role: "student",
      },
    });
    assert.equal(registered.result.verificationRequired, true);
    assert.equal(registered.result.emailDelivery, "local-outbox");
    assert.ok(!("emailSent" in registered.result || "emailSavedLocally" in registered.result));
    const duplicate = await http("/api/auth/register", {
      method:"POST",status:202,body:{invitation:await invite(email,"parent"),email,name:"Other user",password:newPassword,role:"parent"},
    });
    assert.deepEqual(duplicate.result,registered.result,"Signup must not disclose an existing address.");
    sessionAbsent(duplicate);
    sessionAbsent(registered);
    const blocked = await http("/api/auth/login", {
      method: "POST",
      status: 403,
      body: { email, password: oldPassword },
    });
    sessionAbsent(blocked);
    assert.ok(
      /verify/i.test(blocked.result.error),
      "Pending account login must explain verification.",
    );
    assert.equal((await http("/api/auth/me")).result.user, null);
    await http("/api/workspace", { status: 401 });
    const verification = privateLink(
      await latestMail(email, "verification"),
      "verify",
    );
    if (process.platform !== "win32") {
      for (const path of [join(directory, ".sat-studio-local"), mailDirectory])
        assert.equal(
          (await stat(path)).mode & 0o077,
          0,
          "Account and mailbox directories must be private.",
        );
    }
    const cli = await capture(
      process.execPath,
      ["scripts/local-mail.mjs", "--email=" + email],
      { cwd: directory, env: environment },
    );
    assert.equal(
      cli.code,
      0,
      "The local mailbox CLI must successfully read the isolated mailbox.",
    );
    assert.ok(
      /local/i.test(cli.stdout) &&
        /no email (?:was |is )?sent|not (?:actually )?sent/i.test(cli.stdout),
      "The CLI must describe local delivery without claiming that an email was sent.",
    );
    assert.ok(
      cli.stdout.includes(verification.href),
      "The private CLI must expose the usable fragment link.",
    );
    assert.ok(
      cli.stdout.includes(email),
      "The CLI must identify its requested test recipient.",
    );
    // CLI output intentionally contains the private link and is never printed.
    sessionAbsent(
      await http("/api/auth/verify-email", {
        method: "POST",
        body: { token: verification.token },
      }),
    );
    await http("/api/auth/verify-email", {
      method: "POST",
      status: 400,
      body: { token: verification.token },
    });
    const signedIn = await http("/api/auth/login", {
      method: "POST",
      body: { email, password: oldPassword },
    });
    assert.ok(signedIn.session, "A verified learner must be able to sign in.");
    const chatAccount = {cookie:signedIn.session,headers:{"X-SAT-Account":signedIn.result.user.id}};
    assert.deepEqual((await http("/api/student-chat",chatAccount)).result,
      {disabled:true,paused:true,posts:[]});
    await http("/api/student-chat",{...chatAccount,method:"POST",status:403,
      body:{action:"send",text:"This must remain unavailable."}});
    console.log("PASS: the default configuration hides chat and rejects even verified student writes.");
    assert.equal(
      (await http("/api/auth/me", { cookie: signedIn.session })).result.user
        .email,
      email,
    );
    console.log(
      "PASS: pending registration, denied pre-verification access, private local mail/CLI, one-time verification and login.",
    );

    await http("/api/auth/register", {
      method: "POST",
      status: 202,
      body: {
        name: "Pending Local Learner", invitation: await invite(pendingEmail),
        email: pendingEmail,
        password: oldPassword,
        role: "student",
      },
    });
    const beforeResend = (await allMail()).map((message) => message.id);
    const resendPending = await http("/api/auth/resend-verification", {
      method: "POST",
      body: { email: pendingEmail },
    });
    const resentMail = await latestMail(
      pendingEmail,
      "verification",
      beforeResend,
    );
    privateLink(resentMail, "verify");
    const afterResendCount = (await allMail()).length;
    const resendUnknown = await http("/api/auth/resend-verification", {
      method: "POST",
      body: { email: unknownEmail },
    });
    const resendVerified = await http("/api/auth/resend-verification", {
      method: "POST",
      body: { email },
    });
    assert.deepEqual(
      resendPending.result,
      resendUnknown.result,
      "Resend responses must not reveal whether an account exists.",
    );
    assert.deepEqual(
      resendPending.result,
      resendVerified.result,
      "Resend responses must not reveal whether an account is already verified.",
    );
    assert.equal(resendPending.result.emailDelivery, "local-outbox");
    assert.equal(
      (await allMail()).length,
      afterResendCount,
      "Unknown and already verified accounts must not create verification mail.",
    );
    const reset = await http("/api/auth/reset-request", {
      method: "POST",
      body: { email },
    });
    const recovery = privateLink(
      await latestMail(email, "password-reset"),
      "reset",
    );
    const beforeUnknownReset = (await allMail()).length;
    const resetUnknown = await http("/api/auth/reset-request", {
      method: "POST",
      body: { email: unknownEmail },
    });
    assert.deepEqual(
      reset.result,
      resetUnknown.result,
      "Password recovery responses must not reveal whether an account exists.",
    );
    assert.equal(reset.result.emailDelivery, "local-outbox");
    assert.equal((await allMail()).length, beforeUnknownReset);
    // Simulate revocation after a private link was issued. Neither the
    // old session nor an outstanding reset may bypass the suspension.
    const fixtureStore = new LocalFileStore(join(directory, ".sat-studio-local"));
    const userKey = "user:" + signedIn.result.user.id;
    const active = await fixtureStore.get(userKey);
    await fixtureStore.set(userKey, {...active, suspended:true});
    await http("/api/auth/reset-confirm", {
      method: "POST",status:400,
      body: { token: recovery.token, password: newPassword },
    });
    assert.equal((await http("/api/auth/me",{cookie:signedIn.session})).result.user,null);
    await fixtureStore.set(userKey, active);
    await http("/api/auth/reset-confirm", {
      method: "POST",
      body: { token: recovery.token, password: newPassword },
    });
    await http("/api/auth/reset-confirm", {
      method: "POST",
      status: 400,
      body: { token: recovery.token, password: oldPassword },
    });
    assert.equal(
      (await http("/api/auth/me", { cookie: signedIn.session })).result.user,
      null,
      "Changing a password must invalidate the pre-existing session.",
    );
    await http("/api/workspace", { status: 401, cookie: signedIn.session });
    await http("/api/auth/login", {
      method: "POST",
      status: 401,
      body: { email, password: oldPassword },
    });
    assert.ok(
      (
        await http("/api/auth/login", {
          method: "POST",
          body: { email, password: newPassword },
        })
      ).session,
      "The new password must work after recovery.",
    );
    console.log(
      "PASS: private resend without account enumeration, one-time password reset, session invalidation and changed credentials.",
    );

    const beforeGuards = (await allMail()).length;
    for (const headers of [
      { Host: "outside.example.test", Origin: "http://outside.example.test" },
      { "X-Forwarded-Host": "outside.example.test" },
    ]) {
      assert.equal(
        (await http("/api/auth/me", { headers })).result.emailDelivery,
        "unavailable",
        "A nonloopback or proxied request must not advertise a usable local mailbox.",
      );
    }
    await http("/api/auth/register", {
      // Next can reject the altered authority at its same-origin boundary
      // before the local-mail policy is reached. Both paths must fail closed.
      method: "POST",
      status: [403, 503],
      headers: {
        Host: "outside.example.test",
        Origin: "http://outside.example.test",
      },
      body: {
        name: "Rejected Remote Learner",
        email: "local-auth-blocked@example.test",
        password: oldPassword,
      },
    });
    await http("/api/auth/register", {
      method: "POST",
      status: 403,
      headers: { Origin: "http://outside.example.test" },
      body: {
        name: "Rejected Origin Learner",
        email: "local-auth-origin@example.test",
        password: oldPassword,
      },
    });
    assert.equal(
      (await allMail()).length,
      beforeGuards,
      "Rejected routing must not write a local verification message.",
    );
    console.log(
      "PASS: actual HTTP Host, forwarded-host and cross-origin guards leave local mail unchanged.",
    );

    let chromium;
    try {
      ({ chromium } = await import("playwright"));
    } catch (error) {
      if (
        error.code !== "ERR_MODULE_NOT_FOUND" &&
        error.code !== "MODULE_NOT_FOUND"
      )
        throw error;
    }
    if (chromium) {
      try {
        await access(chromium.executablePath());
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
        chromium = undefined;
      }
    }
    if (!chromium) {
      assert.ok(
        !requireBrowser,
        "Playwright and its existing Chromium are required for this invocation.",
      );
      console.log(
        "SKIP: browser subcase; Playwright Chromium is not installed. No browser was downloaded.",
      );
    } else {
      // Onboarding and dashboard requests run concurrently. Verify anonymous
      // denial and compile them before the browser's request timers start.
      for (const path of [
        "/api/account/entitlements",
        "/api/account/study-access",
        "/api/study-materials",
        "/api/account/display?role=student",
        "/api/exams/history",
        "/api/account/workspace-experience",
        "/api/access-requests",
        "/api/account/profile",
        "/api/account/plan",
        "/api/classrooms",
        "/api/dashboard/student-results",
        "/api/dashboard/student-todos",
        "/api/student/notifications",
        "/api/account/learning-feature?feature=mastery.recovery",
        "/api/consent-links?kind=parent",
        "/api/lessons",
        "/lessons/boundaries.webm",
        "/api/questions",
      ]) await http(path, { status: 401 });
      await http("/api/account/entitlements/preferences", { method: "PUT", body: {}, status: 401 });
      await http("/api/practice/grade", { method: "POST", body: {}, status: 401 });
      await http("/api/auth/setup", { method: "PUT", body: {}, status: 401 });
      // Compile the development page before starting the credential-bearing browser journey.
      const registration = await fetch(base + "/?entry=register", { signal: AbortSignal.timeout(240000) });
      assert.equal(registration.status, 200);
      await registration.arrayBuffer();
      browser = await chromium.launch({ headless: true });
      const contexts = [];
      const responseChecks = [];
      // Chromium can discard a response body when a test leaves the current document.
      // Complete all credential checks before navigating away from an auth transition.
      const finishAuthChecks = async page => {
        await page.waitForLoadState("networkidle");
        await Promise.all(responseChecks);
      };
      const openPage = async (locale="en-US") => {
        const context = await browser.newContext({
          locale, baseURL: base,
          viewport: { width: 1365, height: 950 },
        });
        contexts.push(context);
        const inspected = new WeakSet();
        let offline = false;
        await context.route("**/*", async (route) => {
          const request = route.request();
          const url = new URL(request.url());
          if (url.origin !== base) return route.abort();
          const read = request.method() === "GET";
          const sessionRead = url.pathname === "/api/auth/me" && read;
          if (offline || (!sessionRead && url.pathname !== "/api/auth/setup"))
            return route.continue();
          // Session and setup transitions can replace the document before
          // Chromium retains the body. Inspect the real bytes before forwarding
          // them unchanged. Never retry writes or print request headers.
          try {
            const response = await route.fetch({ maxRedirects: 0, maxRetries: read ? 2 : 0 });
            assertSafeBody(await response.text(), "Browser authentication response");
            inspected.add(request);
            await route.fulfill({ response });
          } catch {
            browserIssues.push("credential check failed for " + url.pathname);
            await route.abort().catch(() => {});
          }
        });
        const page = await context.newPage();
        page.setDefaultTimeout(30000);
        // A cold dev navigation can compile routes while the other test device reconnects.
        page.setDefaultNavigationTimeout(90000);
        page.on("pageerror", (error) => browserIssues.push("page runtime"));
        page.on("request", (request) =>
          observedRequestUrls.push(request.url()),
        );
        page.on("response", (response) => {
          if (inspected.has(response.request())) return;
          if (!new URL(response.url()).pathname.startsWith("/api/auth/"))
            return;
          responseChecks.push(
            response
              .text()
              .then((text) => {
                assertSafeBody(text, "Browser authentication response");
              })
              .catch((error) => {
                browserIssues.push(error.name === "AssertionError" ? "auth response assertion" :
                  "auth response read " + new URL(response.url()).pathname);
              }),
          );
        });
        return { page, context, async setOffline(value) {
          offline = value;
          await context.setOffline(value);
        } };
      };
      const snap = async (page, name, fullPage = true) => {
        if (!artifactDir) return;
        await mkdir(artifactDir, { recursive: true });
        await page.screenshot({
          path: join(artifactDir, name + ".png"),
          fullPage,
          style: "nextjs-portal { display: none !important; }",
        });
      };
      {
        const { page: guardian } = await openPage();
        const address="guardian-onboarding@example.test";
        const token=await invite(address,"parent");
        const url="/?entry=register#invite="+token;
        const next=()=>guardian.getByRole("button",{name:"Continue",exact:true}).click();
        const restore=async()=>{
          await guardian.waitForFunction(()=>!!sessionStorage.getItem("sat-registration-v1"));
          const storage=await guardian.evaluate(()=>JSON.stringify([sessionStorage,localStorage]));
          assert.ok(!storage.includes(oldPassword)&&!storage.includes(token));
          await finishAuthChecks(guardian);
          await guardian.goto("/?entry=login",{waitUntil:"networkidle"});
          await finishAuthChecks(guardian);
          await guardian.goto(url,{waitUntil:"networkidle"});
          await guardian.getByRole("button",{name:"Resume registration"}).click();
          assert.equal(await guardian.locator("#auth-password").inputValue(),"");
          assert.equal(await guardian.locator("#auth-email").inputValue(),address);
          await guardian.locator("#auth-password").fill(oldPassword);
          await guardian.getByLabel("Confirm password",{exact:true}).fill(oldPassword);
          await next();
        };
        await guardian.goto(url,{waitUntil:"networkidle",timeout:120000});
        await guardian.locator("#auth-email").fill(address);
        await guardian.getByRole("checkbox",{name:/Remember my answers/}).check();
        await restore();
        const parent=guardian.getByRole("button",{name:"Parent",exact:true});
        await parent.click();
        await restore();
        assert.equal(await parent.getAttribute("aria-pressed"),"true");
        await next();
        await guardian.getByLabel("Full name",{exact:true}).fill("Private Guardian");
        await guardian.getByLabel(/Family study goal/).fill("Discuss practice on Friday");
        await restore();
        assert.equal(await guardian.getByLabel(/Family study goal/).inputValue(),"Discuss practice on Friday");
        await next();
        const confirm=guardian.getByRole("checkbox",{name:/learner access requires/});
        await confirm.check();
        await restore();
        assert.equal(await confirm.isChecked(),false);
        await confirm.check();
        await next();
        await guardian.getByRole("heading",{name:"Verify your local account"}).waitFor();
        assert.equal(await guardian.evaluate(()=>sessionStorage.getItem("sat-registration-v1")),null);
        await finishAuthChecks(guardian);
        await guardian.goto(privateLink(await latestMail(address,"verification"),"verify").href);
        await guardian.getByRole("heading",{name:"Email verified"}).waitFor();
        await finishAuthChecks(guardian);
        await guardian.goto("/?entry=login");
        await guardian.locator("#auth-email").fill(address);
        await guardian.locator("#auth-password").fill(oldPassword);
        const loginResponse = guardian.waitForResponse(r=>new URL(r.url()).pathname==="/api/auth/login" && r.request().method()==="POST");
        await guardian.locator("#auth-password").press("Enter");
        const signedIn = await loginResponse;
        assert.equal(signedIn.status(),200);
        const owner=(await signedIn.json()).user;
        assert.equal(owner.role,"parent");
        const verifyGuardian = async () => {
          const current=await guardian.evaluate(async()=> (await (await fetch("/api/auth/me")).json()).user);
          assert.equal(current?.role,"parent");
          assert.equal(current.id,owner.id);
        };
        await finishAuthChecks(guardian);
        await verifyGuardian();
        await finishAuthChecks(guardian);
        await guardian.reload({waitUntil:"networkidle"});
        await verifyGuardian();
        const links=await guardian.evaluate(async()=> (await fetch("/api/consent-links?kind=parent",{headers:{"x-sat-request":"1"}})).json());
        assert.equal(links.error,undefined);
        assert.deepEqual(links.links,[]);
        await finishAuthChecks(guardian);
        await guardian.close();
        console.log("PASS: invited guardian resumes account, role, profile and goals, verifies, signs in and reloads without learner access.");
      }
      const { page, context } = await openPage();
      const uiEmail = "local-auth-browser@example.test";
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
      const signupUrl="/?entry=register#invite="+await invite(uiEmail);
      {
        const { page: learner } = await openPage("ar-EG");
        const next=()=>learner.getByRole("button",{name:"Continue",exact:true}).click();
        const resume=async()=>{
          await learner.waitForFunction(()=>!!sessionStorage.getItem("sat-registration-v1"));
          await finishAuthChecks(learner);
          await learner.goto("/?entry=login&google=failed",{waitUntil:"networkidle"});
          await learner.getByText(/Google sign-in didn’t finish/).waitFor();
          await finishAuthChecks(learner);
          await learner.goto(signupUrl,{waitUntil:"networkidle"});
          await learner.getByRole("button",{name:"Resume registration"}).click();
          assert.equal(await learner.locator("#auth-password").inputValue(),"");
          assert.equal(await learner.locator("#auth-email").inputValue(),uiEmail);
          await learner.locator("#auth-password").fill(oldPassword);
          await learner.getByLabel("Confirm password",{exact:true}).fill(oldPassword);
          await next();
        };
        await learner.goto(signupUrl,{waitUntil:"networkidle"});
        await learner.locator("#auth-email").fill(uiEmail);
        await learner.getByRole("checkbox",{name:/Remember my answers/}).check();
        await resume();
        const student=learner.getByRole("button",{name:/^Student(?:\s|$)/});
        await student.click();
        await resume();
        assert.equal(await student.getAttribute("aria-pressed"),"true");
        await next();
        await learner.getByLabel("Full name",{exact:true}).fill("Local Browser Learner");
        await learner.getByLabel("Grade",{exact:true}).selectOption("Grade 11");
        await resume();
        assert.equal(await learner.getByLabel("Grade",{exact:true}).inputValue(),"Grade 11");
        await next();
        await learner.getByRole("heading",{name:"Your study goals"}).waitFor();
        await finishAuthChecks(learner);
        await learner.getByRole("button",{name:"Sign in",exact:true}).click();
        await learner.getByRole("button",{name:"Create account",exact:true}).click();
        await learner.getByRole("button",{name:"Discard draft",exact:true}).click();
        assert.equal(await learner.evaluate(()=>sessionStorage.getItem("sat-registration-v1")),null);
        assert.equal(await learner.locator("#auth-email").inputValue(),"");
        await learner.getByLabel("Private invitation link").fill(signupUrl);
        await learner.getByRole("button",{name:"Use a different invitation"}).click();
        assert.equal(await learner.getByLabel("Private invitation link").inputValue(),"");
        await learner.getByLabel("Private invitation link").fill(signupUrl);
        await learner.locator("#auth-email").fill(uiEmail);
        await learner.locator("#auth-password").fill(oldPassword);
        await learner.getByLabel("Confirm password",{exact:true}).fill(oldPassword);
        await next();
        await next();
        assert.equal(await learner.getByLabel("Full name",{exact:true}).inputValue(),"");
        assert.equal(await learner.getByLabel("Grade",{exact:true}).inputValue(),"");
        await finishAuthChecks(learner);
        await learner.close();
        console.log("PASS: interrupted student account, role and profile resume after Google cancellation redirects.");
      }
      await page.goto(signupUrl, {
        waitUntil: "domcontentloaded",
        timeout: 90000,
      });
      await page
        .getByRole("heading", {
          name: "Create your account",
          exact: true,
        })
        .waitFor();
      const auth = page.locator(".platinum-auth");
      const card = auth.locator(".auth-card");
      const authViewport = page.viewportSize() ?? { width: 1280, height: 900 };
      await page.waitForFunction(() => document.documentElement.dataset.publicTheme === "light");
      assert.equal(await auth.evaluate(node => getComputedStyle(node).backgroundColor), "rgb(250, 250, 248)");
      assert.match(await card.evaluate(node => getComputedStyle(node).backgroundImage), /linear-gradient/);
      const checkOpenTimeline = async () => {
        const links = auth.getByRole("navigation", {name:"Account policies"}).getByRole("link");
        assert.equal(await links.count(), 2);
        assert.ok(await links.evaluateAll(nodes => nodes.every(link => {
          const rect = link.getBoundingClientRect();
          return rect.width >= 24 && rect.height >= 24;
        })), "Policy links meet the minimum pointer target size");
        // A focused radio can pull the viewport back to the bottom during reflow.
        await page.locator("#auth-step-heading").focus();
        await page.evaluate(async()=>{
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
          window.scrollTo({top:0,behavior:"instant"});
        });
        await page.waitForFunction(()=>{
          const rail=document.querySelector(".platinum-auth-stepbar");
          return window.scrollY===0 && rail?.dataset.pinned==="false" && getComputedStyle(rail).backgroundColor==="rgba(0, 0, 0, 0)";
        });
        const geometry = await auth.evaluate(root => {
          const header = root.querySelector(".platinum-auth-header");
          const rail = root.querySelector(".platinum-auth-stepbar");
          const timeline = rail?.querySelector(".platinum-step-timeline");
          const line = timeline?.querySelector(".platinum-step-track");
          const form = root.querySelector(".auth-card");
          const nodes = Array.from(timeline?.querySelectorAll(".platinum-step-number") ?? []);
          const buttons = Array.from(timeline?.querySelectorAll("li button") ?? []);
          if (!header || !rail || !timeline || !line || !form || nodes.length < 2) return null;
          const h=header.getBoundingClientRect(), r=rail.getBoundingClientRect(), t=timeline.getBoundingClientRect(), f=form.getBoundingClientRect(), l=line.getBoundingClientRect();
          const first=nodes[0].getBoundingClientRect(), last=nodes[nodes.length-1].getBoundingClientRect();
          const transparent = element => {
            const style=getComputedStyle(element);
            return style.backgroundImage==="none" && style.backgroundColor==="rgba(0, 0, 0, 0)" && parseFloat(style.borderTopWidth)===0;
          };
          return {
            separate:rail.previousElementSibling===header && !form.contains(rail),
            railWidth:r.width,
            pageWidth:root.getBoundingClientRect().width,
            upperGap:t.top-h.bottom,
            lowerGap:f.top-t.bottom,
            open:transparent(rail)&&getComputedStyle(rail).backdropFilter==="none"&&transparent(timeline)&&buttons.every(transparent),
            sticky:getComputedStyle(rail).position==="sticky"&&getComputedStyle(rail).top==="0px",
            aligned:Math.abs(l.left-(first.left+first.width/2))<=1.5 &&
              Math.abs(l.right-(last.left+last.width/2))<=1.5 &&
              nodes.every(node=>{const n=node.getBoundingClientRect();return Math.abs(l.top+l.height/2-(n.top+n.height/2))<=1.5;}),
            count:nodes.length,
            step:Number(rail.dataset.step),
            fill:parseFloat(line.firstElementChild.style.width),
          };
        });
        assert.ok(geometry?.separate,"Stepper must remain independent of the header and form.");
        assert.ok(Math.abs(geometry.railWidth-geometry.pageWidth)<=1,"Stepper region must span the page.");
        assert.ok(geometry.upperGap>=12&&geometry.lowerGap>=12,"Visible space above and below the timeline is required.");
        assert.ok(geometry.open,"Design A must not use an enclosing panel or individual card backgrounds.");
        assert.ok(geometry.sticky,"The open registration timeline must use sticky positioning.");
        assert.ok(geometry.aligned,"The timeline must connect the centers of the first and last circles.");
        assert.equal(geometry.fill,(geometry.step-1)/(geometry.count-1)*100,"Progress must reach the active node.");
      };
      const checkStickyTimeline = async () => {
        const initial=await auth.evaluate(root=>{
          const rail=root.querySelector(".platinum-auth-stepbar");
          const start=rail.getBoundingClientRect().top+window.scrollY;
          const max=document.documentElement.scrollHeight-window.innerHeight;
          const target=Math.min(max,start+80);
          window.scrollTo({top:target,behavior:"instant"});
          return {start,target};
        });
        assert.ok(initial.target>=initial.start+1,"Test viewport must allow scrolling past the original timeline position.");
        await page.waitForFunction(()=>Math.abs(document.querySelector(".platinum-auth-stepbar").getBoundingClientRect().top)<=1);
        const pinned=auth.locator(".platinum-auth-stepbar");
        await pinned.locator(".platinum-step-timeline").waitFor({state:"visible"});
        await page.waitForFunction(()=>document.querySelector(".platinum-auth-stepbar")?.dataset.pinned==="true");
        assert.equal(await pinned.evaluate(node=>getComputedStyle(node).backgroundColor),
          await auth.evaluate(node=>getComputedStyle(node).backgroundColor),"Scrolling text must be masked by the page canvas.");
        assert.equal(await pinned.locator(".platinum-step-summary").count(),0,"No visible progress summary should be rendered.");
        assert.ok(await pinned.evaluate(node=>{
          const r=node.getBoundingClientRect();
          const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
          return r.bottom<window.innerHeight&&!!hit&&node.contains(hit);
        }),"Sticky progress must remain visible above the scrolling form.");
        await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
      };
      await checkOpenTimeline();
      await page.setViewportSize({width:authViewport.width,height:Math.min(authViewport.height,480)});
      await checkStickyTimeline();
      await page.setViewportSize(authViewport);
      await snap(page, "platinum-auth-signup-light");
      await page.getByRole("button", { name: "Switch to dark mode" }).click();
      await page.waitForFunction(() => document.documentElement.dataset.publicTheme === "dark");
      await finishAuthChecks(page);
      await page.reload({waitUntil:"domcontentloaded"});
      await page.getByRole("heading", {name:"Create your account",exact:true}).waitFor();
      await page.waitForFunction(() => document.documentElement.dataset.publicTheme === "dark");
      assert.equal(await auth.evaluate(node => getComputedStyle(node).backgroundColor), "rgb(16, 17, 18)");
      await page.setViewportSize({width:320,height:720});
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2),"Signup must fit a narrow phone.");
      // Measure the widest frame even when the entry animation finished before the resize.
      const entryWidth = await card.locator(".platinum-registration-panel").evaluate(panel => {
        const entry = panel.getAnimations().find(animation => animation.animationName === "platinum-step-forward");
        if (!entry) throw new Error("Expected the signup panel to animate when motion is enabled.");
        entry.currentTime = 0;
        const width = document.documentElement.scrollWidth;
        entry.finish();
        return width;
      });
      assert.equal(entryWidth, page.viewportSize().width, `Signup expands to ${entryWidth}px at the start of its animation.`);
      await page.emulateMedia({reducedMotion:"reduce"});
      assert.equal(await auth.locator(".public-ambient__wave--back").evaluate(node=>getComputedStyle(node).animationName),"none");
      await page.emulateMedia({reducedMotion:"no-preference"});
      await checkOpenTimeline();
      await page.setViewportSize({width:320,height:380});
      await checkStickyTimeline();
      await page.setViewportSize({width:320,height:720});
      await snap(page,"platinum-auth-signup-dark-mobile");
      await page.setViewportSize(authViewport);
      const stepbar=auth.getByRole("navigation",{name:"Account creation progress"});
      assert.equal(await stepbar.evaluate(node=>node.previousElementSibling?.classList.contains("platinum-auth-header")),true);
      assert.ok(await stepbar.evaluate(node=>Math.abs(node.getBoundingClientRect().width-node.parentElement.getBoundingClientRect().width)<=1),"Stepper must span the full page.");

      // Reload removes the invitation fragment. Re-enter the private link,
      // never persist it as part of the recoverable answers.
      const provideInvitation=async()=>{
        const field=card.getByLabel("Private invitation link");
        if (await field.isVisible()) await field.fill(signupUrl);
      };
      await provideInvitation();
      const nextStep=()=>card.getByRole("button",{name:"Continue",exact:true}).click();
      const enterCredentials=async()=>{
        await page.locator("#auth-password").fill(oldPassword);
        await page.getByLabel("Confirm password",{exact:true}).fill(oldPassword);
        await nextStep();
      };
      await card.getByLabel("Email address",{exact:true}).fill(uiEmail);
      await page.getByRole("button",{name:"Show password",exact:true}).click();
      assert.equal(await page.locator("#auth-password").getAttribute("type"),"text");
      await page.getByRole("button",{name:"Hide password",exact:true}).click();
      assert.equal(await page.locator("#auth-password").getAttribute("type"),"password");
      await page.locator("#auth-password").fill(oldPassword);
      await page.getByLabel("Confirm password", { exact: true }).fill(oldPassword+"-mismatch");
      await page.getByRole("button",{name:"Continue",exact:true}).click();
      await card.getByRole("alert").filter({hasText:"Your passwords do not match."}).waitFor();
      await page
        .getByLabel("Confirm password", { exact: true })
        .fill(oldPassword);
      assert.equal(await card.locator('.platinum-auth-password-checks > [data-met="true"]').count(),2);

      await nextStep();
      await card.getByRole("heading",{name:"Choose your role"}).waitFor();
      await stepbar.getByRole("button",{name:"Return to step 1: Account",exact:true}).click();
      assert.equal(await page.locator("#auth-password").inputValue(),"");
      await enterCredentials();
      for(const [role,profileLabel,guide] of [
        ["Tutor","Full name","Prepare your teaching workspace."],
        ["Instructor","Full name","Prepare your teaching workspace."],
        ["Parent","Full name","Connect with your learner."],
        ["Learning center","Learning center name","Set up your learning center."],
      ]){
        const option=card.getByRole("button",{name:new RegExp("^"+role+"(?:\\s|$)")});
        await option.click();
        assert.equal(await option.getAttribute("aria-pressed"),"true");
        assert.equal(await stepbar.locator("li").count(),5);
        await checkOpenTimeline();
        assert.equal(await stepbar.locator('li[data-state="upcoming"] button:disabled').count(),3);
        await card.getByRole("button",{name:"Continue",exact:true}).click();
        await card.getByLabel(profileLabel,{exact:true}).fill("Local Browser Learner");
        assert.equal(await card.getByLabel(/preferred language/i).count(),0);
        assert.equal(await card.locator('option[value="ar"]').count(),0);
        await card.getByRole("button",{name:"Continue",exact:true}).click();
        await card.getByRole("heading",{name:guide,exact:true}).waitFor();
        assert.equal(await card.getByLabel("Target score",{exact:true}).count(),0);
        await card.getByRole("button",{name:"Continue",exact:true}).click();
        await card.getByRole("heading",{name:guide,exact:true}).waitFor();
        const review = card.getByRole("checkbox");
        assert.ok(await review.evaluate(input => input.required && input.validity.valueMissing));
        // Let the panel settle after native validation before clicking the checkbox.
        await card.locator(".platinum-registration-panel").evaluate(panel =>
          Promise.all(panel.getAnimations().map(animation => animation.finished.then(() => true))),
        );
        await review.check();
        assert.ok(await review.isChecked());

        await stepbar.getByRole("button",{name:"Return to step 2: Role",exact:true}).click();
        assert.equal(await card.locator(".platinum-registration-panel").getAttribute("data-direction"),"backward");
      }
      await card.getByRole("button",{name:/^Student(?:\s|$)/}).click();
      assert.equal(await stepbar.locator("li").count(),5);
      await checkOpenTimeline();
      await card.getByRole("button",{name:"Continue",exact:true}).click();
      assert.match(await stepbar.locator("[aria-current=step]").innerText(),/Profile/);
      assert.equal(await stepbar.getByRole("status").textContent(),"Profile");
      await checkOpenTimeline();
      await card.getByLabel("Full name",{exact:true}).fill("");
      await card.getByRole("button",{name:"Continue",exact:true}).click();
      assert.equal(await stepbar.getAttribute("data-step"),"3");
      await card.getByLabel("Full name",{exact:true}).fill("Local Browser Learner");

      await card.getByLabel("Grade",{exact:true}).selectOption("Grade 11");
      assert.equal(await card.getByLabel(/preferred language/i).count(),0);
      assert.equal(await card.locator('option[value="ar"]').count(),0);
      assert.doesNotMatch(await card.innerText(),/interface currently uses English/i);
      await card.getByLabel("Country",{exact:true}).selectOption("EG");
      await card.getByText("Academic details and draft options",{exact:true}).click();
      await card.getByRole("checkbox",{name:/Remember my answers/}).check();
      const avatar=card.getByLabel("Choose profile photo");
      await avatar.setInputFiles(join(source,"public","auth-laptop.webp"));
      await card.getByRole("button",{name:"Remove photo"}).waitFor();
      assert.equal(await page.evaluate(()=>JSON.stringify(sessionStorage).includes("data:image/")),false);
      await card.getByLabel("SAT experience (optional)",{exact:true}).selectOption("previously-tested");
      await card.getByLabel("Graduation year (optional)",{exact:true}).fill("2028");
      await nextStep();
      await card.getByRole("heading",{name:"Your study goals"}).waitFor();
      const focusMath=card.getByRole("checkbox",{name:"Math",exact:true});
      const focusReading=card.getByRole("checkbox",{name:"Reading and Writing",exact:true});
      await focusMath.uncheck();
      await focusReading.uncheck();
      await nextStep();
      await card.getByRole("alert").filter({hasText:"Choose at least one area"}).waitFor();
      await focusMath.check();
      await card.getByText("Section goals and previous scores",{exact:true}).click();
      assert.equal(await card.locator(".platinum-registration-panel").getAttribute("data-direction"),"forward");
      await card.getByLabel("Reading & Writing goal",{exact:true}).fill("650");
      await card.getByLabel("Math goal",{exact:true}).fill("710");
      await card.getByLabel("Target score",{exact:true}).selectOption("1350");
      await card.getByRole("button",{name:"Continue",exact:true}).click();
      await card.getByRole("alert").filter({hasText:"Together they must equal your target"}).waitFor();
      await card.getByLabel("Math goal",{exact:true}).fill("700");
      await page.setViewportSize({width:360,height:780});
      await card.getByRole("alert").filter({hasText:"Together they must equal your target"}).waitFor({state:"hidden"});
      await card.getByLabel("Target score",{exact:true}).evaluate(node=>{
        const rail=document.querySelector(".platinum-auth-stepbar");
        window.scrollBy({top:node.getBoundingClientRect().top-rail.offsetHeight-54,behavior:"instant"});
      });
      await page.locator('.platinum-auth-stepbar[data-pinned="true"]').waitFor();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await snap(page,"onboarding-section-goals-mobile",false);
      await page.setViewportSize(authViewport);
      assert.equal(await card.getByLabel("Previous Math score",{exact:true}).count(),0);
      await card.getByRole("checkbox",{name:"I have a previous SAT or practice score",exact:true}).check();
      await card.getByText("Import one result from JSON",{exact:true}).click();
      const report=card.getByLabel("Score report JSON",{exact:true});
      const upload=text=>report.setInputFiles({name:"result.json",mimeType:"application/json",buffer:Buffer.from(text)});
      await upload('{"role":"admin"}');
      await card.getByRole("alert").filter({hasText:"Choose a valid SAT result"}).waitFor();
      await upload(JSON.stringify({source:"Official SAT",date:"2025-06-07",rw:530,math:630}));
      await card.getByRole("button",{name:"Use these scores"}).waitFor();
      assert.equal(await card.getByLabel("Previous Math score",{exact:true}).inputValue(),"");
      await card.getByRole("button",{name:"Use these scores"}).click();
      assert.equal(await card.getByLabel("Previous Math score",{exact:true}).inputValue(),"630");
      assert.equal(await report.inputValue(),"");
      await card.getByLabel("Previous test source",{exact:true}).selectOption("Official SAT");
      await card.getByLabel("Previous test source",{exact:true}).selectOption("Bluebook practice");
      await card.getByLabel("Previous test date",{exact:true}).fill("2025-06-07");
      await card.getByLabel("Previous Reading & Writing score",{exact:true}).fill("540");
      await card.getByLabel("Previous Math score",{exact:true}).fill("620");
      await card.getByRole("button",{name:"Previous",exact:true}).click();
      assert.equal(await card.getByLabel("Full name",{exact:true}).inputValue(),"Local Browser Learner");

      await card.getByRole("button",{name:"Remove photo"}).click();
      assert.equal(await card.getByLabel("Grade",{exact:true}).inputValue(),"Grade 11");
      assert.equal(await card.getByLabel(/preferred language/i).count(),0);
      assert.equal(await card.getByLabel("Country",{exact:true}).inputValue(),"EG");
      await card.getByText("Academic details and draft options",{exact:true}).click();
      assert.equal(await card.getByLabel("Graduation year (optional)",{exact:true}).inputValue(),"2028");
      assert.equal(await card.getByLabel("SAT experience (optional)",{exact:true}).inputValue(),"previously-tested");
      await card.getByRole("button",{name:"Continue",exact:true}).click();
      assert.equal(await card.getByLabel("Target score",{exact:true}).inputValue(),"1350");
      assert.equal(await card.getByLabel("Previous Math score",{exact:true}).inputValue(),"620");
      await card.getByRole("checkbox",{name:"I have a previous SAT or practice score",exact:true}).uncheck();
      assert.equal(await card.getByLabel("Previous Math score",{exact:true}).count(),0);
      await card.getByRole("checkbox",{name:"I have a previous SAT or practice score",exact:true}).check();
      assert.equal(await card.getByLabel("Previous Math score",{exact:true}).inputValue(),"620");
      await card.getByLabel("Test date",{exact:true}).fill("2090-03-10");
      await card.getByText(studyPreferencesLabel,{exact:true}).click();
      await card.getByLabel("How I like to learn").selectOption("mixed");
      await card.getByLabel("Explanations").selectOption("steps");
      await card.getByRole("button",{name:"45 min",exact:true}).click();
      await card.getByRole("button",{name:"Sat",exact:true}).click();
      await card.getByText("270 min / week",{exact:true}).waitFor();
      const roadmap = card.locator(".study-roadmap");
      await roadmap.locator("summary").press("Enter");
      await roadmap.getByText(/6 sessions of 45 minutes/).waitFor();
      assert.match(await roadmap.innerText(), /1350 goal/);
      assert.equal(await roadmap.locator("time").getAttribute("datetime"), "2090-03-10");
      await roadmap.locator("summary").press("Space");
      assert.equal(await roadmap.locator("ol").isVisible(), false);
      await page.emulateMedia({reducedMotion:"reduce"});
      assert.equal(await card.locator(".platinum-registration-panel").evaluate(node=>getComputedStyle(node).animationName),"none");
      await page.emulateMedia({reducedMotion:"no-preference"});
      await page.evaluate(()=>window.scrollTo(0,0));
      await snap(page,"platinum-student-study-routine");
      const storedDraft=await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]));
      assert.ok(!storedDraft.includes(oldPassword),"No password in browser storage.");
      await page.evaluate((dual) => {
        const stored = JSON.parse(sessionStorage.getItem("sat-registration-v1"));
        if ("language" in stored.draft.profile) throw Error("Unexpected language preference");
        stored.draft.profile.language = "ar";
        // Resume an unfinished signup from a build that offered both layouts.
        if (!dual) stored.draft.workspace = "dynamic";
        sessionStorage.setItem("sat-registration-v1", JSON.stringify(stored));
      }, dynamicWorkspaceEnabled);
      // Simulate the provider cancellation redirect without contacting Google.
      await finishAuthChecks(page);
      await page.goto("/?entry=login&google=failed");
      await page.getByText(/Google sign-in didn’t finish/).waitFor();
      await page.getByRole("button",{name:"Create account",exact:true}).click();
      await card.getByRole("button",{name:"Resume registration",exact:true}).waitFor();
      // Recover an existing account in this tab before resuming the invited signup.
      await http("/api/auth/reset-request",{method:"POST",body:{email}});
      const link=privateLink(await latestMail(email,"password-reset"),"reset");
      await finishAuthChecks(page);
      await page.goto(link.href);
      await page.getByLabel("New password",{exact:true}).fill(newPassword);
      await page.getByLabel("Confirm new password",{exact:true}).fill(newPassword);
      await page.getByRole("button",{name:"Set new password",exact:true}).click();
      await page.getByRole("heading",{name:"Password reset successful"}).waitFor();
      assert.equal(await page.evaluate(()=>JSON.parse(sessionStorage.getItem("sat-registration-v1")).draft.target),"1350");
      // Reopen the private invitation. The draft must never retain its token.
      await finishAuthChecks(page);
      await page.goto(signupUrl, { waitUntil: "networkidle" });
      await Promise.all(responseChecks);
      await page.reload();
      await card.getByRole("button",{name:"Resume registration",exact:true}).click();
      await provideInvitation();

      await card.getByRole("heading",{name:"Create your account"}).waitFor();
      assert.equal(await page.locator("#auth-password").inputValue(),"");
      assert.equal(await page.getByLabel("Confirm password",{exact:true}).count(),0);
      assert.equal(await card.getByLabel("Email address",{exact:true}).inputValue(),uiEmail);
      await enterCredentials();
      await card.getByRole("heading",{name:"Your study goals"}).waitFor();
      assert.equal(await focusReading.isChecked(),false);
      assert.equal(await page.evaluate(() =>
        "language" in JSON.parse(sessionStorage.getItem("sat-registration-v1")).draft.profile), false);
      assert.equal(await focusMath.isChecked(),true);
      assert.equal(await stepbar.getByRole("status").textContent(),"Goals");
      await card.getByText(studyPreferencesLabel,{exact:true}).click();
      await card.getByText("270 min / week",{exact:true}).waitFor();
      assert.equal(await card.getByLabel("How I like to learn").inputValue(),"mixed");
      const aiChoice = card.getByRole("radio", { name: "AI Workspace", exact: true });
      const dynamicChoice = card.getByRole("radio", { name: "Dynamic Workspace", exact: true });
      if (dynamicWorkspaceEnabled) {
        assert.ok(await aiChoice.isChecked(), "New registrations select AI Workspace by default.");
        await aiChoice.focus();
        await aiChoice.press("ArrowRight");
        assert.ok(await dynamicChoice.isChecked(), "The workspace picker supports radio-group keyboard navigation.");
      } else {
        await assertNoWorkspacePicker(page);
        assert.equal(await page.evaluate(() =>
          JSON.parse(sessionStorage.getItem("sat-registration-v1")).draft.workspace), "dynamic");
      }
      await page.setViewportSize({width:320,height:760});
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2),"Study preferences must fit a narrow phone.");
      await checkOpenTimeline();
      await snap(page, "student-study-preferences-dark-mobile");
      await page.setViewportSize(authViewport);
      await page.getByRole("button", { name: "Switch to light mode" }).click();
      await page.waitForFunction(() => document.documentElement.dataset.publicTheme === "light");
      await snap(page, "student-study-preferences-light-desktop");

      await card.getByRole("button",{name:"Previous",exact:true}).click();
      assert.equal(await card.getByRole("button",{name:"Remove photo"}).count(),0);
      await avatar.setInputFiles(join(source,"public","auth-graduation.webp"));
      await card.getByRole("button",{name:"Remove photo"}).waitFor();
      await nextStep();
      await card.getByText(studyPreferencesLabel,{exact:true}).click();
      if (dynamicWorkspaceEnabled)
        assert.ok(await dynamicChoice.isChecked(), "Returning to workspace selection must preserve the registration draft.");
      else await assertNoWorkspacePicker(page);
      await checkOpenTimeline();
      await nextStep();
      await page
        .getByRole("heading", {
          name: "Verify your local account",
          exact: true,
        })
        .waitFor();
      const signupCopy = await page.locator("#auth-main").innerText();
      assert.ok(
        signupCopy.includes("saved to the local development mailbox"),
        "Local signup must explain where its verification message was saved.",
      );
      assert.ok(
        signupCopy.includes("npm run mail:local"),
        "Local signup must provide the actual mailbox-reading command.",
      );
      assert.ok(
        /no email was sent/i.test(signupCopy) &&
          !/we sent a one-time/i.test(signupCopy),
        "Local signup must not claim external email delivery.",
      );
      assert.ok(
        !(await context.cookies()).some(
          (cookie) => cookie.name === "sat_session_next",
        ),
        "Browser signup must remain signed out before verification.",
      );
      await snap(page, "local-auth-verification-mailbox");
      const uiVerification = privateLink(
        await latestMail(uiEmail, "verification"),
        "verify",
      );
      await finishAuthChecks(page);
      await page.goto(uiVerification.href, { waitUntil: "domcontentloaded" });
      await page
        .getByRole("heading", { name: "Email verified", exact: true })
        .waitFor();
      assert.equal(
        new URL(page.url()).hash,
        "",
        "Consumed verification fragments must leave the address bar.",
      );
      assert.equal(new URL(page.url()).searchParams.get("token"), null);
      assert.ok(!await page.evaluate(token=>JSON.stringify(history.state??{}).includes(token),uiVerification.token));
      await http("/api/auth/verify-email", {
        method: "POST",
        status: 400,
        body: { token: uiVerification.token },
      });
      await page
        .getByRole("button", { name: "Continue to sign in", exact: true })
        .click();
      await page.getByLabel("Email address", { exact: true }).fill(uiEmail);
      await page.locator("#auth-password").fill(oldPassword);
      await finishAuthChecks(page);
      const [studentLogin] = await Promise.all([
        page.waitForResponse(r => new URL(r.url()).pathname === "/api/auth/login" &&
          r.request().method() === "POST"),
        page.getByRole("button", { name: "Sign in", exact: true }).click(),
      ]);
      assert.equal(studentLogin.status(), 200, "Verified student sign-in failed.");
      const studentSession = (await studentLogin.json()).user;
      assert.equal(studentSession.role, "student");
      assert.equal(studentSession.setup?.stage, "ready");
      console.log("PASS: verified student login returned the expected onboarding stage.");
      await page.getByRole("heading",{name:"Your workspace is ready"}).waitFor();
      await page.getByText("Student · Grade 11",{exact:true}).waitFor();
      await page.getByText(/Target score.*1350/).waitFor();
      assert.equal(await stepbar.getAttribute("data-step"),"5");
      if (!dynamicWorkspaceEnabled) await assertNoWorkspacePicker(page);
      await snap(page,"onboarding-workspace-ready");
      await page.getByRole("button",{name:"Review my SAT roadmap"}).click();
      await page.getByText("Study focus · Math",{exact:true}).waitFor();
      await page.getByText("Country · Egypt",{exact:true}).waitFor();
      await page.getByRole("heading",{name:"Your SAT roadmap"}).waitFor();
      await page.getByText(/Self-reported: Bluebook practice.*1160/).waitFor();
      await page.getByText("270 min",{exact:true}).waitFor();
      await page.getByText("Seven-day preview",{exact:true}).waitFor();
      await page.getByText(/Section goals.*650.*700/).waitFor();
      assert.equal(await page.evaluate(()=>sessionStorage.getItem("sat-registration-v1")),null);
      await snap(page,"onboarding-roadmap");
      await page.getByRole("button",{name:"Appearance and plan"}).click();
      await page.getByRole("heading",{name:"Your plan benefits"}).waitFor();
      await finishAuthChecks(page);
      await page.reload();
      await page.getByRole("heading",{name:"Your plan benefits"}).waitFor();
      await page.getByRole("button",{name:"Previous",exact:true}).click();
      await page.getByRole("heading",{name:"Your SAT roadmap"}).waitFor();
      await page.getByRole("button",{name:"Appearance and plan"}).click();
      await page.getByText("Compare available plans and limits",{exact:true}).click();
      await page.getByRole("region",{name:"My Plan",exact:true}).waitFor();
      await page.getByText("Compare available plans and limits",{exact:true}).click();
      await page.getByRole("button",{name:"Switch to dark theme"}).click();
      await finishAuthChecks(page);
      await page.setViewportSize({width:320,height:800});
      const [preferences] = await Promise.all([
        page.waitForResponse(r => r.url() === base + "/api/account/entitlements/preferences" &&
          r.request().method() === "PUT"),
        page.getByRole("button",{name:/^forest$/i}).click(),
      ]);
      assert.equal(preferences.status(), 200, "Failed to save the onboarding accent color.");
      await page.locator('button[aria-pressed=true]').filter({hasText:/forest/i}).waitFor();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await snap(page,"onboarding-benefits-mobile");
      await page.getByRole("button",{name:"Switch to light theme"}).click();
      await page.setViewportSize(authViewport);
      await page.getByRole("button",{name:"Review your study plan",exact:true}).click();
      await page.getByRole("region",{name:"Adaptive study planner"}).waitFor();
      await finishAuthChecks(page);
      await page.goto("/?view=dashboard");
      const registeredLayout = dynamicWorkspaceEnabled ? "dynamic" : "ai";
      await page.locator(`.role-student[data-workspace-variant="${registeredLayout}"]`).waitFor();
      if (!dynamicWorkspaceEnabled) await assertNoWorkspacePicker(page);
      const uiSession = (await context.cookies()).find(
        (cookie) => cookie.name === "sat_session_next",
      );
      assert.ok(
        uiSession,
        "Verified browser signup must support a real login.",
      );
      const oldUiCookie = uiSession.name + "=" + uiSession.value;
      secrets.add(oldUiCookie);
      const initializedWorkspace=(await http("/api/workspace",{cookie:oldUiCookie})).result.data;
      assert.equal(initializedWorkspace.target,1350,"The chosen target must persist in the real workspace.");
      assert.deepEqual(initializedWorkspace.studyPreferences,{weekdayMinutes:[0,45,45,45,45,45,45],targetDate:"2090-03-10"});
      assert.equal(initializedWorkspace.tests.length,1,"Only the explicitly reported SAT result may be saved.");
      assert.equal(initializedWorkspace.tests[0].rw,540);
      assert.equal(initializedWorkspace.tests[0].math,620);
      assert.equal(initializedWorkspace.tests[0].source,"Self-reported: Bluebook practice");
      assert.deepEqual(initializedWorkspace.practices,[]);
      assert.deepEqual(initializedWorkspace.tasks,[],"Onboarding must not apply an unapproved schedule.");
      await page.getByRole("button",{name:"Start SAT diagnostic",exact:true}).waitFor();
      await page.getByRole("button",{name:"Review your study plan",exact:true}).waitFor();
      const {photo, ...academics} = initializedWorkspace.studentProfile;
      assert.ok(photo.startsWith("data:image/jpeg;base64,") && photo.length <= 28_000);
      assert.deepEqual(academics,{graduationYear:2028,satExperience:"previously-tested"});
      assert.equal((await http("/api/auth/me", { cookie: oldUiCookie })).result.user.workspaceExperience, registeredLayout);
      // Drain session probes before navigation or disconnect so Chromium
      // retains each response body for the credential assertions.
      await finishAuthChecks(page);
      await page.goto("/?view=settings", { waitUntil: "domcontentloaded" });
      const workspaceSetting = page.getByRole("region", { name: "Student workspace", exact: true });
      await page.locator('.role-student[data-page="settings"]').waitFor();
      assert.equal(await page.getByLabel("Graduation year (optional)",{exact:true}).inputValue(),"2028");
      assert.equal(await page.getByLabel("SAT experience (optional)",{exact:true}).inputValue(),"previously-tested");
      if (dynamicWorkspaceEnabled) {
        await workspaceSetting.getByRole("heading", { name: "Student workspace", exact: true }).waitFor();
        assert.ok(await workspaceSetting.getByRole("radio", { name: "Dynamic Workspace", exact: true }).isChecked());
        await workspaceSetting.getByText("AI Workspace", { exact: true }).click();
        await workspaceSetting.getByRole("button", { name: "Apply workspace design", exact: true }).click();
      } else {
        assert.equal(await workspaceSetting.count(), 0);
        await assertNoWorkspacePicker(page);
      }
      await page.locator('.role-student[data-workspace-variant="ai"][data-page="settings"]').waitFor();
      assert.equal((await http("/api/auth/me", { cookie: oldUiCookie })).result.user.workspaceExperience, "ai");
      assert.deepEqual((await http("/api/workspace", { cookie: oldUiCookie })).result.data, initializedWorkspace,
        "Switching the workspace design must preserve academic records.");
      // Continue the very same verified account through its first approved plan
      // and completed practice. Read persisted records after each real write.
      // Older saves may still be in flight. Wait for the snapshot that
      // contains this action, then independently read its persisted result.
      const savedWork = includesChange => page.waitForResponse(response =>
        new URL(response.url()).pathname === "/api/workspace" &&
        response.request().method() === "PUT" && response.ok() &&
        includesChange(response.request().postDataJSON().data));
      const readWork = async () => (await http("/api/workspace", { cookie: oldUiCookie })).result.data;
      const action = name => page.getByRole("button", {name, exact:true});
      const finishSet = async (count, start=0) => {
        const session = page.locator(".practice-session");
        for (let i = start; i < count; ++i) {
          await session.getByRole("button", {name: "Question " + (i+1) + ", unanswered", exact:true}).waitFor();
          await session.locator("button.option").first().click();
          if (i+1 < count) await action("Next").click();
        }
        const wrote = savedWork(data => data.practices.some(set => set.total === count));
        await action("Submit answers").click();
        await wrote;
        await page.getByRole("heading", {name: "Answer-by-answer review", exact:true}).waitFor();
        assert.equal(await page.locator(".review-item .answer-feedback p").count(), count);
      };
      await finishAuthChecks(page);
      await page.goto("/?view=dashboard", {waitUntil:"domcontentloaded"});
      await action("Start SAT diagnostic").click();
      await finishSet(16);
      assert.equal((await readWork()).practices[0].kind, "diagnostic");
      await action("Build my study plan").click();
      const planner = page.getByRole("region", {name:"Adaptive study planner"});
      await planner.getByRole("button", {name:"Generate my plan", exact:true}).click();
      await planner.getByRole("heading", {name:"Your personalized schedule", exact:true}).waitFor();
      assert.deepEqual((await readWork()).tasks, [], "A preview alone cannot schedule a task");
      const scheduled = savedWork(data => data.tasks.some(task => task.generatedPlan));
      await planner.getByRole("button", {name:"Apply study plan", exact:true}).click();
      await scheduled;
      assert.ok((await readWork()).tasks.some(task => task.generatedPlan));
      await page.getByRole("navigation", {name:"Start a study session"}).getByRole("button", {name:"Start a practice set"}).click();
      await page.locator(".practice-builder").getByRole("button", {name:"5 questions",exact:true}).click();
      await action("Start practice session").click();
      let dropped=false;
      await page.route("**/api/workspace", route=>{
        if(!dropped && route.request().method()==="PUT" && route.request().postDataJSON().data.activePractice?.index===1) {
          dropped=true;
          return route.abort("connectionreset");
        }
        return route.continue();
      });
      const draftSaved=savedWork(data=>data.activePractice?.index===1 && data.activePractice.guesses.length===1);
      await page.locator(".practice-session button.option").first().click();
      await page.getByRole("checkbox",{name:/I guessed/}).check();
      await action("Next").click();
      await draftSaved;
      const draft=(await readWork()).activePractice;
      assert.ok(dropped,"A failed practice save is automatically retried");
      const {page:phone,setOffline}=await openPage("ar-EG");
      await phone.addInitScript(() => localStorage.setItem("sat:menus:language","ar"));
      await phone.setViewportSize({width:390,height:844});
      // Each new context loads the development bundles and checks its own
      // session. Finish that navigation before timing form interactions.
      const openSignIn = target => target.goto("/?entry=login", { waitUntil: "networkidle", timeout: 90000 });
      await openSignIn(phone);
      await phone.getByLabel("Email address",{exact:true}).fill(uiEmail);
      await phone.locator("#auth-password").fill(oldPassword);
      await phone.getByRole("button",{name:"Sign in",exact:true}).click();
      await phone.locator(".role-layout.role-student").waitFor();
      assert.equal(await phone.locator("html").getAttribute("lang"),"en");
      assert.equal(await phone.locator('.menu-language, [lang="ar"], [dir="rtl"]').count(),0);
      await finishAuthChecks(phone);
      // Verify the new document restored the same account and practice draft
      // before interacting with the resume control.
      const [phoneSession] = await Promise.all([
        phone.waitForResponse(r => r.url() === base + "/api/auth/me" && r.request().method() === "GET"),
        phone.goto("/?view=practice", { waitUntil: "networkidle", timeout: 90000 }),
      ]);
      assert.equal(phoneSession.status(), 200);
      const restored = await phoneSession.json();
      assert.equal(restored.user?.id, studentSession.id);
      assert.equal(restored.data?.activePractice?.id, draft.id);
      await phone.locator('.role-student[data-page="practice"]').waitFor();
      const phoneButton=name=>phone.getByRole("button",{name,exact:true});
      await phoneButton("Resume practice").click();
      await phoneButton("Question 2, unanswered").waitFor();
      await phoneButton("Previous").click();
      assert.ok(await phone.getByRole("checkbox",{name:/I guessed/}).isChecked());
      assert.equal(await phone.locator(".practice-session button.option").first().getAttribute("aria-pressed"),"true");
      assert.equal((await readWork()).activePractice.start,draft.start);
      assert.ok(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await phoneButton("Next").click();
      for(let i=1;i<5;i++){
        await phoneButton("Question "+(i+1)+", unanswered").waitFor();
        await phone.locator(".practice-session button.option").first().click();
        if(i<4)await phoneButton("Next").click();
      }
      const wrote=phone.waitForResponse(r=>new URL(r.url()).pathname==="/api/workspace" && r.request().method()==="PUT" &&
        r.ok() && r.request().postDataJSON().data.practices.some(p=>p.id===draft.id));
      await phoneButton("Submit answers").click();
      await wrote;
      await phone.getByRole("heading",{name:"Answer-by-answer review",exact:true}).waitFor();
      assert.equal(await phone.locator(".review-item .answer-feedback p").count(),5);
      await finishAuthChecks(phone);
      const checkRecovery = async student => {
        const path = "/api/account/learning-feature?feature=mastery.recovery";
        const [access] = await Promise.all([
          student.waitForResponse(r => r.url() === base + path && r.request().method() === "GET"),
          student.goto("/?view=mistakes", { waitUntil: "domcontentloaded" }),
        ]);
        assert.equal(access.status(), 200, "Signed-in recovery access failed.");
        assert.ok((await access.json()).cycles.length > 0, "Expected recovery topics after a guessed answer.");
        await student.getByRole("heading", { name: "Mistake-to-Mastery", exact: true }).first().waitFor();
        await student.getByRole("button", { name: "Mastery & recovery", exact: true }).click();
        const topics = student.getByRole("region", { name: "Mistake-to-Mastery practice verification" });
        await topics.getByRole("button", { name: "In recovery", exact: true }).click();
        await topics.getByRole("button", { name: "Start fresh-question recovery", exact: true }).first().waitFor();
      };
      await checkRecovery(phone);
      console.log("PASS: invited English desktop signup, saved goal, dropped autosave, Arabic-locale independent phone login, resume and mistake review.");
      const studied = await readWork();
      assert.equal(studied.activePractice,undefined);
      assert.equal(studied.practices[0].id,draft.id);
      assert.equal(studied.practices[0].review[0].guessed,true);
      assert.deepEqual(studied.practices.map(set => set.total).sort((a,b) => a-b), [5,16]);
      assert.deepEqual(studied.tests, initializedWorkspace.tests);
      assert.ok(studied.tasks.some(task => task.generatedPlan), "Practice preserves approved work");
      await finishAuthChecks(page);
      await page.goto("/?view=history", {waitUntil:"domcontentloaded"});
      await page.getByRole("row", {name:/SAT diagnostic/}).getByRole("button", {name:"Answers"}).click();
      await page.getByRole("heading", {name:"SAT diagnostic results",exact:true}).waitFor();
      assert.equal(await page.locator(".review-item").count(), 16);
      console.log("PASS: Verified signup to diagnostic, plan preview and approval, practice, and saved review in one student account.");
      // Keep the first signed-in phone as the writer and a separate browser
      // session as the reader. A viewport resize alone cannot test recovery.
      await finishAuthChecks(phone);
      await phone.goto("/?view=concepts");
      const videos=phone.locator("[data-workshops]");
      await videos.locator("summary").first().click();
      assert.equal(await videos.locator("option").count(),10);
      for(let i=0;i<10;i++){
        await videos.locator("select").selectOption(String(i));
        const clip=videos.locator("video");
        await clip.evaluate(async video=>{
          video.muted=true;
          await video.play();
          if(!Number.isFinite(video.duration)||video.duration<50)throw Error("Video duration mismatch.");
          video.currentTime=45;
          await new Promise((resolve,reject)=>{
            video.onseeked=resolve;
            video.onerror=reject;
          });
          if(video.videoWidth!==960||video.currentTime<44)throw Error("Video did not decode.");
          video.pause();
        });
      }
      assert.ok(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await phone.getByRole("button",{name:"Set up this challenge"}).click();
      await phone.locator(".practice-builder").waitFor();
      for(const mode of availableWorkspaceModes){
        await finishAuthChecks(page);
        await page.goto("/?view=dashboard");
        await switchStudentWorkspace(page,mode);
        await finishAuthChecks(phone);
        await phone.goto("/?view=practice");
        await phone.locator('.role-student[data-workspace-variant="'+mode+'"]').waitFor();
        await phone.locator(".practice-builder").getByRole("button",{name:"5 questions",exact:true}).click();
        await phoneButton("Start practice session").click();
        await phone.locator(".practice-session button.option").first().waitFor();
        const pending=phone.waitForRequest(r=>new URL(r.url()).pathname==="/api/workspace"&&r.method()==="PUT"&&r.postDataJSON().data.activePractice?.index===1);
        await finishAuthChecks(phone);
        await setOffline(true);
        await phone.locator(".practice-session button.option").nth(2).click();
        await phone.getByRole("checkbox",{name:/I guessed/}).check();
        await phoneButton("Next").click();
        const offline=(await pending).postDataJSON().data.activePractice;
        assert.equal(offline.answers[offline.questionIds[0]],2);
        const synced=phone.waitForResponse(r=>new URL(r.url()).pathname==="/api/workspace"&&r.request().method()==="PUT"&&r.ok()&&r.request().postDataJSON().data.activePractice?.index===1);
        await setOffline(false);
        await synced;
        const cloud=(await readWork()).activePractice;
        assert.equal(cloud.start,offline.start);
        assert.equal(cloud.id,offline.id);
        assert.deepEqual(cloud.guesses,[cloud.questionIds[0]]);
        assert.deepEqual(cloud.answers,offline.answers);
        await finishAuthChecks(page);
        await page.goto("/?view=practice");
        await page.locator('.role-student[data-workspace-variant="'+mode+'"]').waitFor();
        await action("Resume practice").click();
        await action("Question 2, unanswered").waitFor();
        await action("Previous").click();
        assert.ok(await page.getByRole("checkbox",{name:/I guessed/}).isChecked());
        assert.equal(await page.locator(".practice-session button.option").nth(2).getAttribute("aria-pressed"),"true");
        await action("Next").click();
        const completed=savedWork(data=>data.practices.some(set=>set.id===cloud.id));
        await finishSet(5,1);
        await completed;
        const history=(await readWork()).practices.filter(set=>set.id===cloud.id);
        assert.equal(history.length,1);
        assert.equal(history[0].review[0].guessed,true);
        assert.equal(history[0].review[0].selected,2);
        assert.ok(history[0].seconds>=1);
        await finishAuthChecks(page);
        await checkRecovery(page);
        console.log("PASS: "+mode+" mobile offline, reconnect, saved position, time, guess and answer on desktop, submission and mistake review.");
      }
      await finishAuthChecks(phone);
      await phone.close();
      await finishAuthChecks(page);
      await page.goto("/?view=dashboard");
      await switchStudentWorkspace(page,"ai");
      assert.equal((await readWork()).practices.length, 2 + availableWorkspaceModes.length);
      const { page: recoveryPage } = await openPage();
      await openSignIn(recoveryPage);
      await recoveryPage
        .getByRole("button", { name: "Forgot password?", exact: true })
        .click();
      await recoveryPage
        .getByLabel("Email address", { exact: true })
        .fill(uiEmail);
      await recoveryPage
        .getByRole("button", { name: "Create recovery link", exact: true })
        .click();
      await recoveryPage
        .getByRole("heading", {
          name: "Check your local development mailbox",
          exact: true,
        })
        .waitFor();
      const resetCopy = await recoveryPage.locator("#auth-main").innerText();
      assert.ok(
        resetCopy.includes("npm run mail:local") &&
          /local development mailbox/i.test(resetCopy),
        "Local password recovery must describe the local mailbox and its CLI.",
      );
      assert.ok(
        !/check your (?:email|inbox|spam)|we(?:'ve| have)? sent/i.test(
          resetCopy,
        ),
        "Local recovery must not tell the developer to wait for external email.",
      );
      await snap(recoveryPage, "local-auth-password-mailbox");
      const uiReset = privateLink(
        await latestMail(uiEmail, "password-reset"),
        "reset",
      );
      // Open the recovery link in a browser that already has an active session.
      await recoveryPage.context().addCookies([uiSession]);
      await finishAuthChecks(recoveryPage);
      await recoveryPage.goto(uiReset.href, { waitUntil: "domcontentloaded" });
      await recoveryPage
        .getByRole("heading", { name: "Choose a new password", exact: true })
        .waitFor();
      assert.equal(
        new URL(recoveryPage.url()).hash,
        "",
        "Reset fragments must leave the address bar before form submission.",
      );
      assert.ok(!await recoveryPage.evaluate(token=>JSON.stringify(history.state??{}).includes(token),uiReset.token));
      await recoveryPage
        .getByLabel("New password", { exact: true })
        .fill(newPassword);
      await recoveryPage
        .getByLabel("Confirm new password", { exact: true })
        .fill(newPassword);
      await recoveryPage
        .getByRole("button", { name: "Set new password", exact: true })
        .click();
      await recoveryPage
        .getByRole("heading", {
          name: "Password reset successful",
          exact: true,
        })
        .waitFor();
      await http("/api/auth/reset-confirm", {
        method: "POST",
        status: 400,
        body: { token: uiReset.token, password: oldPassword },
      });
      assert.equal(
        (await http("/api/auth/me", { cookie: oldUiCookie })).result.user,
        null,
      );
      await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
      await page.getByRole("heading",{name:"Your session expired"}).waitFor();
      await finishAuthChecks(page);
      await page.getByRole("link",{name:"Sign in again"}).click();
      await page.getByRole("heading",{name:"Welcome back",exact:true}).waitFor();
      assert.equal(await page.getByRole("button",{name:/(?:Sign in|Continue) with Google/i}).count(),0);
      await http("/api/auth/login", {
        method: "POST",
        status: 401,
        body: { email: uiEmail, password: oldPassword },
      });
      await recoveryPage
        .getByRole("button", { name: "Sign in with new password", exact: true })
        .click();
      await recoveryPage
        .getByLabel("Email address", { exact: true })
        .fill(uiEmail);
      await recoveryPage.locator("#auth-password").fill(newPassword);
      await recoveryPage
        .getByRole("button", { name: "Sign in", exact: true })
        .click();
      await recoveryPage
        .getByRole("button", { name: "My Classrooms", exact: true })
        .waitFor();
      // Restore the signed-in session through an outage and retry from the same URL.
      await recoveryPage.route(
        "**/api/auth/me",
        (route) =>
          route.fulfill({
            status: 503,
            json: { error: "Isolated workspace outage." },
          }),
        { times: 1 },
      );
      await finishAuthChecks(recoveryPage);
      await recoveryPage.reload();
      await recoveryPage
        .getByRole("heading", { name: "Workspace temporarily unavailable" })
        .waitFor();
      assert.equal(await recoveryPage.locator(".role-layout").count(), 0);
      const help = recoveryPage.getByRole("navigation", { name: "Account assistance" });
      assert.equal(await help.getByRole("link", { name: "Account help" }).getAttribute("href"), "/help#accounts");
      assert.equal(await help.getByRole("link", { name: "Support options" }).getAttribute("href"), "/help#contact-support");
      await recoveryPage
        .getByRole("button", { name: "Retry session check" })
        .click();
      await recoveryPage
        .getByRole("button", { name: "Overview", exact: true })
        .waitFor();
      // A second session has saved newer progress since this clean tab loaded.
      // Sign-out must not issue a stale workspace write or destroy that state.
      const secondSession = await http("/api/auth/login", {
        method: "POST",
        body: { email: uiEmail, password: newPassword },
      });
      const latestWorkspace = (
        await http("/api/workspace", { cookie: secondSession.session })
      ).result;
      const taskTitle = "Study task saved in another session";
      await http("/api/workspace", {
        method: "PUT",
        cookie: secondSession.session,
        body: {
          expectedRevision: latestWorkspace.revision,
          data: {
            ...latestWorkspace.data,
            tasks: [
              {
                id: "session-persistence-fixture",
                title: taskTitle,
                category: "General",
                done: false,
                createdAt: new Date().toISOString(),
              },
            ],
          },
        },
      });
      const signOutResponse = recoveryPage.waitForResponse(
        (response) => new URL(response.url()).pathname === "/api/auth/logout",
      );
      await recoveryPage
        .getByRole("button", { name: "Sign out", exact: true })
        .click();
      assert.equal((await signOutResponse).status(), 200);
      await recoveryPage
        .getByRole("heading", { name: "Welcome back", exact: true })
        .waitFor();
      await finishAuthChecks(recoveryPage);
      // Reuse the same tab and sign in as a second, verified student.
      assert.equal(await recoveryPage.locator("#auth-password").inputValue(),"");
      await recoveryPage.locator("#auth-email").fill(email);
      await recoveryPage.locator("#auth-password").fill(newPassword);
      await recoveryPage.locator("#auth-password").press("Enter");
      await recoveryPage.locator(".role-student").waitFor();
      const switched = await recoveryPage.evaluate(async()=> (await (await fetch("/api/auth/me")).json()));
      assert.equal(switched.user.id,signedIn.result.user.id);
      assert.ok(!switched.data.tasks.some(task=>task.title===taskTitle));
      assert.equal(switched.data.practices.length,0);
      const unrelatedInvitation=await invite("other-owner@example.test");
      await finishAuthChecks(recoveryPage);
      await recoveryPage.goto("/?entry=register#invite="+unrelatedInvitation);
      await recoveryPage.locator(".role-student").waitFor();
      assert.equal(new URL(recoveryPage.url()).hash,"");
      assert.ok(!await recoveryPage.evaluate(token=>JSON.stringify(history.state??{}).includes(token),unrelatedInvitation));
      await recoveryPage.getByRole("button",{name:"Sign out",exact:true}).click();
      await recoveryPage.getByRole("heading",{name:"Welcome back",exact:true}).waitFor();
      await finishAuthChecks(recoveryPage);
      console.log("PASS: changing student accounts isolates history, work and a new invitation.");
      await recoveryPage.goto("/?view=admin-users");
      await recoveryPage
        .getByRole("button", { name: "Sign in", exact: true })
        .first()
        .waitFor();
      assert.equal(await recoveryPage.locator(".role-layout").count(), 0);
      const latest = (
        await http("/api/workspace", { cookie: secondSession.session })
      ).result;
      assert.ok(latest.data.tasks.some((task) => task.title === taskTitle));
      await verifyRegistrationContinuity({ openPage, invite, password: oldPassword, finishAuthChecks });
      await Promise.all(responseChecks);
      assert.equal(
        browserIssues.length,
        0,
        "The local browser flow must not emit runtime errors or leak auth credentials. " + browserIssues.join(", "),
      );
      for (const url of observedRequestUrls) {
        assert.equal(
          new URL(url).searchParams.get("token"),
          null,
          "Browser HTTP request paths must not expose one-time credentials.",
        );
        assert.equal(
          new URL(url).hash,
          "",
          "Fragments must never be sent in HTTP request URLs.",
        );
      }
      for (const context of contexts) await context.close();
      await browser.close();
      browser = undefined;
      console.log(
        "PASS: Chromium signup and reset show truthful local-mail instructions; fragment verification, login, reset and session invalidation succeed.",
      );
    }

    const storageFiles = (
      await readdir(join(directory, ".sat-studio-local"))
    ).filter((name) => /^[a-f0-9]{64}\.json$/.test(name));
    const stored = await Promise.all(
      storageFiles.map((name) =>
        readFile(join(directory, ".sat-studio-local", name), "utf8"),
      ),
    );
    for (const secret of secrets) {
      assert.ok(
        authBodies.every((body) => !body.includes(secret)),
        "No authentication response may contain a password or private one-time credential.",
      );
      assert.ok(
        !appOutput.includes(secret),
        "The development server must not log private credentials or links.",
      );
      assert.ok(
        stored.every((record) => !record.includes(secret)),
        "Account/token records must store hashes, not raw passwords or one-time links.",
      );
    }
    console.log(
      "PASS: private credentials remain outside HTTP responses, access URLs, server logs and account records; all data was disposable.",
    );
  } catch (error) {
    // Never print raw assertions, CLI output, mail contents, tokens or URLs.
    const location = error?.stack?.match(/(?:test-local-auth|phase8-auth)\.mjs:\d+:\d+/)?.[0];
    console.error("FAIL: " + (location ? location + " " : "") + safeError(error));
    const diagnostic = appOutput
      .split("\n")
      .filter((line) => /error|failed|ready|compiled/i.test(line));
    if (diagnostic.length)
      console.error(
        "Isolated server diagnostics: " +
          safeError(diagnostic.slice(-8).join("\n")),
      );
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (app && app.exitCode === null) {
      const closed = once(app, "close").catch(() => {});
      try {
        if (process.platform === "win32") app.kill("SIGTERM");
        else process.kill(-app.pid, "SIGTERM");
      } catch {
        /* Already stopped. */
      }
      await Promise.race([closed, delay(5000)]);
      if (app.exitCode === null && app.signalCode === null) {
        try {
          if (process.platform === "win32") app.kill("SIGKILL");
          else process.kill(-app.pid, "SIGKILL");
        } catch {
          /* Already stopped. */
        }
        await Promise.race([closed, delay(2000)]);
      }
    }
    await rm(directory, { recursive: true, force: true });
  }
}

await run();
