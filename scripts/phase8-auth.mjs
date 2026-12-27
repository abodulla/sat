import assert from "node:assert/strict";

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
      await page.getByLabel("Private invitation link").fill(link);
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
        .getByText("Study preferences and workspace", { exact: true })
        .click();
      const choice = page.getByRole("radio", { name: workspace, exact: true });
      await choice.focus();
      await choice.press("Space");
      assert.ok(await choice.isChecked());
    } else await page.getByRole("checkbox").check();
    await refresh(4);
    if (workspace) {
      await page
        .getByText("Study preferences and workspace", { exact: true })
        .click();
      assert.ok(
        await page
          .getByRole("radio", { name: workspace, exact: true })
          .isChecked(),
      );
    } else assert.equal(await page.getByRole("checkbox").isChecked(), false);
    await finishAuthChecks(page);
    await page.goto(
      "/?entry=register#invite=" + (await invite("other@example.test", role)),
    );
    await button("Resume registration").click();
    await page.getByText(/draft belongs to a different invitation/).waitFor();
    assert.equal(await address.inputValue(), "");
    await button("Discard draft").click();
    await address.fill("other@example.test");
    await secret.fill(password);
    await button("Use a different invitation").click();
    assert.equal(await address.inputValue(), "");
    assert.equal(await secret.inputValue(), "");
    await page.getByLabel("Private invitation link").fill(link);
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
      workspace ?? "",
    );
  }
}
