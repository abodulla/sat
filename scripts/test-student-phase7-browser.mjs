// Pass two fresh, invited example.test learners with a metered tutoring plan
// and loopback transcription, agent and tutor providers.
import assert from "node:assert/strict";
import { dynamicWorkspaceEnabled } from "../lib/domain/workspace-experience.ts";

import { switchStudentWorkspace } from "./test-student-workspaces-browser.mjs";

export async function testStudentPhase7Browser({ base, cookies }) {
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(cookies.length, 2);
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  // Headless Shell needs the fake UI flag to accept a simulated device.
  // Keep it out of the denial test because it overrides browser permissions.
  let recordingBrowser;
  const button = (p, name) => p.getByRole("button", { name, exact: true });
  const click = (p, name) => button(p, name).click();
  const open = async (p, label) => {
    const summary = p.locator("summary").getByText(label, { exact: true });
    await summary.focus();
    await p.keyboard.press("Enter");
  };
  const errors = [];
  try {
    recordingBrowser = await chromium.launch({
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
      ],
    });
    const [page, peer] = await Promise.all(
      cookies.map(async (cookie) => {
        const profile = await (
          await fetch(base + "/api/account/profile", {
            headers: { cookie, "x-sat-request": "1" },
          })
        ).json();
        assert.equal(profile.user.role, "student");
        assert.match(profile.user.email, /@example\.test$/);
        const p = await browser.newPage({
          baseURL: base,
          reducedMotion: "reduce",
        });
        p.on("pageerror", (e) => errors.push(e.message));
        p.setDefaultTimeout(20000);
        await p.context().addCookies([
          {
            name: "sat_session_next",
            value: cookie.split("=")[1],
            url: base,
          },
        ]);
        await p.goto("/?view=tutor", { waitUntil: "domcontentloaded" });
        return p;
      }),
    );
    const media = "Handwriting review and voice tutoring";
    const partner = "Study partner matching",
      battle = "SAT Battle Mode";
    const consent = page.getByRole("checkbox", {
      name: /I consent to recording/,
    });
    const draft = page.getByLabel("What would you like to understand?");
    const review = page.getByLabel("Review transcription");
    const root = page.locator(".role-layout.role-student");
    const pages = [page, peer];
    const help = await page.request.get("/help");
    assert.equal(help.status(), 200);
    assert.match(help.headers()["permissions-policy"], /microphone=\(\)/);
    let voiceUploads = 0;
    function countVoiceUploads(req) {
      if (
        req.method() === "POST" &&
        req.url() === base + "/api/student/transcribe" &&
        req.postDataJSON().kind === "voice"
      )
        voiceUploads++;
    }
    page.on("request", countVoiceUploads);
    // Keep both independent moderation paths, even with a single layout.
    for (const report of [false, true]) {
      const mode = report && dynamicWorkspaceEnabled ? "dynamic" : "ai";
      await page.setViewportSize({ width: 1440, height: 900 });
      // Deny browser permission first, without modifying server headers.
      await page.context().clearPermissions();
      await page.context().grantPermissions([], { origin: base });
      const beforeVoice = voiceUploads;
      if (report) await page.goto("/?view=tutor");
      await switchStudentWorkspace(page, mode);
      await page
        .getByText(/remaining on this plan/)
        .first()
        .waitFor();
      await open(page, media);
      await open(page, partner);
      await open(page, battle);
      await button(page, "Find a study partner").waitFor();
      for (const theme of ["light", "dark"]) {
        if ((await root.getAttribute("data-workspace-theme")) !== theme)
          await click(page, "Switch to " + theme + " mode");
        await page
          .locator('[data-workspace-theme="' + theme + '"]')
          .first()
          .waitFor();
        for (const width of [320, 375, 390, 768, 1366, 1440, 1920]) {
          await page.setViewportSize({ width, height: 900 });
          for (const zoom of [1, 2]) {
            await page.evaluate(
              (z) => (document.body.style.zoom = String(z)),
              zoom,
            );
            const overflow = await page
              .locator(".tutor-matching,.tutor-input")
              .evaluateAll((all) =>
                all.map((e) => e.scrollWidth - e.clientWidth),
              );
            assert.ok(
              overflow.length === 2 && overflow.every((n) => n <= 2),
              JSON.stringify({ mode, theme, width, zoom, overflow }),
            );
          }
          await page.evaluate(() => (document.body.style.zoom = ""));
        }
      }
      console.log(mode, "layout matrix passed");
      assert.ok(await button(page, "Start recording").isDisabled());
      assert.equal(
        await page.evaluate(
          async () =>
            (await navigator.permissions.query({ name: "microphone" })).state,
        ),
        "denied",
      );
      await consent.check();
      await click(page, "Start recording");
      await page.getByText(/Microphone access was denied/).waitFor();
      assert.equal(voiceUploads, beforeVoice);
      assert.equal(await consent.isChecked(), false);
      await draft.fill("Can I ask by typing?");
      assert.equal(await draft.inputValue(), "Can I ask by typing?");
      await draft.clear();
      const image = await page.locator(".tutor-input summary").screenshot();
      const upload = () =>
        page.locator('input[accept="image/jpeg,image/png"]').setInputFiles({
          name: "writing.png",
          mimeType: "image/png",
          buffer: image,
        });
      await upload();
      await review.fill("Edited question");
      await click(page, "Delete transcription");
      assert.equal(await draft.inputValue(), "");
      await upload();
      await review.fill("Explain this equation");
      await click(page, "Confirm and add to draft");
      assert.equal(await draft.inputValue(), "Explain this equation");
      await click(page, "Send message");
      await page
        .getByText(/temporarily unavailable.*built-in guidance/)
        .waitFor();
      console.log(mode, "handwriting, permission denial and outage passed");
      const voice = await recordingBrowser.newPage({
        baseURL: base,
        reducedMotion: "reduce",
      });
      voice.on("pageerror", (e) => errors.push(e.message));
      await voice.context().addCookies(await page.context().cookies());
      await voice.context().grantPermissions(["microphone"], { origin: base });
      voice.on("request", countVoiceUploads);
      const workspace = await voice.goto("/?view=tutor");
      assert.equal(
        workspace.headers()["permissions-policy"],
        "camera=(), microphone=(self), geolocation=(), payment=()",
      );
      await voice
        .locator(`.role-layout[data-workspace-variant="${mode}"]`)
        .waitFor();
      assert.ok(
        await voice.evaluate(() =>
          document.featurePolicy.allowsFeature("microphone"),
        ),
      );
      await open(voice, media);
      const agree = voice.getByRole("checkbox", {
        name: /I consent to recording/,
      });
      await agree.check();
      await click(voice, "Start recording");
      await click(voice, "Discard recording");
      assert.ok(await button(voice, "Start recording").isDisabled());
      assert.equal(voiceUploads, beforeVoice);
      await agree.check();
      await click(voice, "Start recording");
      await button(voice, "Stop and transcribe").waitFor();
      await voice.waitForTimeout(750);
      await click(voice, "Stop and transcribe");
      const transcript = voice.getByLabel("Review transcription");
      await transcript.waitFor();
      assert.equal(voiceUploads, beforeVoice + 1);
      assert.equal(await transcript.inputValue(), "What is the value of x?");
      await click(voice, "Delete transcription");
      assert.equal(
        await voice
          .getByLabel("What would you like to understand?")
          .inputValue(),
        "",
      );
      assert.ok(await button(voice, "Start recording").isDisabled());
      await voice.close();
      console.log(mode, "voice passed");
      await Promise.all(
        pages.map(async (p) => {
          await p.goto("/?view=tutor");
          await open(p, battle);
          await click(p, "Find a battle");
        }),
      );
      await click(page, "Refresh match");
      await Promise.all(
        pages.map(async (p) => {
          for (let n = 1; n <= 3; n++) {
            await p.getByText(new RegExp("^Question " + n + " of 3")).waitFor();
            await p
              .getByRole("group", { name: "Battle question" })
              .getByRole("button")
              .first()
              .click();
            if (n === 1) {
              await p.getByText(/^Question 2 of 3/).waitFor();
              await p.reload();
              await open(p, battle);
            }
          }
        }),
      );
      await page.getByText(/Battle complete/).waitFor();
      await button(peer, "Close results").waitFor();
      await click(page, "Close results");
      await click(peer, "Close results");
      await button(page, "Find a battle").waitFor();
      for (const p of pages) {
        await open(p, battle);
        await open(p, partner);
        await click(p, "Find a study partner");
      }
      await click(page, "Refresh match");
      for (const p of pages) await click(p, "Accept partner");
      for (const p of pages) await click(p, "I’m ready");
      await page.getByText(/Both ready/).waitFor();
      if (!report) await click(page, "Withdraw");
      else {
        await open(page, "Report or block this student");
        await click(page, "Submit report");
        await button(page, "Reported").waitFor();
        await click(page, "Block and leave");
      }
      await button(page, "Find a study partner").waitFor();
      console.log(mode, "matching and battle passed");
      await page.goto("/?view=agent");
      const tasks = async () => {
        const response = await page.request.get("/api/workspace", {
          headers: { "x-sat-request": "1" },
        });
        assert.equal(response.status(), 200);
        return (await response.json()).data.tasks;
      };
      const before = await tasks();
      const run = () => click(page, "Build my next study plan");
      await run();
      await click(page, "Reject proposal");
      assert.deepEqual(await tasks(), before);
      await run();
      await click(page, "Approve and add tasks");
      await page.getByText(/Approved tasks added/).waitFor();
      let saved;
      for (let i = 0; i < 30; i++) {
        saved = (await tasks()).filter(
          (t) => t.title === "Practice original SAT reading evidence",
        );
        if (saved.length) break;
        await page.waitForTimeout(250);
      }
      assert.equal(saved.length, 1, "Approved task should persist once");
      console.log(mode, "agent passed");
    }
    assert.deepEqual(errors, []);
  } finally {
    await recordingBrowser?.close();
    await browser.close();
  }
}

