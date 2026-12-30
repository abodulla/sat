import { availableWorkspaceModes, dynamicWorkspaceEnabled } from "../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";

// All accounts and mail belong to the integration process. No external delivery.
export async function verifyAccountSettings({
  request,
  registerAccount,
  base,
  cookieJars,
  emailMessages,
  interruptWrite,
  expireSession,
}) {
  const browser =
    process.env.SAT_BROWSER_TESTS === "1"
      ? await (await import("playwright")).chromium.launch()
      : null;
  try {
    for (const mode of availableWorkspaceModes.toReversed()) {
      const user = "settings-" + mode;
      const email = user + "@example.test";
      const destination = user + "-updated@example.test";
      const password = "isolated-settings-password";
      const newPassword = "new-isolated-settings-password";
      const initial = await registerAccount(user, {
        name: "Settings Learner",
        email,
        password,
        role: "student",
        workspaceExperience: mode,
      });
      const expectedAccountId = initial.user.id;
      const now = new Date().toISOString();
      const studyData = {
        ...initial.data,
        tests: [{
          id: "settings-score", date: now.slice(0, 10), rw: 570, math: 630,
          mistakes: { "Craft & Structure": 1, "Information & Ideas": 0,
            "Standard English Conventions": 0, "Expression of Ideas": 0 },
          source: "SAT practice", notes: "Review the passage before answering",
        }],
        tasks: [{
          id: "settings-task", title: "Review algebra", category: "Algebra",
          done: false, createdAt: now,
        }],
        bookmarks: [{
          id: "settings-question", list: "Algebra review", savedAt: now,
          question: {
            id: "settings-question", section: "math", category: "Algebra",
            passage: "", prompt: "If x + 7 = 19, what is x?",
            options: ["10", "11", "12", "13"], selected: 1, correct: 2,
            explanation: "Subtract 7 from both sides.", isCorrect: false,
          },
        }],
      };
      await request("/api/workspace", {
        method: "PUT", user, expectedAccountId, body: { data: studyData },
      });
      const other = user + "-other";
      const login = (user, email, password, status = 200) =>
        request("/api/auth/login", {
          method: "POST",
          user,
          ip: mode === "ai" ? "192.0.2.236" : "192.0.2.237",
          body: { email, password },
          status,
        });
      await login(other, email, password);
      const before = await request("/api/workspace", { user: other });
      assert.deepEqual(before.data, studyData);
      let previousMode = mode;
      for (const nextMode of (dynamicWorkspaceEnabled ? [mode === "ai" ? "dynamic" : "ai", mode] : [mode])) {
        await request("/api/account/workspace-experience", {
          method: "PUT", user, expectedAccountId,
          body: { workspaceExperience: nextMode, expectedWorkspaceExperience: previousMode },
        });
        const session = await request("/api/auth/me", { user: other });
        assert.equal(session.user.workspaceExperience, nextMode);
        assert.deepEqual(await request("/api/workspace", { user: other }), before);
        previousMode = nextMode;
      }
      const security = (body, status, options = {}) =>
        request("/api/account/security", {
          method: "POST",
          user,
          expectedAccountId,
          body: { password, ...body },
          status,
          ...options,
        });
      const change = { action: "password", newPassword };
      await security(change, 409, { expectedAccountId: "different-account" });
      await security(change, 403, { verifyRequest: false });
      await security({ ...change, password: "wrong-current-password" }, 403);
      await security({ ...change, newPassword: password }, 400);
      interruptWrite();
      await security(change, 503);
      assert.equal(
        (await request("/api/auth/me", { user: other })).user.id,
        expectedAccountId,
      );
      async function open() {
        const context = await browser.newContext({
          baseURL: base,
          viewport: { width: 360, height: 800 },
          reducedMotion: "reduce",
        });
        await context.addCookies([
          {
            name: "sat_session_next",
            value: cookieJars.get(user).split("=")[1],
            url: base,
          },
        ]);
        await context.route("**/*", (route) =>
          new URL(route.request().url()).origin === base
            ? route.continue()
            : route.abort(),
        );
        const page = await context.newPage();
        page.setDefaultTimeout(12000);
        await page.goto("/?view=settings");
        await page
          .locator('.role-student[data-workspace-variant="' + mode + '"]')
          .waitFor();
        const section = page.getByRole("region", { name: "Sign-in details" });
        await section.locator("summary").press("Enter");
        await section.getByLabel("Current password").waitFor();
        assert.ok(
          await section.evaluate(
            (node) => node.scrollWidth <= node.clientWidth + 1,
          ),
        );
        return { page, section, context };
      }
      if (browser) {
        const { page, section, context } = await open();
        const appearance = page.getByRole("region", {
          name: "Workspace appearance",
          exact: true,
        });
        await appearance.getByLabel("Visual effects").selectOption("circles");
        await appearance
          .getByRole("button", { name: "Save appearance", exact: true })
          .click();
        await appearance
          .getByText("Appearance saved to your account.", { exact: true })
          .waitFor();
        await section.getByLabel("Current password").fill(password);
        await section
          .getByLabel("New password", { exact: true })
          .fill(newPassword);
        await section.getByLabel("Confirm new password").fill(newPassword);
        await section
          .getByRole("button", { name: "Update password and sign out" })
          .click();
        await page.waitForURL("**/?entry=login");
        await context.close();
      } else await security(change, 200);
      for (const previous of [user, other])
        await request("/api/workspace", { user: previous, status: 401 });
      await login(user, email, password, 401);
      await login(user, email, newPassword);
      await login(other, email, newPassword);
      const confirm = {
        action: "email",
        password: newPassword,
        email: destination,
      };
      await security({ ...confirm, code: "0000000000000000" }, 400);
      const getCode = () => {
        const message = emailMessages.findLast((item) =>
          item.to.includes(destination),
        );
        const code = message?.text.match(/code is ([a-f0-9]{16})\./)?.[1];
        assert.ok(code, "The private fixture mailbox should receive the code");
        return code;
      };
      if (browser) {
        const { page, section, context } = await open();
        const main = page.locator(
          '[data-appearance-effects="circles"] > .main',
        );
        await main.waitFor();
        assert.match(
          await main.evaluate((el) => getComputedStyle(el).backgroundImage),
          /radial-gradient/,
        );
        await section.getByRole("combobox").selectOption("send");
        await section.getByLabel("Current password").fill(newPassword);
        await section.getByLabel("New email address").fill(destination);
        await section
          .getByRole("button", { name: "Send email change code" })
          .click();
        await section.getByLabel("Email change code").waitFor();
        await section.getByLabel("Email change code").fill(getCode());
        await section
          .getByRole("button", { name: "Verify email and sign out" })
          .click();
        await page.waitForURL("**/?entry=login");
        await context.close();
      } else {
        const sent = await security({ ...confirm, action: "send" }, 200);
        assert.deepEqual(sent, { emailDelivery: "resend" });
        const receipts = await Promise.all(
          [1, 2].map(() =>
            security({ ...confirm, code: getCode() }, [200, 401, 409]),
          ),
        );
        assert.equal(
          receipts.filter((response) => response.signedOut).length,
          1,
        );
      }
      await request("/api/workspace", { user: other, status: 401 });
      await login(user, email, newPassword, 401);
      const updated = await login(user, destination, newPassword);
      assert.equal(updated.user.id, expectedAccountId);
      assert.equal(updated.user.emailVerified, true);
      assert.equal(updated.user.workspaceExperience, mode);
      assert.deepEqual(updated.data, studyData);
      await security(
        { ...confirm, email: user + "-other@example.test", code: getCode() },
        400,
      );
      // Expire an authenticated, already rendered tab. A denied promotion
      // must leave the learner signed in, whereas actual expiry clears it.
      const tab = browser ? await open() : null;
      await request("/api/admin/users", {
        user, expectedAccountId, method: "POST", status: 403,
        body: { email: destination, role: "admin" },
      });
      assert.equal((await request("/api/auth/me", { user })).user.role, "student");
      expireSession(user);
      await request("/api/workspace", { user, status: 401 });
      if (tab) {
        await tab.page.evaluate(() => window.dispatchEvent(new Event("focus")));
        await tab.page.getByRole("heading", { name: "Your session expired" }).waitFor();
        assert.equal(await tab.page.locator(".role-layout").count(), 0);
        await tab.page.getByRole("link", { name: "Sign in again" }).press("Enter");
        await tab.page.getByRole("heading", { name: "Welcome back" }).waitFor();
        await tab.context.close();
      }
      const restored = await login(user, destination, newPassword);
      assert.equal(restored.user.workspaceExperience, mode);
      assert.deepEqual(restored.data, studyData);
      console.log(
        "PASS",
        mode,
        "account settings, interrupted write, credential changes, verified address, revocation, self-promotion denial, expiry and retained data",
      );
    }
  } finally {
    await browser?.close();
  }
}
