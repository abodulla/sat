// Explicit rehearsal only. Continue the second learner's real timed simulation
// after the server's ten-minute break. No clock override and no module grading.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { login, finish, capture, evidence, base } from "./browser.mjs";

const browser = await chromium.launch();
try {
  const page = await login(browser, "learner2");
  await page
    .getByRole("button", { name: "Resume exam", exact: true })
    .first()
    .click();
  const screen = page.getByRole("region", { name: "Scheduled exam break" });
  await screen.waitFor();
  await capture(page, "exam-break");
  assert.equal(await page.locator(".exam-question").count(), 0);
  await page.reload();
  await screen.waitFor();
  const math = screen.getByRole("button", {
    name: "Continue to Math",
    exact: true,
  });
  if (await math.isDisabled()) {
    console.log(
      "PASS real break restored. Waiting for the server timer before Math.",
    );
    await screen
      .getByRole("heading", { name: "Your break is complete" })
      .waitFor({ timeout: 620000 });
  }
  const denied = await page.request.post("/api/tutor", {
    headers: { "X-SAT-Request": "1", Origin: base },
    data: { context: "study", message: "How can I plan my week?" },
  });
  assert.equal(denied.status(), 409);
  await math.click();
  await page.locator(".exam-active-header").waitFor();
  await page.locator(".exam-question button.option").first().click();
  await page
    .getByRole("status", { name: "Exam answer save status" })
    .getByText("Saved", { exact: true })
    .waitFor();
  await page.reload();
  await page.locator(".exam-question button.option.selected").waitFor();
  const stats = await finish(page);
  await writeFile(
    join(evidence, "exam-resume.json"),
    JSON.stringify(
      {
        breakReload: true,
        assistanceBlocked: true,
        mathAnswerRetained: true,
        stats,
      },
      null,
      2,
    ),
  );
  console.log(
    "PASS break, blocked assistance, Math timer and saved answer after reload",
  );
} finally {
  await browser.close();
}
