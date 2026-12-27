import assert from "node:assert/strict";
import { join } from "node:path";

const button = (scope, name) =>
  scope.getByRole("button", { name, exact: true });

// Check the feature controls inside both saved shells, including 200% reflow.
async function layout(page, name, control) {
  const shell = page.locator(".role-layout");
  const mode = await shell.getAttribute("data-workspace-variant");
  const original = await shell.getAttribute("data-workspace-theme");
  for (const theme of [original === "light" ? "dark" : "light", original]) {
    await button(page, "Switch to " + theme + " mode").press("Enter");
    await page
      .locator('[data-workspace-theme="' + theme + '"].role-layout')
      .waitFor();
    for (const [width, zoom = 1] of [
      [320],
      [375],
      [390],
      [768],
      [1366],
      [1920],
      [1366, 2],
    ]) {
      const label = [mode, name, theme, width, zoom].join("-");
      await page.setViewportSize({ width, height: 880 });
      await page.evaluate((z) => {
        document.body.style.zoom = String(z);
      }, zoom);
      await control.focus();
      await control.scrollIntoViewIfNeeded();
      const fits = await control.evaluate(async (el) => {
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        const rect = el.getBoundingClientRect();
        return (
          matchMedia("(prefers-reduced-motion: reduce)").matches &&
          document.activeElement === el &&
          rect.width > 0 &&
          rect.left >= -2 &&
          rect.right <= innerWidth + 2 &&
          document.documentElement.scrollWidth <= innerWidth + 2
        );
      });
      const dir = process.env.SAT_TEST_ARTIFACT_DIR;
      if (dir && (!fits || width === 320 || width === 1366))
        await page.screenshot({
          path: join(dir, label + ".png"),
          animations: "disabled",
        });
      assert.ok(fits, label + " motion, keyboard focus and fit");
    }
    await page.evaluate(() => {
      document.body.style.zoom = "";
    });
  }
  console.log(
    "PASS",
    mode,
    name,
    "light/dark, keyboard, reduced motion and 200% zoom",
  );
}

async function submit(control, path) {
  const [res] = await Promise.all([
    control
      .page()
      .waitForResponse(
        (r) =>
          r.request().method() === "POST" && new URL(r.url()).pathname === path,
      ),
    control.press("Enter"),
  ]);
  assert.equal(res.status(), 200, await res.text());
  return res.json();
}

export async function gifts({
  open,
  parent,
  call,
  gift,
  read,
  write,
  ids,
  learners,
}) {
  const page = await open(parent, "parent-notifications");
  const panel = page.getByRole("region", { name: "Prepaid gifts" });
  const path = "/api/family-gifts";
  await submit(button(panel, "Preview gift"), path);
  await panel.getByText(/Alexandra Martin/).waitFor();
  const pay = button(panel, "Simulate payment");
  await layout(page, "gift-preview", pay);
  // Drop the response *after* the server commits. A retry must reuse the order.
  await page.route("**/api/family-gifts?*", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await route.fetch();
    await route.abort();
  });
  await pay.press("Enter");
  await button(panel, "Retry gift action").waitFor();
  await page.unroute("**/api/family-gifts?*");
  const paid = await submit(button(panel, "Retry gift action"), path);
  assert.equal(paid.gifts.length, 1);
  assert.ok(paid.gifts[0].active);
  const when = panel.getByLabel("Delivery time");
  const text = panel.getByLabel("Gift message (optional)");
  await when.fill(new Date(Date.now() + 86400000).toISOString().slice(0, 16));
  await submit(button(panel, "Schedule message"), path);
  const edit = button(panel, "Save changes");
  await layout(page, "gift-message", edit);
  await text.fill("Good luck with your review!");
  await page.keyboard.press("Tab");
  assert.ok(await when.evaluate((el) => document.activeElement === el));
  await submit(edit, path);
  await page.reload();
  await edit.waitFor();
  assert.equal(await text.inputValue(), "Good luck with your review!");
  await submit(button(panel, "Cancel message"), path);
  await panel.getByText(/Message cancelled/).waitFor();
  assert.equal((await call(parent, gift)).gifts[0].message.state, "cancelled");
  await when.fill(new Date(Date.now() + 86400000).toISOString().slice(0, 16));
  await submit(button(panel, "Schedule message"), path);
  // Simulate a scheduled time passing while the panel is closed.
  await page.goto("about:blank");
  const key = "family-gifts:simulation:v1:" + ids[learners[0]];
  const stored = read(key);
  stored[0].message.sendAt = new Date(Date.now() - 1000).toISOString();
  write(key, stored);
  await page.goto("/?view=parent-notifications");
  await panel.getByText(/Simulated delivery recorded/).waitFor();
  const receipt = (await call(parent, gift)).gifts[0].message;
  await page.reload();
  await panel.getByText(/Simulated delivery recorded/).waitFor();
  assert.deepEqual((await call(parent, gift)).gifts[0].message, receipt);
}

