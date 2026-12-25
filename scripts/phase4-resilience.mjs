import assert from "node:assert/strict";

export async function resilience({ open, mode, base, cookieJars, ids, get }) {
  const page = await open("teacher", "instructor-lessons");
  const desk = page.locator(".lesson-desk").first();
  const toggle = desk.locator("summary").first();
  await toggle.focus();
  assert.ok(await toggle.evaluate((e) => e.matches(":focus-visible")));
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  await page.route(
    "**/api/lessons",
    async (route) => {
      await held;
      await route.continue();
    },
    { times: 1 },
  );
  await toggle.press("Enter");
  await desk.getByText("Checking classroom access…").waitFor();
  release();
  const picker = desk.getByRole("combobox", { name: "Classroom", exact: true });
  await picker.selectOption({ label: "Phase Four Algebra" });
  const refresh = desk.getByRole("button", {
    name: "Refresh classroom records",
  });
  await page.context().setOffline(true);
  await refresh.click();
  await desk.getByRole("alert").waitFor();
  await page.context().setOffline(false);
  await refresh.click();
  await picker.selectOption({ label: "Phase Four Algebra" });
  await desk
    .getByText("Check " + mode + " responses", { exact: true })
    .waitFor();
  const original = (await get("teacher")).priority;
  const draft = page
    .locator("details")
    .filter({
      has: page.locator("summary").filter({ hasText: "Teaching materials" }),
    })
    .last();
  await draft.locator("summary").first().click();
  const generate = draft.getByRole("button", { name: "Confirm and generate" });
  await generate.click();
  const area = draft.getByLabel("Editable draft");
  await area.waitFor();
  assert.match(await area.inputValue(), /Review the supplied facts/);
  // A teacher cannot request a family summary even with a valid session.
  const denied = await page.evaluate(async (id) => {
    const res = await fetch("/api/assistant", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-sat-request": "1",
        "x-sat-account": id,
      },
      body: JSON.stringify({
        kind: "family",
        confirmed: true,
        requestId: crypto.randomUUID(),
      }),
    });
    return { status: res.status, body: await res.json() };
  }, ids.teacher);
  assert.equal(denied.status, 403);
  assert.ok(!denied.body.draft);
  await page.route(
    "**/api/assistant",
    (route) =>
      route.fulfill({
        status: 503,
        json: {
          error:
            "AI drafts are unavailable. Continue with the manual tools on this page.",
        },
      }),
    { times: 1 },
  );
  await generate.click();
  await draft.getByRole("alert").filter({ hasText: "manual tools" }).waitFor();
  const priority = desk.getByLabel("Priority for this class");
  await priority.fill("Manual " + mode);
  await desk.getByRole("button", { name: "Set priority" }).click();
  await desk.getByText("Manual " + mode, { exact: true }).waitFor();
  assert.equal((await get("teacher")).priority, "Manual " + mode);
  await priority.fill(original);
  await desk.getByRole("button", { name: "Set priority" }).click();
  await desk.getByText(original, { exact: true }).waitFor();

  // Replace the cookie as another tab would. Stale writes must fail closed.
  await page.context().addCookies([
    {
      name: "sat_session_next",
      value: cookieJars.get("student").split("=")[1],
      url: base,
    },
  ]);
  await priority.fill("Wrong session");
  const [stale] = await Promise.all([
    page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/lessons") && r.request().method() === "POST",
    ),
    desk.getByRole("button", { name: "Set priority" }).click(),
  ]);
  assert.ok([401, 403, 409].includes(stale.status()), "stale session");
  assert.equal((await get("teacher")).priority, original);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page
    .locator('.role-layout.role-student[data-workspace-variant="' + mode + '"]')
    .waitFor();
  assert.equal(await page.getByLabel("Priority for this class").count(), 0);
}
