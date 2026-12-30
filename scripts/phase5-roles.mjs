import { availableWorkspaceModes } from "../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";
import { chromium } from "playwright";

// Reuse the isolated classroom fixture's verified account factory and consent API.
// Each mode starts with its own empty accounts. No browser responses are mocked.
export async function verifyRoleStarts({
  base,
  create,
  ids,
  cookieJars,
  call,
  email,
}) {
  assert.equal(new URL(base).hostname, "127.0.0.1");
  const browser = await chromium.launch({
    executablePath: process.env.SAT_TEST_CHROMIUM || undefined,
  });
  try {
    for (const mode of availableWorkspaceModes.toReversed()) {
      const teacher = "starter-instructor-" + mode;
      for (const role of ["instructor", "parent", "center", "admin"]) {
        const user =
          role === "admin" ? "admin" : "starter-" + role + "-" + mode;
        if (role !== "admin") await create(user, role);
        const path = "/api/account/role-experience?role=" + role;
        const { workspaceExperience: previous } = await call(user, path);
        if (previous !== mode)
          await call(
            user,
            path,
            {
              workspaceExperience: mode,
              expectedWorkspaceExperience: previous,
            },
            200,
            "PUT",
          );
        const context = await browser.newContext({
          baseURL: base,
          locale: "en-US",
          reducedMotion: "reduce",
          viewport: { width: 1280, height: 900 },
        });
        try {
          await context.addCookies([
            {
              name: "sat_session_next",
              value: cookieJars.get(user).split("=")[1],
              url: base,
            },
          ]);
          const page = await context.newPage();
          page.setDefaultTimeout(15000);
          const errors = [];
          page.on("pageerror", (error) => errors.push(error.message));
          const layout = page.locator(
            ".role-layout.role-" +
              role +
              '[data-workspace-variant="' +
              mode +
              '"]',
          );
          const steps = layout.locator(".dash-workflow");
          const overview = async () => {
            await page.goto("/?view=dashboard", {
              waitUntil: "domcontentloaded",
            });
            await layout.waitFor();
          };
          await overview();
          await steps.waitFor();
          if (role === "admin") {
            await steps
              .getByRole("button", { name: /View activity/ })
              .press("Enter");
            await page.locator("#admin-permission-activity:focus").waitFor();
          } else {
            const { features } = await call(user, "/api/account/entitlements");
            const allowed =
              features[
                role === "instructor" ? "questions.bank" : "reports.detailed"
              ].allowed;
            await steps
              .locator(".dash-workflow__context")
              .filter({
                hasText: allowed ? /You can/ : /currently unavailable/,
              })
              .waitFor();
          }
          await steps
            .getByRole("button", { name: /Open settings/ })
            .press("Enter");
          const appearance = layout.getByRole("region", {
            name: "Workspace appearance",
          });
          const synced = appearance.getByText(
            "Display synced for this account and role.",
          );
          await synced.waitFor();
          const theme = appearance.getByRole("combobox", {
            name: "Theme",
            exact: true,
          });
          await theme.selectOption("light");
          await synced.waitFor();
          await page
            .locator('.role-layout[data-workspace-theme="light"]')
            .waitFor();
          const text = appearance.getByRole("combobox", {
            name: "Text size",
            exact: true,
          });
          const size =
            (await text.inputValue()) === "largest" ? "standard" : "largest";
          await text.selectOption(size);
          await synced.waitFor();
          await theme.selectOption("dark");
          await synced.waitFor();
          const saved = await call(user, "/api/account/display?role=" + role);
          assert.equal(saved.text, size);
          assert.equal(saved.theme, "dark");
          await page.setViewportSize({ width: 360, height: 800 });
          await overview();
          await steps.waitFor();
          await page
            .locator(
              '.role-layout[data-text-size="' +
                size +
                '"][data-workspace-theme="dark"]',
            )
            .waitFor();
          assert.ok(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth + 1,
            ),
            role + " " + mode + " mobile overflow",
          );
          if (role === "admin") {
            await steps
              .getByRole("button", { name: /Review requests/ })
              .press("Enter");
            await page
              .locator('.role-admin[data-page="admin-approvals"]')
              .waitFor();
          } else if (role === "instructor") {
            await steps
              .getByRole("button", { name: /Open classrooms/ })
              .press("Enter");
            await page
              .locator(".teaching-banner")
              .getByRole("button", { name: "Create classroom" })
              .click();
            const name = "Starter class " + mode;
            await page.getByLabel("Classroom name", { exact: true }).fill(name);
            await page
              .getByRole("button", { name: "Create class", exact: true })
              .click();
            await page
              .locator(".room-masthead")
              .getByRole("heading", { name })
              .waitFor();
            await overview();
            await layout
              .locator(".instructor-room-card")
              .getByText(name, { exact: true })
              .waitFor();
            assert.equal(await layout.locator(".role-start").count(), 0);
          } else {
            const parent = role === "parent";
            const target = parent ? "student" : teacher;
            await steps
              .getByRole("button", {
                name: parent ? /Open My Children/ : /Open instructors/,
              })
              .press("Enter");
            await layout
              .locator(
                parent ? "#family-invite-email" : "#center-teacher-email",
              )
              .fill(email(target));
            await layout
              .getByRole("button", {
                name: parent ? "Request connection" : "Send invitation",
                exact: true,
              })
              .click();
            await layout.locator(".consent-status.pending").waitFor();
            await overview();
            await steps
              .getByText(
                parent
                  ? "Waiting for student approval"
                  : "Waiting for instructor approval",
              )
              .waitFor();
            const list = async () =>
              (await call(user, "/api/consent-links?kind=" + role)).links;
            await call(user, "/api/consent-links", {
              action: "request",
              kind: role,
              email: email(target),
            });
            const pending = await list();
            assert.equal(
              pending.length,
              1,
              "Repeated requests must not duplicate connections.",
            );
            const [link] = pending;
            assert.equal(link.status, "pending");
            assert.equal(link.progress, undefined);
            assert.equal(link.classrooms, undefined);
            await call(target, "/api/consent-links", {
              action: "approve",
              kind: role,
              requesterId: ids[user],
              ...(parent
                ? {
                    permissions: {
                      scores: true,
                      activity: false,
                      attendance: false,
                      calendar: false,
                      assignments: false,
                    },
                  }
                : {}),
            });
            const [approved] = await list();
            assert.equal(approved.status, "approved");
            if (parent) assert.equal(approved.shareAssignments, false);
            else
              assert.deepEqual(
                approved.classrooms,
                [],
                "Instructor approval must not share their existing classroom.",
              );
            await overview();
            if (parent)
              await layout.locator(".family-overview-metrics").waitFor();
            else
              await layout
                .getByText("Manage your teaching team", { exact: true })
                .waitFor();
            assert.equal(await layout.locator(".role-start").count(), 0);
          }
          assert.deepEqual(errors, []);
          console.log(
            "PASS",
            mode,
            role,
            "first-use actions, persisted appearance, keyboard and mobile",
          );
        } finally {
          await context.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
}
