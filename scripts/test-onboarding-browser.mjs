/** Real first sign-in with the integration fixture's isolated accounts and mail. */
import assert from "node:assert/strict";
import { availableWorkspaceModes, dynamicWorkspaceEnabled } from "../lib/domain/workspace-experience.ts";
import { chromium } from "playwright";
import { approveFixtureCenter } from "./test-center-review.mjs";

const journeys = [
  ["parent", {}, "Open My Children", "parent-children"],
  ["center", { organization: "Training campus" }, "Find instructors", "center-instructors"],
  ["instructor", { specialty: "Reading and Writing", organization: "Training campus" }, "Review access request", "settings"],
  ["student", {}, "Go straight to Study Planner", "plan"],
];

export async function verifyRoleOnboarding({ base, registerAccount, request, cookieFor }) {
  const browser = await chromium.launch();
  try {
    // Preserve the old welcome-stage path and exercise both current signup choices.
    for (const mode of ["legacy", ...availableWorkspaceModes.toReversed()]) for (const [role, details, label, destination] of journeys) {
      const modern = mode !== "legacy";
      const setup = modern ? { ...details, profile: {} } : details;
      const user = "testrole-" + mode + "-" + role;
      const accountRole = role === "instructor" ? "student" : role;
      const identity = await registerAccount(user, {
        email: user + "@example.test",
        name: "Test Profile",
        password: "test-password-only",
        role: accountRole,
        setup,
        ...(role === "instructor" ? { requestedRole: role } : {}),
        ...(dynamicWorkspaceEnabled && modern && role === "student" ? { workspaceExperience: mode } : {}),
      });
      let initial = { ...setup, role, stage: modern ? "ready" : "welcome", revision: 0 };
      assert.deepEqual(identity.user.setup, initial);
      assert.equal(identity.user.role, accountRole);

      // A pending center cannot use role settings. Verify the pending gate on
      // the default path and select Dynamic only after a separate approval.
      const pendingCenter = role === "center" && mode !== "dynamic";
      if (mode === "dynamic" && role !== "student") {
        if (role === "center") {
          await approveFixtureCenter(request, user, identity.user.id);
          // Submission of the reviewed center profile advances setup without
          // completing the first-use flow. Keep the newly approved evidence.
          initial = { ...initial, revision: 1, organization: "Campus", preference: "Morning",
            coordinator: "Fixture Coordinator", documentation: "Sample registration" };
          assert.deepEqual((await request("/api/auth/me", { user })).user.setup, initial);
        }
        const path = accountRole === "student" ? "/api/account/workspace-experience"
          : "/api/account/role-experience?role=" + accountRole;
        const scope = { user, expectedAccountId: identity.user.id };
        const { workspaceExperience: expectedWorkspaceExperience } = await request(path, scope);
        await request(path, { ...scope, method: "PUT",
          body: { workspaceExperience: mode, expectedWorkspaceExperience } });
      }
      const errors = [];
      const visit = async session => {
        const context = await browser.newContext({
          viewport: { width: 360, height: 820 },
          reducedMotion: "reduce",
        });
        await context.addCookies([{ name: "sat_session_next", value: cookieFor(session).split("=")[1], url: base }]);
        await context.route("**/*", route =>
          new URL(route.request().url()).origin === base ? route.continue() : route.abort(),
        );
        const page = await context.newPage();
        page.on("pageerror", error => errors.push(error.message));
        await page.goto(base);
        return page;
      };
      const page = await visit(user);
      let second;
      if (modern && role === "parent") {
        const other = user + "-second";
        await request("/api/auth/login", { user: other, method: "POST", ip: "198.51.100.227",
          body: { email: user + "@example.test", password: "test-password-only" } });
        assert.ok(cookieFor(other) !== cookieFor(user));
        second = await visit(other);
        await second.getByRole("button", { name: "Open workspace" }).waitFor();
      }
      let writes = 0;
      if (modern) {
        const review = page.getByRole("button", {
          name: role === "student" ? "Review my SAT roadmap" : "Review next steps",
        });
        await review.waitFor();
        await page.route("**/api/auth/setup", async route => {
          if (route.request().method() !== "PUT") return route.continue();
          // Drop one request before storage, then drop the response to the
          // successful completion. Neither case may fabricate progress.
          writes += 1;
          if (writes === 1) return route.abort();
          if (writes === 3) {
            const saved = await route.fetch({ maxRedirects: 0 });
            assert.equal(saved.status(), 200);
            return route.abort();
          }
          return route.continue();
        });
        await review.press("Enter");
        await page.getByRole("alert").filter({ hasText: "Setup was not saved" }).waitFor();
        assert.deepEqual((await request("/api/auth/me", { user })).user.setup, initial);
        await review.click();
      }
      const action = page.getByRole("button", { name: label, exact: true });
      await action.waitFor();
      if (second) {
        // This older session tries to skip a step the first session just saved.
        await second.getByRole("button", { name: "Open workspace" }).click();
        await second.getByRole("alert").filter({ hasText: "Setup changed elsewhere" }).waitFor();
        await second.getByRole("button", { name: "Reload", exact: true }).click();
        await second.getByRole("button", { name: label, exact: true }).waitFor();
        await second.context().close();
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await page.reload();
      await action.click();
      const variant = mode === "legacy" && dynamicWorkspaceEnabled ? "" : `[data-workspace-variant="${modern ? mode : "ai"}"]`;
      const root = ".role-layout.role-" + accountRole + variant;
      const destinationPage = page.locator(root + `[data-page="${destination}"]`);
      if (pendingCenter) {
        await page.getByText("Pending review", { exact: true }).waitFor();
        assert.equal(await destinationPage.count(), 0);
      } else {
        await destinationPage.waitFor();
      }

      const after = await request("/api/auth/me", { user });
      assert.equal(after.user.role, accountRole, "Completing setup must never elevate access.");
      assert.deepEqual(after.user.setup, { ...initial, stage: "complete", revision: initial.revision + (modern ? 2 : 1) });
      if (role === "student") assert.deepEqual(after.data.tasks, []);
      if (pendingCenter) {
        await approveFixtureCenter(request, user, identity.user.id);
        await page.getByRole("button",{name:"Refresh center status"}).click();
        await destinationPage.waitFor();
      }
      if (modern) {
        await page.goto(base);
        await page.locator(root + '[data-page="dashboard"]').waitFor();
        assert.equal(writes, 3, "Completion cannot restart setup or replay an acknowledged save.");
      }
      if (modern && role === "instructor") {
        const scope = { user, expectedAccountId: identity.user.id };
        const { request: pending } = await request("/api/access-requests", scope);
        assert.equal(pending.status, "pending");
        assert.equal(pending.role, "instructor");
        const path = "/api/account/role-experience?role=instructor";
        await request(path, { ...scope, status: 403 });
        const approval = await request("/api/admin/users", {
          user: "admin", method: "POST",
          body: {
            email: identity.user.email, role, targetAccountId: identity.user.id,
            staffReview: {
              expectedRole: role, expectedRequestedAt: pending.requestedAt,
              expectedRequestId: pending.requestId,
            },
          },
        });
        assert.equal(approval.user.role, "instructor");
        const { workspaceExperience: previous } = await request(path, scope);
        if (previous !== mode) await request(path, {
          ...scope, method: "PUT",
          body: { workspaceExperience: mode, expectedWorkspaceExperience: previous },
        });
        await page.reload();
        const dashboard = page.locator(".role-instructor" + variant);
        await dashboard.getByRole("button", { name: /Open classrooms/ }).press("Enter");
        await dashboard.locator(".teaching-banner").getByRole("button", { name: "Create classroom" }).waitFor();
        const approved = (await request("/api/auth/me", scope)).user;
        assert.equal(approved.id, identity.user.id);
        assert.equal(approved.setup.stage, "complete");
        assert.equal((await request("/api/access-requests", scope)).request.status, "approved");
      }
      assert.deepEqual(errors, []);
      console.log("PASS: " + mode + " first action, reload, account permissions and setup saved for " + role);
      await page.context().close();
    }
    console.log("PASS: role-specific welcome, interrupted setup, refresh, first action and durable completion without changing permissions.");
  } finally {
    await browser.close();
  }
}
