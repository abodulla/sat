import assert from "node:assert/strict";
import { dynamicWorkspaceEnabled } from "../lib/domain/workspace-experience.ts";

export const studyPreferencesLabel = dynamicWorkspaceEnabled
  ? "Study preferences and workspace"
  : "Study preferences";

export async function assertNoWorkspacePicker(page) {
  assert.equal(await page.locator("#workspace-experience-switch, #role-mode-choice, #student-workspace-setting").count(), 0);
  assert.equal(await page.getByRole("radio", { name: /^(AI|Dynamic) Workspace$/ }).count(), 0);
  assert.equal(await page.getByText(/Dynamic Workspace|Both layouts|Change your layout in Profile/i).count(), 0);
}

// Use the local-auth private outbox and browser guards. No public signup,
// provider calls or access grants are needed to exercise every registration.
export async function verifyRegistrationContinuity({
  openPage,
  invite,
  password,
  finishAuthChecks,
}) {
  for (const [label, role, workspace] of [
    ["Student", "student", "Dynamic Workspace"],
    ["Student", "student", "AI Workspace"],
    ["Parent", "parent"],
    ["Instructor", "instructor"],
    ["Tutor", "instructor"],
    ["Learning center", "center"],
  ]) {
    const { page } = await openPage();
    const email = "continuity-" + role + "@example.test";
    const token = await invite(email, role);
    const link = "/?entry=register#invite=" + token;
    const button = (name) => page.getByRole("button", { name, exact: true });
    const address = page.locator("#auth-email");
    const secret = page.locator("#auth-password");
    const panel = (step) =>
      page.locator('.platinum-registration-panel[data-step="' + step + '"]');
    const next = () => button("Continue").click();
    const enter = async () => {
      await secret.fill(password);
      await page.getByLabel("Confirm password", { exact: true }).fill(password);
      await next();
    };
    const refresh = async (step) => {
      await panel(step).waitFor();
      const storage = await page.evaluate(() =>
        JSON.stringify([sessionStorage, localStorage, history.state]),
      );
      assert.ok(!storage.includes(password) && !storage.includes(token));
      assert.equal(new URL(page.url()).hash, "");
      await finishAuthChecks(page);
      await page.reload();
      await button("Resume registration").click();
      await page.getByText(/draft belongs to a different registration/).waitFor();
      assert.equal(await address.inputValue(), "");
      await page.goto(link);
      // Hash navigation reuses the tab. Wait for the invited form to mount
      // before resuming, so we never click the previous public form.
      await button("Register without this invitation").waitFor();
      await button("Resume registration").click();
      await page.waitForFunction(
        () => !!document.getElementById("auth-email")?.value,
      );
      assert.equal(await address.inputValue(), email);
      assert.equal(await secret.inputValue(), "");
      await enter();
      await panel(Math.max(2, step)).waitFor();
    };
    await page.emulateMedia({ reducedMotion: "reduce" });
    if (workspace === "Dynamic Workspace")
      await page.setViewportSize({ width: 375, height: 800 });
    await page.goto(link);
    await address.fill(email);
    await page.getByRole("checkbox", { name: /Remember my answers/ }).check();
    await refresh(1);
    await button(label).click();
    await refresh(2);
    assert.equal(await button(label).getAttribute("aria-pressed"), "true");
    await next();
    const name = page.locator("#auth-name");
    await name.fill("Private Profile");
    await refresh(3);
    assert.equal(await name.inputValue(), "Private Profile");
    await next();
    await panel(4).waitFor();
    await page.goBack();
    await panel(3).waitFor();
    await page.goForward();
    await panel(4).waitFor();
    if (workspace) {
      await page
        .getByText(studyPreferencesLabel, { exact: true })
        .click();
      if (dynamicWorkspaceEnabled) {
        const choice = page.getByRole("radio", { name: workspace, exact: true });
        await choice.focus();
        await choice.press("Space");
        assert.ok(await choice.isChecked());
      } else {
        await assertNoWorkspacePicker(page);
        await page.getByLabel("How I like to learn").selectOption("mixed");
      }
    } else await page.getByRole("checkbox").check();
    await refresh(4);
    if (workspace) {
      await page
        .getByText(studyPreferencesLabel, { exact: true })
        .click();
      if (dynamicWorkspaceEnabled) {
        assert.ok(
          await page
            .getByRole("radio", { name: workspace, exact: true })
            .isChecked(),
        );
      } else {
        await assertNoWorkspacePicker(page);
        assert.equal(await page.getByLabel("How I like to learn").inputValue(), "mixed");
      }
    } else assert.equal(await page.getByRole("checkbox").isChecked(), false);
    await finishAuthChecks(page);
    await page.goto(
      "/?entry=register#invite=" + (await invite("other@example.test", role)),
    );
    await button("Resume registration").click();
    await page.getByText(/draft belongs to a different registration/).waitFor();
    assert.equal(await address.inputValue(), "");
    await button("Discard draft").click();
    await address.fill("other@example.test");
    await secret.fill(password);
    await button("Register without this invitation").click();
    assert.equal(await address.inputValue(), "");
    assert.equal(await secret.inputValue(), "");
    assert.equal(await page.getByLabel("Private invitation link").count(), 0);
    await address.fill(email);
    await enter();
    await panel(2).waitFor();
    await page.goBack();
    await panel(1).waitFor();
    assert.equal(await secret.inputValue(), "");
    await page.goForward();
    await panel(1).waitFor();
    assert.equal(await secret.inputValue(), "");
    await finishAuthChecks(page);
    await page.close();
    console.log(
      "PASS: registration refresh, history and invitation isolation for",
      label,
      workspace && !dynamicWorkspaceEnabled ? "AI (no picker)" : workspace ?? "",
    );
  }
}
