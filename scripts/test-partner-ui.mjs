// Supply a fresh pair of verified example.test students per workspace mode.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { switchStudentWorkspace } from "./test-student-workspaces-browser.mjs";

export async function testPartnerUI({ base, cookies, mode }) {
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(cookies.length, 2);
  assert.ok(["ai", "dynamic"].includes(mode));
  const browser = await chromium.launch();
  const errors = [];
  const button = (page, name) =>
    page.getByRole("button", { name, exact: true });
  const open = (page, name) =>
    page.locator("summary").getByText(name, { exact: true }).press("Enter");
  try {
    const [learner, peer] = await Promise.all(
      cookies.map(async (cookie) => {
        const profile = await (
          await fetch(base + "/api/account/profile", {
            headers: { cookie, "x-sat-request": "1" },
          })
        ).json();
        assert.equal(profile.user.role, "student");
        assert.match(profile.user.email, /@example\.test$/);
        const page = await browser.newPage({
          baseURL: base,
          reducedMotion: "reduce",
        });
        page.on("pageerror", (error) => errors.push(error.message));
        page.setDefaultTimeout(20000);
        await page
          .context()
          .addCookies([
            {
              name: "sat_session_next",
              value: cookie.split("=")[1],
              url: base,
            },
          ]);
        await page.goto("/?view=tutor");
        await switchStudentWorkspace(page, mode);
        await open(page, "Study partner matching");
        await button(page, "Find a study partner").waitFor();
        return page;
      }),
    );
    const pair = [learner, peer];
    for (const page of pair) await button(page, "Find a study partner").click();
    await button(learner, "Refresh match").click();
    for (const page of pair) await button(page, "Accept partner").click();
    for (const page of pair) await button(page, "I’m ready").click();
    await learner.getByText(/Both ready/).waitFor();
    await open(learner, "Report or block this student");
    await button(learner, "Submit report").click();
    await button(learner, "Reported").waitFor();

    // Peer polling can remove the match after the block is stored but before
    // pool cleanup. Reproduce that conflict without depending on timer skew.
    const actions = [];
    await learner.route(base + "/api/student/peers", async (route) => {
      const { action } = route.request().postDataJSON();
      if (actions.length || action === "block") actions.push(action);
      if (action !== "block") return route.continue();
      const response = await route.fetch();
      if (response.status() !== 200) return route.fulfill({ response });
      assert.equal((await response.json()).state, "idle");
      await route.fulfill({
        status: 409,
        json: { error: "This match changed. Refresh and try again." },
      });
    });
    await button(learner, "Block and leave").click();
    await button(learner, "Find a study partner").waitFor();
    assert.deepEqual(actions, ["block", "status"]);
    await learner
      .getByText(/The match changed. Your last action could not be confirmed/)
      .waitFor();
    assert.equal(await button(learner, "Block and leave").count(), 0);
    await learner.reload();
    await open(learner, "Study partner matching");
    await button(learner, "Find a study partner").waitFor();
    assert.deepEqual(errors, []);
    console.log(mode, "partner conflict passed");
  } finally {
    await browser.close();
  }
}
