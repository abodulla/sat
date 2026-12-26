import assert from "node:assert/strict";
import { chromium } from "playwright";

export async function verifyPreview(base) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      baseURL: base,
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const writes = [];
    page.on("request", (r) => {
      if (!["GET", "HEAD"].includes(r.method()))
        writes.push(new URL(r.url()).pathname);
    });
    await page.goto("/families");
    const preview = page.locator("#sharing-preview");
    await page
      .getByRole("link", { name: "Try sharing", exact: true })
      .press("Enter");
    await page.waitForURL("**/families#sharing-preview");
    await preview.getByText(/Fictional example/).waitFor();
    const scope = (name) => preview.getByLabel(name, { exact: true });
    const results = preview.locator("[aria-live]");
    const background = () =>
      preview.evaluate((node) => getComputedStyle(node).backgroundColor);
    const light = await background();
    for (const theme of ["light", "dark"]) {
      if (theme === "dark") {
        await page
          .getByRole("button", { name: "Switch to dark mode", exact: true })
          .press("Enter");
        await page.locator('html[data-public-theme="dark"]').waitFor();
        assert.notEqual(await background(), light);
      }
      for (const width of [320, 375, 390, 768, 1366, 1920]) {
        await page.setViewportSize({ width, height: 880 });
        const wrong = preview.getByRole("button", { name: "Yes", exact: true });
        await wrong.focus();
        await wrong.press("Enter");
        assert.equal(await wrong.getAttribute("aria-pressed"), "true");
        assert.ok(await wrong.evaluate((el) => document.activeElement === el));
        await preview
          .getByRole("button", { name: "No", exact: true })
          .press("Enter");
        await results.getByText(/Correct\. Attendance stays visible/).waitFor();
        for (const key of [
          "Scores",
          "Study activity",
          "Assignments",
          "Attendance",
          "Calendar",
        ])
          await scope(key).check();
        for (const text of [
          "Last practice exam",
          "Study log",
          "Classwork",
          "Present at Tuesday",
          "Review flashcards",
        ]) {
          assert.ok((await results.innerText()).includes(text));
        }
        assert.equal(await results.locator(":scope > p").count(), 6);
        await scope("Scores").press("Space");
        assert.doesNotMatch(await results.innerText(), /Last practice exam/);
        assert.match(await results.innerText(), /Present at Tuesday/);
        await preview.locator("select").selectOption("1");
        await results.getByText("No shared records.").waitFor();
        await scope("Scores").check();
        assert.doesNotMatch(await results.innerText(), /Present at Tuesday/);
        await preview.getByRole("button", { name: /Revoke all/ }).click();
        await preview.locator("select").selectOption("0");
        assert.ok(await scope("Attendance").isChecked());
        assert.ok(!(await scope("Scores").isChecked()));
        assert.ok(
          await preview.evaluate((n) => n.scrollWidth <= n.clientWidth + 1),
          "Family preview overflow at " + width,
        );
        await preview.getByRole("button", { name: /Revoke all/ }).click();
      }
      await page.setViewportSize({ width: 1366, height: 880 });
      await page.evaluate(() => {
        document.body.style.zoom = "200%";
      });
      assert.ok(
        await preview.evaluate(
          (node) => node.scrollWidth <= node.clientWidth + 1,
        ),
      );
      await page.evaluate(() => {
        document.body.style.zoom = "";
      });
    }
    await page.context().setOffline(true);
    await scope("Scores").check();
    await results.getByText(/Last practice exam/).waitFor();
    await page.context().setOffline(false);
    await page.reload();
    await results.getByText("No shared records.").waitFor();
    assert.deepEqual(writes, []);
    assert.deepEqual(errors, []);
    console.log(
      "PASS Chromium P05 U08 prediction, all scopes, independent guardians, six widths, both themes, zoom, offline and no writes",
    );
  } finally {
    await browser.close();
  }
}