export async function allocation({ open, center, names }) {
  const page = await open(center, "center-classrooms");
  const classroom = page
    .locator(".consent-link-card")
    .filter({ hasText: names[0] });
  await button(classroom, "Manage classroom").press("Enter");
  await page
    .locator("summary")
    .filter({ hasText: "Sponsored study seats" })
    .press("Enter");
  await page.getByText("Seat demand forecast", { exact: true }).waitFor();
  const select = page.getByLabel("Select all uncovered learners");
  await page
    .getByText(
      /5 enrollments in 2 managed classes .* 3 unique learners .* 1 already covered/,
    )
    .waitFor();
  await page.getByText(/One seat per active learner/).waitFor();
  await layout(page, "forecast", select);
  await select.press("Space");
  const path = "/api/center/seat-planning";
  const { preview } = await submit(button(page, "Preview batch"), path);
  assert.equal(preview.learners.length, 2);
  await page.getByLabel("Batch reason").fill("Two study groups");
  const confirm = button(page, "Confirm simulated allocation");
  await page.keyboard.press("Tab");
  assert.ok(await confirm.evaluate((el) => document.activeElement === el));
  await layout(page, "allocation", confirm);
  assert.equal((await submit(confirm, path)).allocated, 2);
  await page.getByText(/Simulated allocation saved for 2 learners/).waitFor();
  await page.getByText("Everyone has coverage.").waitFor();
}

export async function suggestions({ open, center, rooms, names }) {
  const page = await open(center, "center-reports");
  await page
    .getByRole("combobox", { name: "Filter by classroom", exact: true })
    .selectOption(rooms[0]);
  await page.getByText("Center assistant", { exact: true }).waitFor();
  await page
    .getByText(new RegExp("Academic follow-up .*" + names[0]))
    .waitFor();
  const path = "/api/center/assistant";
  const announce = button(page, "Confirm announcement");
  await layout(page, "assistant", announce);
  assert.equal((await submit(announce, path)).saved, "announcement");
  const event = button(page, "Confirm timetable event");
  await page.getByText("Announcement posted in class notices.").waitFor();
  await layout(page, "timetable", event);
  assert.equal((await submit(event, path)).saved, "timetable");
  await page
    .getByText("Timetable event added to the classroom schedule.")
    .waitFor();
}

export async function withdrawScores({
  open,
  parent,
  ids,
  learners,
  names,
  text,
  withdraw,
}) {
  const page = await open(parent, "parent-calendar");
  await page.locator("#family-child-selection").selectOption(ids[learners[0]]);
  const summary = page.locator("summary").filter({ hasText: names[0] }).first();
  await summary.press("Enter");
  const meeting = summary.locator("..");
  await meeting.getByText("Contact instructor", { exact: true }).press("Enter");
  await meeting.getByLabel(/Message about/).fill(text);
  await button(meeting, "Preview message").press("Enter");
  const preview = page.getByText(text, { exact: true });
  await preview.waitFor();
  await button(meeting, "Confirm and send").focus();
  await withdraw();
  await preview.waitFor({ state: "detached" });
  await page.getByText(names[0] + " · present", { exact: false }).waitFor();
  assert.equal(await button(page, "Confirm and send").count(), 0);
}
