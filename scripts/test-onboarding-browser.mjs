/** First sign-in on a small screen, using only the integration fixture's accounts and mail. */
import assert from "node:assert/strict";
import { chromium } from "playwright";

export async function verifyRoleOnboarding({ base, registerAccount, request, cookieFor }) {
  const browser = await chromium.launch();
  try {
    for (const [role, setup, label, destination] of [
      ["parent", {}, "Open My Children", "parent-children"],
      ["center", { organization: "Training campus" }, "Find instructors", "center-instructors"],
      ["instructor", { specialty: "Reading and Writing", organization: "Training campus" }, "Review access request", "settings"],
      ["student", {}, "Go straight to Study Planner", "plan"],
    ]) {
      const user = "testrole-" + role;
      const accountRole = role === "instructor" ? "student" : role;
      const identity = await registerAccount(user, {
        email: user + "@example.test",
        name: "Test Profile",
        password: "test-password-only",
        role: accountRole,
        setup,
        ...(role === "instructor" ? { requestedRole: role } : {}),
      });
      assert.deepEqual(identity.user.setup, { ...setup, role, stage: "welcome", revision: 0 });
      assert.equal(identity.user.role, accountRole);

      const context = await browser.newContext({
        viewport: { width: 360, height: 820 },
        reducedMotion: "reduce",
      });
      await context.addCookies([{ name: "sat_session_next", value: cookieFor(user).split("=")[1], url: base }]);
      await context.route("**/*", route =>
        new URL(route.request().url()).origin === base ? route.continue() : route.abort(),
      );
      const page = await context.newPage();
      await page.goto(base);
      const action = page.getByRole("button", { name: label, exact: true });
      await action.waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await page.reload();
      await action.click();
      const destinationPage = page.locator(`.role-${accountRole}[data-page="${destination}"]`);
      if (role === "center") {
        await page.getByText("Pending review", { exact: true }).waitFor();
        assert.equal(await destinationPage.count(), 0);
      } else {
        await destinationPage.waitFor();
      }

      const after = await request("/api/auth/me", { user });
      assert.equal(after.user.role, accountRole, "Completing setup must never elevate access.");
      assert.deepEqual(after.user.setup, { ...setup, role, stage: "complete", revision: 1 });
      if (role === "student") assert.deepEqual(after.data.tasks, []);
      if (role === "center") {
        const { approveFixtureCenter } = await import("./test-center-review.mjs");
        await approveFixtureCenter(request, user, identity.user.id);
        await page.getByRole("button",{name:"Refresh center status"}).click();
        await destinationPage.waitFor();
      }
      console.log("PASS: first action, reload, account permissions and setup saved for " + role);
      await context.close();
    }
    console.log("PASS: role-specific welcome, refresh, first action and durable completion without changing permissions.");
  } finally {
    await browser.close();
  }
}
