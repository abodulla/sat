import assert from "node:assert/strict";
import { chromium } from "playwright";
import { approveFixtureCenter } from "./test-center-review.mjs";
import { switchStudentWorkspace } from "./test-student-workspaces-browser.mjs";
import { testPartnerUI } from "./test-partner-ui.mjs";
import {
  testScoreChart,
  testWeeklyAgenda,
  testWorkspaceUI,
} from "./test-workspace-ui.mjs";
import {
  checkNamedDestination,
  testForcedChart,
  testForcedDrawer,
  testForcedNavigation,
  testForcedPreview,
  testGuideAnnouncements,
} from "./test-forced-colors-ui.mjs";

// The first score created a daily archive. The second is a later manual
// entry, which an explicit restore replaces and undo must recover exactly.
async function verifyUndo(page, request, mode) {
  const current = async () =>
    (await request("/api/workspace", { user: "scores" })).data.tests;
  const before = await current();
  assert.equal(before.length, 2);
  await page.goto("/?view=settings");
  await switchStudentWorkspace(page, mode);
  const expand = async () => {
    const toggle = page.getByText("Data & recovery", { exact: true });
    await toggle.waitFor();
    if (
      !(await page
        .getByRole("heading", { name: "Account recovery snapshots" })
        .isVisible())
    )
      await toggle.click();
  };
  await expand();
  await page
    .getByRole("button", { name: /Preview backup for/ })
    .first()
    .click();
  const preview = page.getByRole("region", { name: "Backup restore preview" });
  const apply = preview.getByRole("button", { name: "Restore this backup" });
  assert.ok(await apply.isDisabled());
  await preview.getByRole("textbox").fill("RESTORE");
  await apply.click();
  const undo = page.getByRole("button", { name: "Undo last restore" });
  await undo.waitFor();
  assert.ok((await current()).length < before.length);
  await page.reload();
  await expand();
  page.once("dialog", (dialog) => dialog.dismiss());
  await undo.click();
  await undo.waitFor();
  assert.ok((await current()).length < before.length);
  page.once("dialog", (dialog) => dialog.accept());
  await undo.click();
  await undo.waitFor({ state: "hidden" });
  assert.deepEqual(await current(), before);
  console.log("PASS Q11", mode, "preview, restore, reload, cancel and undo");
}

export async function verifyUI({ base, cookieJars, request, registerAccount }) {
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
  const admin = (await request("/api/auth/me", { user: "admin" })).user;
  const create = async (user, role = "student") => {
    const email = "quality-" + user + "@example.test";
    const { user: account } = await registerAccount(user, {
      name: "Quality " + user,
      email,
      password: "isolated-quality-tests",
      role: role === "instructor" ? "student" : role,
      preferredExam: "sat",
    });
    if (role === "center")
      await approveFixtureCenter(request, user, account.id);
    if (role === "instructor")
      await request("/api/admin/users", {
        user: "admin",
        method: "POST",
        expectedAccountId: admin.id,
        body: { email, role, reason: "Isolated classroom checks" },
      });
    return cookieJars.get(user);
  };
  const browser = await chromium.launch();
  const errors = [];
  const open = async (user, options = {}) => {
    const page = await browser.newPage({
      baseURL: base,
      reducedMotion: "reduce",
      ...options,
    });
    page.on("pageerror", (error) => errors.push(error.message));
    if (user)
      await page.context().addCookies([
        {
          name: "sat_session_next",
          url: base,
          value: cookieJars.get(user).split("=")[1],
        },
      ]);
    await page.goto("/");
    return page;
  };
  try {
    const guest = await open(null, { forcedColors: "active" });
    await testForcedPreview(guest);
    await guest.goto("/help");
    await testGuideAnnouncements(guest);
    await guest.close();
    await create("scores");
    const scores = await open("scores", {
      locale: "ar-EG",
      timezoneId: "America/Los_Angeles",
    });
    await testScoreChart(scores);
    await scores.emulateMedia({ forcedColors: "active" });
    await scores.goto("/");
    await testForcedChart(scores);
    await scores.goto("/?view=history");
    await scores.getByRole("button", { name: "Sections", exact: true }).click();
    await testForcedChart(scores, true);
    await scores.emulateMedia({ forcedColors: "none" });
    for (const mode of ["dynamic", "ai"])
      await verifyUndo(scores, request, mode);
    await scores.close();
    for (const mode of ["ai", "dynamic"]) {
      const cookies = [
        await create(mode + "-learner"),
        await create(mode + "-peer"),
      ];
      await testPartnerUI({ base, cookies, mode });
    }
    let total = 0;
    for (const role of ["student", "instructor", "parent", "center", "admin"]) {
      if (role !== "admin") await create(role, role);
      const page = await open(role);
      for (const mode of ["ai", "dynamic"]) {
        for (const theme of ["light", "dark"]) {
          await page.emulateMedia({ forcedColors: "none" });
          await page.goto("/?view=dashboard");
          const screens = await testWorkspaceUI(
            page,
            role,
            mode,
            theme,
            async (page, id) => {
              await checkNamedDestination(page);
              if (id === "plan") await testWeeklyAgenda(page);
            },
          );
          total += screens.length;
          await page.goto("/?view=dashboard");
          await page.locator(".role-layout.role-" + role).waitFor();
          await page.emulateMedia({ forcedColors: "active" });
          await testForcedNavigation(page);
          await testForcedDrawer(page);
          console.log(
            "PASS Phase 8",
            role,
            mode,
            theme,
            screens.length,
            "destinations",
          );
        }
      }
      await page.close();
    }
    assert.equal(total, 292);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
