import assert from "node:assert/strict";
import { chromium } from "playwright";

export async function verifyPreview(base) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      baseURL: base,
      reducedMotion: "reduce",
    });
    const writes = [];
    page.on("request", (r) => {
      if (!["GET", "HEAD"].includes(r.method()))
        writes.push(new URL(r.url()).pathname);
    });
    await page.goto("/families");
    const preview = page.locator("#sharing-preview");
    const scope = (name) => preview.getByLabel(name, { exact: true });
    const results = preview.locator("[aria-live]");
    for (const width of [320, 375, 390, 768, 1366, 1920]) {
      await page.setViewportSize({ width, height: 880 });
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
    await scope("Scores").check();
    await page.reload();
    await results.getByText("No shared records.").waitFor();
    assert.deepEqual(writes, []);
    console.log(
      "PASS Chromium P05 U08 prediction, all scopes, independent guardians, six widths and no writes",
    );
  } finally {
    await browser.close();
  }
}
