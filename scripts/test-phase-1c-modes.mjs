import { availableWorkspaceModes, dynamicWorkspaceEnabled } from "../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";
import { selectPreviewRole } from "./test-phase-1c.mjs";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { switchStudentWorkspace } from "./test-student-workspaces-browser.mjs";

const day = 86400000,
  teaching = "/api/permissions",
  coverage = "/api/administrative-duties",
  staff = "/api/center/staff",
  users = "/api/admin/users";
const admin = "admin",
  center = "managed-center",
  parent = "parent",
  student = "managed-student",
  owner = "matrix-owner";
const opposite = (mode) => (mode === "ai" ? "dynamic" : "ai");
const review = (g, decision, extra = {}) => ({
  action: "review",
  grantId: g.id,
  decision,
  expectedReview: g.reviewAt ?? null,
  reviewVersion: g.reviewVersion,
  reason: {
    retain: "Responsibilities confirmed",
    modify: "Change in duties",
    revoke: "Assignment ended",
  }[decision],
  ...extra,
});
const waitUntil = (deadline) => delay(Math.max(0, deadline - Date.now() + 20));

export async function verifyModes({
  request,
  registerAccount,
  base,
  cookieJars,
  centerFixtures,
  gate,
}) {
  assert.equal(new URL(base).hostname, "127.0.0.1");
  const identity = async (user) =>
    (await request("/api/auth/me", { user })).user;
  const ids = new Map();
  const call = async (
    user,
    path,
    body,
    status = 200,
    method = body ? "POST" : "GET",
  ) => {
    if (!ids.has(user)) ids.set(user, (await identity(user)).id);
    return request(path, {
      user,
      body,
      status,
      method,
      expectedAccountId: ids.get(user),
    });
  };
  const history = async () =>
    (await call(admin, "/api/admin/activity")).history;
  const password = "isolated-matrix-password";
  const register = (user) =>
    registerAccount(user, {
      email: user + "@example.test",
      password,
      name: "Matrix participant",
      role: "student",
      preferredExam: "sat",
    });
  await register(owner);
  await call(admin, users, {
    email: owner + "@example.test",
    role: "instructor",
    reason: "Review workshop staffing",
  });
  const room = await call(
    owner,
    "/api/classrooms",
    { action: "create", name: "Permissions workshop" },
    201,
  );
  const managedId = centerFixtures.roomId;
  const classroom = "/api/center/classrooms/" + managedId;
  const browser =
    process.env.SAT_BROWSER_TESTS === "1"
      ? await (await import("playwright")).chromium.launch({ headless: true })
      : null;
  const done = new Set();
  try {
    for (const mode of availableWorkspaceModes.toReversed()) {
      const peer = "matrix-" + mode,
        second = peer + "-session",
        email = peer + "@example.test";
      const subject = (await register(peer)).user;
      const reason = "Assignment " + mode + " " + randomUUID().slice(0, 8);
      const modePath = (role) =>
        role === "student"
          ? "/api/account/workspace-experience"
          : "/api/account/role-experience?role=" + role;
      async function activate(user) {
        const before = await identity(user);
        const path = modePath(before.role);
        let saved = (await call(user, path)).workspaceExperience;
        for (const next of (dynamicWorkspaceEnabled ? [opposite(mode), mode] : [mode])) {
          if (saved === next) continue;
          const result = await call(
            user,
            path,
            { workspaceExperience: next, expectedWorkspaceExperience: saved },
            200,
            "PUT",
          );
          assert.equal(result.workspaceExperience, next);
          saved = next;
        }
        const after = await identity(user);
        assert.equal(after.role, before.role);
        assert.equal(
          after.role === "student"
            ? after.workspaceExperience
            : after.roleExperience,
          mode,
        );
        assert.equal((await call(user, path)).workspaceExperience, mode);
      }
      const start = async (id, ...accounts) => {
        console.log("Checking", mode, id);
        await Promise.all(accounts.map(activate));
        assert.ok(!done.has(mode + id));
      };
      const pass = (id) => {
        done.add(mode + id);
        console.log("PASS: Phase 1C integration", mode, id);
      };
      await start("AD17", admin);
      const combined = await call(admin, users, {
        email,
        name: "Coverage " + mode,
        role: "instructor",
        reason: reason + " approval",
      });
      assert.deepEqual(combined.audit[0].changedFields, ["name", "role"]);
      await call(admin, users, {
        email,
        name: "Delegate " + mode,
        reason: reason + " correction",
      });
      const records = (await history()).filter((e) =>
        e.reason.includes(reason),
      );
      assert.equal(records.length, 2);
      for (const r of records) {
        assert.equal(r.actor, ids.get(admin).slice(0, 12));
        assert.equal(r.record, "Account " + subject.id.slice(0, 12));
        assert.ok(r.at && r.id);
      }
      assert.ok(
        records.some(
          (r) =>
            r.action.includes("Display name") &&
            r.action.includes("student → instructor") &&
            r.outcome === "Approved" &&
            r.reason === reason + " approval",
        ),
      );
      assert.ok(
        records.some(
          (r) =>
            r.action === "Display name updated" &&
            r.outcome === "Modified" &&
            r.reason === reason + " correction",
        ),
      );
      await call(peer, "/api/admin/activity", undefined, 403);
      await call(peer, users, { email, role: "admin" }, 403);
      assert.ok(
        (await history()).some(
          (e) => e.outcome === "Denied" && e.actor === subject.id.slice(0, 12),
        ),
      );
      pass("AD17");
      await request("/api/auth/login", {
        user: second,
        method: "POST",
        body: { email, password },
        ip: "198.51.100.247",
      });
      assert.notEqual(cookieJars.get(peer), cookieJars.get(second));
      const panel = (user, input, status) =>
        call(user, teaching, input, status);
      const invite = async (dates = {}) => {
        const details = (await panel(owner)).rooms.find(
          (r) => r.id === room.id,
        );
        await panel(owner, {
          action: "invite",
          roomId: room.id,
          email,
          scopes: ["co-teacher", "attendance"],
          expectedRevision: details.revision,
          ...dates,
        });
        const grant = (await panel(peer)).incoming.find(
          (g) => g.roomId === room.id,
        );
        assert.ok(!grant.work);
        return { roomId: room.id, grantId: grant.id };
      };
      const assignment = async (scopes, dates = {}) => {
        const live = (await call(center, classroom)).classroom;
        return call(center, classroom, {
          action: "staff",
          staffId: subject.id,
          scopes,
          expectedRevision: live.revision,
          branchId: live.branch?.id ?? null,
          ...dates,
        });
      };
      const duties = (input, status) => call(peer, staff, input, status);
      const grant = async (scopes, dates = {}) => {
        const preview = await call(admin, coverage, {
          action: "preview",
          email,
          scopes,
          reason: "Duty cover " + mode,
          expiresAt: Date.now() + 30 * day,
          ...dates,
        });
        const pending = preview.grants.findLast((g) => g.previewUntil);
        assert.ok(pending);
        assert.ok(
          !(await call(peer, coverage)).grants.some((g) => g.id === pending.id),
        );
        return pending;
      };
      const confirm = async (g) =>
        (
          await call(admin, coverage, {
            action: "confirm",
            grantId: g.id,
            confirmed: true,
          })
        ).grants.find((v) => v.id === g.id);
      const adminReview = (g, decision, extra, status) =>
        call(admin, coverage, review(g, decision, extra), status);
      await start("I04", owner, peer);
      assert.equal((await identity(second)).roleExperience, mode);
      const changeMode = {
        expectedWorkspaceExperience: mode,
        workspaceExperience: opposite(mode),
      };
      if (!dynamicWorkspaceEnabled)
        await call(peer, modePath("instructor"), changeMode, 403, "PUT");
      await call(peer, modePath("parent"), changeMode, 409, "PUT");
      await call(student, modePath("instructor"), changeMode, 403, "PUT");
      await request(modePath("instructor"), {
        user: peer,
        expectedAccountId: ids.get(admin),
        method: "PUT",
        body: changeMode,
        status: 409,
      });
      assert.equal((await identity(peer)).roleExperience, mode);
      const bind = await invite();
      const entry = (await panel(peer, { action: "accept", ...bind }))
        .incoming[0];
      assert.ok(entry.work.posts && !entry.work.submissions);
      await panel(
        peer,
        { ...bind, action: "grade", expectedRevision: entry.work.revision },
        403,
      );
      const post = {
        action: "post",
        ...bind,
        title: "Session " + mode,
        body: "Prepare for the workshop",
        expectedRevision: entry.work.revision,
      };
      await panel(second, post);
      assert.ok(
        (await panel(peer)).incoming[0].work.posts.some(
          (p) => p.title === post.title,
        ),
      );
      await call(peer, "/api/classrooms/" + room.id, undefined, 403);
      await panel(peer, { ...bind, action: "decline" });
      await panel(second, post, 403);
      assert.ok(
        (await history()).some(
          (e) =>
            e.record.includes(bind.grantId.slice(0, 12)) &&
            e.outcome === "Withdrawn",
        ),
      );
      pass("I04");
      await start("C04", center, peer, student, parent);
      await call(center, "/api/consent-links", {
        kind: "center",
        action: "request",
        email,
      });
      await call(peer, "/api/consent-links", {
        kind: "center",
        action: "approve",
        requesterId: ids.get(center),
      });
      await assignment(["attendance"]);
      const pending = (await duties()).duties[0];
      assert.ok(!pending.classroom);
      const accept = {
        action: "accept-duty",
        roomId: managedId,
        grantId: pending.grantId,
      };
      const active = (await duties(accept)).duties[0];
      assert.ok(
        active.accepted &&
          active.classroom.members.length &&
          !active.classroom.events.length,
      );
      await duties(
        {
          ...accept,
          action: "event",
          eventAction: "create",
          expectedRevision: active.classroom.revision,
        },
        403,
      );
      await call(peer, "/api/account/report", {}, 403);
      await assignment([]);
      assert.deepEqual((await call(second, staff)).duties, []);
      pass("C04");
      await start("X03", admin);
      const doc = (await call(admin, "/api/admin/preview")).document;
      for (const title of [
        "Student",
        "Parent",
        "Instructor",
        "Learning center",
        "Administrator",
        "Case reports",
        "Case triage",
      ])
        assert.ok(doc.includes(title));
      assert.doesNotMatch(
        doc,
        /<form|<script|href=|src=|@example|Matrix participant/,
      );
      for (const u of [parent, student, peer, center])
        await call(u, "/api/admin/preview", undefined, 403);
      assert.equal((await identity(admin)).role, "admin");
      pass("X03");
      await start("X02", admin, peer);
      const caseId = randomUUID();
      await call(student, "/api/cases", {
        action: "open",
        id: caseId,
        kind: "support",
        summary: "Private support details " + mode,
      });
      const cover = (input, status) => call(second, coverage, input, status);
      const previewInput = {
        action: "preview",
        email,
        expiresAt: Date.now() + day,
        reason: "Weekend relief",
        scopes: ["triage"],
      };
      await cover(previewInput, 403);
      await call(parent, coverage, undefined, 403);
      await call(student, coverage, undefined, 403);
      await call(center, coverage, undefined, 403);
      await call(admin, coverage, { ...previewInput, scopes: ["admin"] }, 400);
      const cancelled = await grant(["reports"]);
      await call(admin, coverage, {
        action: "withdraw",
        grantId: cancelled.id,
      });
      await call(
        admin,
        coverage,
        { action: "confirm", grantId: cancelled.id, confirmed: true },
        403,
      );
      const startsAt = Date.now() + 8000;
      const pendingGrant = await grant(["triage"], { startsAt });
      await call(
        admin,
        coverage,
        {
          action: "confirm",
          grantId: pendingGrant.id,
          confirmed: true,
          scopes: ["reports"],
        },
        403,
      );
      const triage = await confirm(pendingGrant);
      assert.ok(!(await cover()).queue && Date.now() < startsAt);
      const change = {
        action: "prioritize",
        grantId: triage.id,
        id: caseId,
        version: "initial",
        priority: "High",
        reason: "Time-sensitive request",
      };
      await cover(change, 403);
      await waitUntil(startsAt);
      const queue = await cover();
      assert.ok(queue.queue.some((c) => c.id === caseId));
      assert.doesNotMatch(
        JSON.stringify(queue),
        /Private support details|@example|owner|response|summary/,
      );
      await cover({ action: "export", grantId: triage.id }, 403);
      await cover(change);
      const updated = (await call(peer, coverage)).queue.find(
        (c) => c.id === caseId,
      );
      assert.equal(updated.priority, "High");
      assert.equal(
        (await call(admin, "/api/cases")).cases.find((c) => c.id === caseId)
          .priority,
        "High",
      );
      await cover(change, 409);
      const reports = await confirm(await grant(["reports"]));
      const download = { action: "export", grantId: reports.id };
      const csv = (await cover(download)).csv;
      assert.match(csv, /support,open,\d+/);
      assert.doesNotMatch(csv, /Private|@|summary/);
      await cover({ ...change, grantId: reports.id }, 403);
      await cover(review(reports, "retain"), 403);
      const edit = { ...change, priority: "Normal", version: updated.version };
      async function queued(input, interrupt) {
        const hold = gate(null, null, "user:" + subject.id);
        const waiting = cover(input, 403);
        try {
          for (let n = 0; n < 300 && !hold.heldAt; n++) await delay(10);
          assert.ok(hold.heldAt, "Operation must already be in flight");
          await interrupt(hold.heldAt);
        } finally {
          hold.release();
        }
        const result = await waiting;
        assert.ok(!result.csv && !result.queue);
      }
      await queued(edit, () => adminReview(triage, "revoke"));
      assert.ok(!(await cover()).queue);
      assert.ok((await cover(download)).csv);
      await queued(download, () => adminReview(reports, "revoke"));
      await cover(download, 403);
      const expiresAt = Date.now() + 8000;
      const expiring = await confirm(
        await grant(["triage", "reports"], { expiresAt }),
      );
      const expire = async (at) => {
        assert.ok(at < expiresAt);
        await waitUntil(expiresAt);
      };
      await queued({ ...edit, grantId: expiring.id }, expire);
      await cover({ ...download, grantId: expiring.id }, 403);
      await adminReview(expiring, "retain", {}, 403);
      const exp = await confirm(
        await grant(["reports"], { expiresAt: Date.now() + 8000 }),
      );
      await queued({ ...download, grantId: exp.id }, async (at) => {
        assert.ok(at < exp.expiresAt);
        await waitUntil(exp.expiresAt);
      });
      const permanent = await call(admin, coverage);
      assert.equal(permanent.work.triage, "admin");
      assert.equal(
        permanent.queue.find((c) => c.id === caseId).priority,
        "High",
      );
      assert.equal((await identity(peer)).role, "instructor");
      for (const [g, result] of [
        [cancelled, "Withdrawn"],
        [triage, "Approved"],
        [reports, "Revoked"],
        [expiring, "Expired"],
        [exp, "Expired"],
        [exp, "Denied"],
      ]) {
        const event = (await history()).find(
          (e) => e.record.endsWith(g.id.slice(0, 12)) && e.outcome === result,
        );
        assert.ok(
          event?.actor && event.at && event.reason && event.action,
          result,
        );
      }
      pass("X02");
      await start("X04", owner, center, admin, peer);
      // Cross the reminder boundary with three simultaneous first readers.
      // Allow all three grant workflows to finish before the first read,
      // including on a busy browser worker. Exercise both sides of the same boundary.
      const reviewAt = Date.now() + 7 * day + 15000,
        dates = { reviewAt, expiresAt: Date.now() + 30 * day };
      const b = await invite(dates);
      await panel(peer, { action: "accept", ...b });
      await assignment(["attendance", "schedule"], dates);
      const d = (await duties()).duties[0];
      await duties({
        action: "accept-duty",
        roomId: managedId,
        grantId: d.grantId,
      });
      const a = await confirm(await grant(["triage", "reports"], dates));
      const entries = [
        [owner, b.grantId, room.id],
        [center, d.grantId, managedId],
        [admin, a.id],
      ];
      const fetchGrant = async (user, id) =>
        user === admin
          ? (await call(admin, coverage)).grants.find((g) => g.id === id)
          : (await panel(user)).issued.find((g) => g.id === id);
      for (const [user, id] of entries)
        assert.equal((await fetchGrant(user, id)).remindedAt, undefined);
      assert.ok(Date.now() < reviewAt - 7 * day);
      await waitUntil(reviewAt - 7 * day);
      for (const [user, id, roomId] of entries) {
        const results = await Promise.all(
          Array.from({ length: 3 }, () => fetchGrant(user, id)),
        );
        assert.ok(results.every((g) => g.remindedAt === reviewAt));
        const events = async () =>
          (await history()).filter((e) => e.record.endsWith(id.slice(0, 12)));
        const alerts = (await events()).filter((e) => e.outcome === "Due");
        assert.equal(alerts.length, 1);
        assert.ok(alerts[0].at < reviewAt);
        const path = user === admin ? coverage : teaching;
        const retain = review(results[0], "retain", {
          roomId,
          reviewAt: Date.now() + 14 * day,
        });
        await call(user, path, retain);
        await call(user, path, retain, 409);
        const retained = await fetchGrant(user, id);
        assert.equal(retained.reviewAt, retain.reviewAt);
        assert.equal(retained.remindedAt, undefined);
        await call(
          user,
          path,
          review(retained, "modify", {
            roomId,
            scopes: [retained.scopes[0]],
            reviewAt: Date.now() + day,
          }),
        );
        const reduced = await fetchGrant(user, id);
        assert.equal(reduced.scopes.length, 1);
        assert.equal(reduced.remindedAt, reduced.reviewAt);
        assert.equal(
          (await events()).filter((e) => e.outcome === "Due").length,
          2,
        );
        await call(user, path, review(reduced, "revoke", { roomId }));
        assert.ok(!(await fetchGrant(user, id)));
        for (const [result, note] of [
          ["Retained", "Responsibilities confirmed"],
          ["Modified", "Change in duties"],
          ["Revoked", "Assignment ended"],
        ])
          assert.ok(
            (await events()).some(
              (e) => e.outcome === result && e.reason === note,
            ),
          );
      }
      pass("X04");
      if (browser)
        await browserMatrix({
          browser,
          base,
          cookieJars,
          mode,
          peer,
          email,
          call,
          identity,
          reason,
          caseId,
          assignment,
          invite,
          room,
          grant,
          confirm,
          adminReview,
          history,
        });
      await call(peer, "/api/consent-links", {
        kind: "center",
        action: "revoke",
        requesterId: ids.get(center),
      });
    }
    assert.equal(done.size, 6 * availableWorkspaceModes.length);
  } finally {
    await browser?.close();
  }
}
async function browserMatrix({
  browser,
  base,
  cookieJars,
  mode,
  peer,
  email,
  call,
  identity,
  reason,
  caseId,
  assignment,
  invite,
  room,
  grant,
  confirm,
  adminReview,
  history,
}) {
  const errors = [],
    contexts = [],
    done = new Set();
  const button = (node, name) =>
    node.getByRole("button", { name, exact: true });
  const bindUser = async (context, user) => {
    const cookie = cookieJars.get(user);
    await context.addCookies([
      {
        name: "sat_session_next",
        value: cookie.slice(cookie.indexOf("=") + 1),
        url: base,
      },
    ]);
  };
  const viewport = (width) => ({ width, height: 840 });
  const inspect = async (page, role, expected) => {
    const layout = page.locator(
      ".role-layout.role-" +
        role +
        '[data-workspace-variant="' +
        expected +
        '"]',
    );
    await layout.waitFor();
    if (!dynamicWorkspaceEnabled)
      assert.equal(await layout.locator("#role-mode-choice, #workspace-experience-switch").count(), 0);
    const nav = layout.locator("#workspace-navigation");
    if (expected === "dynamic") {
      await layout.locator(".dynamic-topbar").waitFor();
      assert.equal(
        await nav.getByRole("tab", { includeHidden: true }).count(),
        4,
      );
    } else {
      await layout.locator(".dynamic-topbar").waitFor({ state: "detached" });
      assert.ok((await nav.locator(".nav-group").count()) > 0);
    }
    const data = await page.evaluate(async () => ({
      user: (await (await fetch("/api/auth/me", { cache: "no-store" })).json())
        .user,
      lang: document.documentElement.lang,
    }));
    assert.equal(data.lang, "en");
    assert.equal(data.user.role, role);
    assert.equal(
      role === "student"
        ? data.user.workspaceExperience
        : data.user.roleExperience,
      expected,
    );
  };
  const open = async (id, user, view) => {
    console.log("Chromium", mode, id, user);
    const role = (await identity(user)).role;
    const context = await browser.newContext({
      baseURL: base,
      viewport: viewport(1320),
      locale: "ar-EG",
      timezoneId: "UTC",
    });
    contexts.push(context);
    await bindUser(context, user);
    const page = await context.newPage();
    page.setDefaultTimeout(14000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (d) => d.accept());
    await page.goto("/?view=" + view);
    const root = page.locator(".role-layout.role-" + role);
    await root.waitFor();
    for (const next of (dynamicWorkspaceEnabled ? [opposite(mode), mode] : [mode])) {
      if ((await root.getAttribute("data-workspace-variant")) !== next) {
        if (role === "student") await switchStudentWorkspace(page, next);
        else
          await page
            .getByRole("combobox", { name: "Workspace layout", exact: true })
            .selectOption(next);
      }
      await inspect(page, role, next);
    }
    await page.reload();
    await inspect(page, role, mode);
    assert.equal(await root.getAttribute("data-page"), view);
    return page;
  };
  const check = async (page) => {
    for (const width of [1320, 360]) {
      await page.setViewportSize(viewport(width));
      for (const theme of ["light", "dark"]) {
        const layout = page.locator(".role-layout");
        if ((await layout.getAttribute("data-workspace-theme")) !== theme)
          await button(page, "Switch to " + theme + " mode").click();
        await page
          .locator('.role-layout[data-workspace-theme="' + theme + '"]')
          .waitFor();
        await page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve()),
              ),
            ),
        );
        const facts = await page.evaluate(() => ({
          width: document.documentElement.scrollWidth,
          lang: document.documentElement.lang,
          text: document.querySelector("main")?.innerText ?? "",
        }));
        assert.ok(
          facts.width <= width + 2,
          JSON.stringify([mode, page.url(), width, facts.width]),
        );
        assert.equal(facts.lang, "en");
        assert.doesNotMatch(facts.text, /[\u0600-\u06ff]/);
      }
    }
  };
  const pass = (id) => {
    assert.deepEqual(errors, []);
    done.add(id);
    console.log("PASS: Phase 1C Chromium", mode, id);
  };
  const region = (page, name) =>
    page.getByRole("region", { name, exact: true });
  const panel = (page) => region(page, "Classroom permissions");
  const duty = (page) => region(page, "Administrative coverage");
  const post = async (page, url, action) => {
    const response = page.waitForResponse(
      (r) => r.url() === base + url && r.request().method() === "POST",
    );
    await action();
    const r = await response;
    assert.equal(r.status(), 200, await r.text());
    return r.json();
  };
  try {
    const audit = await open("AD17", admin, "admin-activity");
    const list = audit
      .locator("section")
      .filter({
        has: audit.getByRole("heading", { name: "Security and audit history" }),
      })
      .last();
    await list.getByLabel("Reason", { exact: true }).fill(reason);
    await list.getByText("2 matching events", { exact: true }).waitFor();
    assert.equal(await list.locator("article").count(), 2);
    const text = await list.innerText();
    assert.ok(
      text.includes(reason + " approval") &&
        text.includes(reason + " correction") &&
        text.includes("student → instructor"),
    );
    await list.getByLabel("Result").selectOption("Approved");
    await list.getByText("1 matching events", { exact: true }).waitFor();
    await check(audit);
    await audit.close();
    pass("AD17");
    const learner = await open("I04", student, "classrooms");
    await check(learner);
    const guardian = await open("I04", parent, "parent-children");
    await check(guardian);
    // A real account change in the existing browsing context must discard privileged state.
    const teacher = await open("I04", owner, "instructor-centers");
    await check(teacher);
    const helper = await open("I04", peer, "instructor-centers");
    const binding = await invite();
    await button(helper, "Reload permissions").click();
    const teachingPanel = panel(helper);
    await teachingPanel
      .locator("summary")
      .filter({ hasText: "co-teacher" })
      .click();
    await post(helper, teaching, () =>
      button(teachingPanel, "Accept teaching duties").click(),
    );
    await teachingPanel
      .getByLabel("Announcement title")
      .fill("Browser " + mode);
    await teachingPanel
      .getByLabel("Message to the class")
      .fill("Welcome to the workshop");
    await post(helper, teaching, () =>
      button(teachingPanel, "Publish announcement").click(),
    );
    await teachingPanel.getByText("Browser " + mode, { exact: true }).waitFor();
    assert.ok(
      (await call(owner, "/api/classrooms/" + room.id)).room.announcements.some(
        (a) => a.title === "Browser " + mode,
      ),
    );
    await check(helper);
    await call(
      owner,
      teaching,
      review(
        (await call(owner, teaching)).issued.find(
          (g) => g.id === binding.grantId,
        ),
        "revoke",
        { roomId: room.id },
      ),
    );
    await teachingPanel
      .getByLabel("Announcement title")
      .waitFor({ state: "detached" });
    await bindUser(teacher.context(), parent);
    await teacher.reload();
    await inspect(teacher, "parent", mode);
    assert.equal(await panel(teacher).count(), 0);
    await Promise.all(
      [helper, teacher, learner, guardian].map((p) => p.close()),
    );
    pass("I04");
    const campus = await open("C04", center, "center-classrooms");
    const instructor = await open("C04", peer, "instructor-centers");
    await assignment(["attendance"], { expiresAt: Date.now() + day });
    await button(instructor, "Reload duties").click();
    const assigned = instructor
      .locator("section")
      .filter({
        has: instructor.getByRole("heading", {
          name: "Assigned center duties",
        }),
      })
      .last();
    await assigned.locator("summary").filter({ hasText: "Attendance" }).click();
    await post(instructor, staff, () =>
      button(assigned, "Accept duties").click(),
    );
    await button(assigned, "Attendance").waitFor();
    assert.equal(await button(assigned, "Schedule").count(), 0);
    await check(campus);
    await check(instructor);
    await assignment([]);
    await assigned.getByText("No duties assigned.").waitFor();
    await campus.close();
    await instructor.close();
    pass("C04");
    const preview = await open("X03", admin, "admin-roles");
    await check(preview);
    await button(preview, "Preview roles").click();
    const frame = preview.frameLocator('iframe[title="Fictional workspaces"]');
    assert.equal(
      await preview
        .locator('iframe[title="Fictional workspaces"]')
        .getAttribute("sandbox"),
      "",
    );
    for (const role of [
      "Student",
      "Parent",
      "Learning center",
      "Administrator",
      "Instructor",
      "Temporary · Case triage",
      "Temporary · Case reports",
    ]) {
      await selectPreviewRole(frame, role);
    }
    assert.equal(await frame.locator("form,script,button,a").count(), 0);
    await frame
      .locator("section:visible")
      .getByText("Expired or revoked")
      .click();
    await frame
      .locator("section:visible")
      .getByText("Records hidden. Pending actions blocked.")
      .waitFor();
    await button(preview, "Exit preview").click();
    await inspect(preview, "admin", mode);
    await preview.close();
    pass("X03");
    const issuer = await open("X02", admin, "admin-roles");
    const worker = await open("X02", peer, "instructor-centers");
    const form = duty(issuer);
    await form
      .getByText("Delegate administrative duties", { exact: true })
      .click();
    await form.getByLabel("Instructor email for coverage").fill(email);
    await form.getByRole("checkbox", { name: /Prioritize open/ }).check();
    await form.getByRole("checkbox", { name: /Download aggregate/ }).check();
    await form
      .getByPlaceholder("Required", { exact: true })
      .fill(new Date(Date.now() + day).toISOString().slice(0, 16));
    await form.getByLabel("Coverage reason").fill("Browser coverage " + mode);
    await post(issuer, coverage, () =>
      button(form, "Preview coverage").click(),
    );
    await form.getByText(/Unconfirmed ·/).waitFor();
    assert.ok(!(await call(peer, coverage)).queue);
    await post(issuer, coverage, () =>
      button(form, "Confirm coverage").click(),
    );
    await worker.reload();
    await inspect(worker, "instructor", mode);
    await duty(worker)
      .getByText(/Open case priorities/)
      .click();
    const item = duty(worker)
      .locator("form")
      .filter({ hasText: caseId.slice(0, 8) });
    await item
      .getByRole("combobox", { name: "Priority", exact: true })
      .selectOption("Normal");
    await item.getByLabel("Priority reason").fill("Reviewed from the browser");
    await post(worker, coverage, () => button(item, "Save priority").click());
    assert.equal(
      (await call(admin, "/api/cases")).cases.find((c) => c.id === caseId)
        .priority,
      "Normal",
    );
    const [file] = await Promise.all([
      worker.waitForEvent("download"),
      button(duty(worker), "Download case counts").click(),
    ]);
    assert.equal(file.suggestedFilename(), "case-counts.csv");
    assert.equal(await file.failure(), null);
    await check(issuer);
    await check(worker);
    await form
      .locator("summary")
      .filter({ hasText: "Administration · Active" })
      .click();
    await form
      .getByRole("combobox", { name: "Review reason" })
      .selectOption("Assignment ended");
    await post(issuer, coverage, () => button(form, "Record decision").click());
    await duty(worker).waitFor({ state: "detached" });
    await worker.close();
    await issuer.close();
    pass("X02");
    const reviewer = await open("X04", admin, "admin-roles");
    const g = await confirm(
      await grant(["triage", "reports"], { reviewAt: Date.now() + day }),
    );
    await button(reviewer, "Refresh coverage").click();
    const reviewRow = duty(reviewer)
      .locator("summary")
      .filter({ hasText: "Upcoming review" });
    await reviewRow.click();
    await check(reviewer);
    await duty(reviewer)
      .getByRole("combobox", { name: "Decision", exact: true })
      .selectOption("modify");
    await duty(reviewer).getByLabel("reports", { exact: true }).uncheck();
    await duty(reviewer)
      .getByRole("combobox", { name: "Review reason" })
      .selectOption("Change in duties");
    const next = Date.now() + 14 * day;
    await duty(reviewer)
      .getByPlaceholder("90 days if still active")
      .last()
      .fill(new Date(next).toISOString().slice(0, 16));
    await post(reviewer, coverage, () =>
      button(duty(reviewer), "Record decision").click(),
    );
    await reviewer.reload();
    await inspect(reviewer, "admin", mode);
    await duty(reviewer)
      .locator("summary")
      .filter({ hasText: "Administration · Active" })
      .waitFor();
    assert.equal(await reviewRow.count(), 0);
    const renewed = (await call(admin, coverage)).grants.find(
      (item) => item.id === g.id,
    );
    assert.deepEqual(renewed.scopes, ["triage"]);
    assert.equal(renewed.reviewAt, Math.floor(next / 60000) * 60000);
    assert.equal(
      (await history()).filter(
        (e) => e.record.endsWith(g.id.slice(0, 12)) && e.outcome === "Due",
      ).length,
      1,
    );
    await adminReview(renewed, "revoke");
    await reviewer.close();
    // Classroom owners and center managers must receive the same in-app
    // advance notice, including on a second load of an already marked cycle.
    for (const [user, view] of [
      [owner, "instructor-centers"],
      [center, "center-classrooms"],
    ]) {
      const page = await open("X04", user, view);
      const dates = {
        reviewAt: Date.now() + day,
        expiresAt: Date.now() + 5 * day,
      };
      let grantId;
      if (user === owner) {
        const binding = await invite(dates);
        grantId = binding.grantId;
        await call(peer, teaching, { action: "accept", ...binding });
      } else {
        await assignment(["attendance"], dates);
        const d = (await call(peer, staff)).duties[0];
        grantId = d.grantId;
        await call(peer, staff, {
          action: "accept-duty",
          grantId,
          roomId: d.id,
        });
      }
      await button(panel(page), "Reload permissions").click();
      const row = panel(page)
        .locator("details")
        .filter({
          has: page.locator("summary").filter({ hasText: "Upcoming review" }),
        });
      await row.waitFor();
      await page.reload();
      await inspect(page, user === owner ? "instructor" : "center", mode);
      await row.locator("summary").click();
      await row
        .getByRole("combobox", { name: "Review reason" })
        .selectOption("Assignment ended");
      await check(page);
      await post(page, teaching, () => button(row, "Record decision").click());
      await row.waitFor({ state: "detached" });
      const records = (await history()).filter((e) =>
        e.record.endsWith(grantId.slice(0, 12)),
      );
      assert.equal(
        records.filter((e) => e.outcome === "Due" && e.at < dates.reviewAt)
          .length,
        1,
      );
      assert.ok(
        records.some(
          (e) => e.outcome === "Revoked" && e.reason === "Assignment ended",
        ),
      );
      await page.close();
    }
    pass("X04");
    assert.equal(done.size, 6);
  } finally {
    await Promise.all(contexts.map((c) => c.close()));
  }
}