// Call with an independent integration worker after administrator fixture login.
// The isolated provider should return a transcription for input_audio/image_url
// and a 503 for "Explain this equation" to exercise live tutor fallback.
export async function runStudentPhase7({
  base,
  request,
  registerAccount,
  cookieJars,
  adminId,
}) {
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
  const { studentApi } = await import("./phase7-student-api.mjs");
  const cookies = [],
    ids = [];
  for (let i = 0; i < 6; i++) {
    const user = "phase-seven-learner-" + i;
    const profile = await registerAccount(user, {
      name: "Test Student " + i,
      email: user + "@example.test",
      password: "student-test-password",
      role: "student",
      preferredExam: "sat",
      setup: { method: "practice" },
    });
    cookies.push(cookieJars.get(user));
    ids.push(profile.user.id);
  }
  await studentApi({ base, cookies, ids });
  console.log("PASS student API, peer privacy and active exam exclusions");
  const admin = { user: "admin", expectedAccountId: adminId };
  const catalog = "/api/admin/commercial";
  async function assign(planId, count, recipients) {
    const { revision } = await request(catalog, admin);
    await request(catalog, {
      ...admin,
      method: "PUT",
      body: {
        action: "publish-plan",
        planId,
        name: "Student phase seven " + count,
        description: "Isolated student checks",
        roles: ["student"],
        active: true,
        durationDays: 2,
        reason: "Isolated tests",
        expectedRevision: revision,
        benefits: {
          "ai.tutoring": {
            enabled: true,
            limit: { count, window: "assignment" },
          },
        },
      },
    });
    for (const accountId of recipients)
      await request(catalog + "/account", {
        ...admin,
        method: "PUT",
        body: {
          action: "assign-plan",
          accountId,
          planId,
          planVersion: 1,
          expectedRevision: 0,
          source: "manual",
          reason: "Isolated student checks",
        },
      });
  }
  await assign("phase7-one-use", 1, [ids[0]]);
  const learner = { user: "phase-seven-learner-0", expectedAccountId: ids[0] };
  const transcribe = (status) =>
    request("/api/student/transcribe", {
      ...learner,
      method: "POST",
      status,
      body: {
        requestId: crypto.randomUUID(),
        kind: "handwriting",
        consent: true,
        dataUrl:
          "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      },
    });
  assert.equal((await transcribe(200)).text, "What is the value of x?");
  assert.equal((await transcribe(429)).code, "usage_limit");
  const access = await request("/api/account/study-access", learner);
  assert.equal(access.usage.tutor.remaining, 0);
  console.log("PASS transcription consumes the shared tutoring allowance once");
  if (process.env.SAT_BROWSER_TESTS !== "1") return;
  await assign("student-phase7", 24, ids.slice(4));
  await testStudentPhase7Browser({ base, cookies: cookies.slice(4) });
}
