import { dynamicWorkspaceEnabled } from "../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";

export async function testCommercialIntegration({
  request,
  registerAccount,
  adminId,
  parent,
  center,
  base,
  cookieFor,
  modelRequestCount,
}) {
  const catalog = "/api/admin/commercial";
  const accountEndpoint = catalog + "/account";
  const snapshot = "/api/account/entitlements";
  const plan = "/api/account/plan";
  const learner = await registerAccount("commercial-learner", {
    name: "Commercial Test Learner",
    email: "commercial-learner@example.test",
    password: "commercial-fixture-password",
    role: "student",
  });
  const learnerId = learner.user.id;
  const authenticated = {
    user: "commercial-learner",
    expectedAccountId: learnerId,
  };
  const authorizedAdmin = { user: "admin", expectedAccountId: adminId };

  assert.equal(
    (await request(snapshot, { status: 401 })).code,
    "unauthenticated",
  );
  await request(snapshot, {
    ...authenticated,
    expectedAccountId: parent.user.id,
    status: 409,
  });
  await request(snapshot, { user: authenticated.user, status: 400 });
  for (const endpoint of ["/api/agent/lesson", "/api/agent", "/api/tutor"]) {
    await request(endpoint, {
      ...authenticated,
      expectedAccountId: parent.user.id,
      method: "POST",
      body: { action: "start", message: "Explain linear equations." },
      status: 409,
    });
  }
  await request(catalog, { ...authenticated, status: 403 });
  await request(accountEndpoint + "?id=" + learnerId, {
    user: "parent",
    expectedAccountId: parent.user.id,
    status: 403,
  });
  for (const [user, account] of [
    ["parent", parent],
    ["center", center],
  ]) {
    const view = await request(plan, {
      user,
      expectedAccountId: account.user.id,
    });
    assert.equal(view.access.role, user);
    assert.equal(view.checkoutAvailable, false);
    assert.equal(view.access.workspaces.dynamic, false);
  }
  assert.deepEqual((await request(snapshot, authenticated)).workspaces, {
    ai: true,
    dynamic: true,
  });

  const standard = await request(catalog, authorizedAdmin);
  assert.equal(standard.revision, 0);
  const config = {
    action: "publish-plan",
    expectedRevision: standard.revision,
    planId: "isolated-student-plan",
    name: "Isolated Student Plan",
    description: "Commercial integration fixture",
    roles: ["student"],
    active: true,
    durationDays: 2,
    reason: "Isolated API test",
    benefits: {
      "workspace.dynamic": { enabled: false },
      "questions.bank": { enabled: false },
      "study.vocabulary": { enabled: false },
      "study.adaptive": { enabled: true, limit: { count: 2, window: "day" } },
      "exams.full": { enabled: false },
      "ai.tutoring": {
        enabled: true,
        limit: { count: 2, window: "assignment" },
      },
      "personalization.colors": { enabled: true },
      "personalization.shapes": { enabled: false },
      "personalization.dashboard": { enabled: false },
    },
  };
  await request(catalog, {
    ...authorizedAdmin,
    requestOrigin: "https://foreign.example.test",
    method: "PUT",
    status: 403,
    body: config,
  });
  await request(catalog, { ...authorizedAdmin, method: "PUT", body: config });
  await request(catalog, {
    ...authorizedAdmin,
    method: "PUT",
    body: config,
    status: 409,
  });
  const assign = {
    action: "assign-plan",
    accountId: learnerId,
    planId: config.planId,
    planVersion: 1,
    expectedRevision: 0,
    source: "manual",
    reason: "Isolation and expiry test",
  };
  await request(accountEndpoint, {
    ...authorizedAdmin,
    method: "PUT",
    status: 400,
    body: { ...assign, accountId: parent.user.id },
  });
  await request(accountEndpoint, {
    ...authorizedAdmin,
    method: "PUT",
    body: assign,
  });
  await request(accountEndpoint, {
    ...authorizedAdmin,
    method: "PUT",
    body: assign,
    status: 409,
  });
  assert.equal(
    (await request(plan, authenticated)).history[0].status,
    "active",
  );
  assert.equal(
    (await request(snapshot, authenticated)).workspaces.dynamic,
    false,
  );

  const experienceError = await request("/api/account/workspace-experience", {
    ...authenticated,
    method: "PUT",
    status: 403,
    body: { workspaceExperience: "dynamic", expectedWorkspaceExperience: "ai" },
  });
  assert.equal(experienceError.feature, "workspace.dynamic");
  await request("/api/questions?view=bank", { ...authenticated, status: 403 });
  await request("/api/questions?view=bank", { status: 401 });
  await request("/api/account/learning-feature?feature=study.vocabulary", {
    ...authenticated,
    status: 403,
  });
  await request(
    "/api/account/learning-feature?feature=mastery.recovery",
    authenticated,
  );
  await request(
    "/api/account/learning-feature?feature=analytics.advanced",
    authenticated,
  );
  await request("/api/exams", {
    ...authenticated,
    method: "POST",
    status: 403,
    body: { action: "start", format: "sat-adaptive" },
  });

  const externalRead = await request("/api/agent/path", {
    ...authenticated,
    fetchSite: "cross-site",
    status: 403,
  });
  assert.equal(externalRead.code, "scope_forbidden");
  assert.equal(
    (await request(snapshot, authenticated)).features["study.adaptive"].usage
      .remaining,
    2,
  );
  await request("/api/agent/path", {
    ...authenticated,
    fetchSite: "same-origin",
  });
  assert.equal(
    (await request(snapshot, authenticated)).features["study.adaptive"].usage
      .remaining,
    1,
  );

  const preferences = snapshot + "/preferences";
  assert.equal(
    (
      await request(preferences, {
        ...authenticated,
        method: "PUT",
        body: {
          expectedRevision: 0,
          preferences: {
            accent: "custom",
            accentColor: "#ABCDEF",
            chartPalette: "monochrome",
          },
        },
      })
    ).values.accentColor,
    "#abcdef",
  );
  assert.deepEqual((await request(snapshot, authenticated)).preferences, {
    revision: 1,
    values: {
      accent: "custom",
      accentColor: "#abcdef",
      chartPalette: "monochrome",
    },
  });
  await request(preferences, {
    ...authenticated,
    method: "PUT",
    status: 403,
    body: {
      expectedRevision: 1,
      preferences: { accent: "forest", sidebar: "compact" },
    },
  });
  assert.equal(
    (await request(snapshot, authenticated)).preferences.values.accent,
    "custom",
  );
  await request(preferences, {
    ...authenticated,
    method: "PUT",
    status: 403,
    body: { expectedRevision: 1, preferences: { componentShape: "soft" } },
  });
  await request(preferences, {
    ...authenticated,
    method: "PUT",
    status: 409,
    body: { expectedRevision: 0, preferences: { accentColor: null } },
  });

  const legacyAppearance = "/api/account/workspace-appearance";
  const previousAppearance = await request(legacyAppearance, authenticated);
  assert.equal(previousAppearance.revision, 1);
  assert.equal(previousAppearance.appearance.customColor, "#abcdef");
  assert.equal(previousAppearance.appearance.chartPalette, "monochrome");
  const shapeDenied = await request(legacyAppearance, {
    ...authenticated,
    method: "PUT",
    status: 403,
    body: {
      expectedRevision: 1,
      appearance: { ...previousAppearance.appearance, radius: 12 },
    },
  });
  assert.equal(shapeDenied.feature, "personalization.shapes");
  const changedAppearance = await request(legacyAppearance, {
    ...authenticated,
    method: "PUT",
    body: {
      expectedRevision: 1,
      appearance: { ...previousAppearance.appearance, accent: "forest" },
    },
  });
  const synced = (await request(snapshot, authenticated)).preferences;
  assert.equal(synced.revision, changedAppearance.revision);
  assert.equal(synced.values.accent, "forest");
  await request(preferences, {
    ...authenticated,
    method: "PUT",
    status: 409,
    body: { expectedRevision: 1, preferences: { accent: "rose" } },
  });

  const usageLeft = async ()=>(await request(snapshot,authenticated)).features["ai.tutoring"].usage.remaining;
  assert.equal(await usageLeft(),2);
  const failed={...authenticated,method:"POST",body:{requestId:crypto.randomUUID(),message:"Model outage test"}};
  const guided=await request("/api/tutor",failed);
  assert.equal(guided.reason,"provider-unavailable");
  assert.equal(guided.mode,"guided");
  await request("/api/tutor",{...failed,status:409});
  const rejected = await request("/api/tutor", {
    ...authenticated, method: "POST", body: { requestId: crypto.randomUUID(), message: "Reply in Arabic" },
  });
  assert.equal(rejected.mode, "guided");
  assert.equal(rejected.reason, "provider-unavailable");
  assert.doesNotMatch(rejected.message, /\p{Script=Arabic}/u);
  assert.equal(await usageLeft(),2);
  const tutors = await Promise.all(
    Array.from({ length: 6 }, () =>
      request("/api/tutor", {
        ...authenticated,
        method: "POST",
        status: [200, 429],
        body: { message: "What does the distributive property do?" },
      }),
    ),
  );
  assert.equal(
    tutors.filter((reply) => reply.code !== "usage_limit").length,
    2,
  );
  assert.equal(tutors.filter(reply=>reply.mode==="ai").length,2);
  const afterUse = await request(snapshot, authenticated);
  assert.equal(afterUse.features["ai.tutoring"].usage.remaining, 0);
  const exhaustedStudy = await request(
    "/api/account/study-access",
    authenticated,
  );
  assert.equal(exhaustedStudy.usage.agent.remaining, 0);
  assert.deepEqual(exhaustedStudy.features, { tutor: 0, agent: 0, coach: 0 });
  const lessonStart = {
    ...authenticated,
    method: "POST",
    body: { action: "start", category: "Algebra" },
  };
  const callsBeforeDenial = modelRequestCount();
  const exhausted = await request("/api/agent/lesson", {
    ...lessonStart,
    status: 429,
  });
  assert.equal(exhausted.code, "usage_limit");
  assert.equal(exhausted.feature, "ai.tutoring");
  assert.equal(modelRequestCount(), callsBeforeDenial);

  const report = await request("/api/account/report", {
    user: "parent",
    expectedAccountId: parent.user.id,
    method: "POST",
    status: 403,
    body: { studentId: learnerId },
  });
  assert.equal(report.code, "scope_forbidden");
  // One approved schedule uses the remaining allowance. A retry with the
  // same revision and payload must not create or charge for a second plan.
  const workspace = "/api/workspace";
  const initial = await request(workspace, authenticated);
  const generated = {
    id: "commercial-planner-test", title: "Practice Algebra", category: "Algebra",
    scheduledFor: "2026-12-07", createdAt: "2026-12-01T00:00:00.000Z",
    generatedPlan: { key: "practice:2026-12-07:0", kind: "practice", sourceRevision: "plan-v1-1234567890abcdef" },
  };
  const writeTasks = (current, tasks, status = 200) => request(workspace, {
    ...authenticated, method: "PUT", status,
    body: { expectedRevision: current.revision, data: { ...current.data, tasks } },
  });
  const approved = await writeTasks(initial, [generated]);
  assert.equal((await writeTasks(initial, [generated])).revision, approved.revision);
  assert.equal((await request(snapshot, authenticated)).features["study.adaptive"].usage.remaining, 0);
  const applied = await request(workspace, authenticated);
  assert.equal(applied.data.tasks.length, 1);
  const replacement = [{ ...generated, id: "other-generated" }];
  assert.equal((await writeTasks(applied, replacement, 429)).feature, "study.adaptive");
  await writeTasks(applied, [{ ...generated, done: true }]);
  if (process.env.SAT_BROWSER_TESTS === "1" || process.env.SAT_PHASE4_BROWSER === "1") {
    const { verifyExhaustedPlanner } = await import("./test-commercial-browser.mjs");
    await verifyExhaustedPlanner(base, cookieFor("commercial-learner"));
  }
  const before = await request(workspace, authenticated);
  assert.equal(before.data.tasks.find(task => task.id === generated.id)?.done, true);
  const deniedWrite = await request("/api/workspace", {
    ...authenticated,
    method: "PUT",
    status: 403,
    body: {
      expectedRevision: before.revision,
      data: {
        ...before.data,
        vocabulary: [
          {
            id: "guard-test",
            term: "test",
            definition: "a check",
            example: "",
            source: "custom",
            createdAt: "2026-01-01",
            dueOn: "2026-01-01",
            level: 0,
            reviews: 0,
            successfulReviews: 0,
          },
        ],
      },
    },
  });
  assert.equal(deniedWrite.feature, "study.vocabulary");
  const lookup = await request(
    accountEndpoint + "?id=" + learnerId,
    authorizedAdmin,
  );
  assert.equal(Object.hasOwn(lookup.access, "preferences"), false);
  assert.ok(
    lookup.record.audit.some((entry) => entry.action === "assignment.created"),
  );

  await request(catalog, {
    ...authorizedAdmin,
    method: "PUT",
    body: {
      ...config,
      expectedRevision: 1,
      benefits: {
        "ai.explanations": { enabled: false },
        "workspace.ai": { enabled: false },
        "study.adaptive": { enabled: false },
        "personalization.colors": { enabled: false },
        "study.vocabulary": { enabled: false },
      },
    },
  });
  await request(accountEndpoint, {
    ...authorizedAdmin,
    method: "PUT",
    body: {
      ...assign,
      expectedRevision: 1,
      planVersion: 2,
      source: "promotion",
    },
  });
  const changed = await request(plan, authenticated);
  assert.deepEqual(
    changed.history.map((item) => item.status),
    ["active", "ended"],
  );
  assert.deepEqual(changed.access.workspaces, { ai: false, dynamic: true });
  assert.equal(changed.access.preferences.values.accent, undefined);
  assert.equal(changed.access.features["ai.tutoring"].allowed, true);
  assert.equal(changed.access.features["ai.explanations"].allowed, false);
  assert.equal((await writeTasks(before, replacement, 403)).feature, "study.adaptive");
  const restricted = await request("/api/agent/lesson", {
    ...lessonStart,
    status: 403,
  });
  assert.equal(restricted.code, "feature_unavailable");
  assert.equal(restricted.feature, "ai.explanations");
  assert.equal(modelRequestCount(), callsBeforeDenial);
  assert.deepEqual(
    (await request("/api/workspace", authenticated)).data,
    before.data,
  );
  if (
    process.env.SAT_BROWSER_TESTS === "1" ||
    process.env.SAT_PHASE4_BROWSER === "1"
  ) {
    const { verifyCommercialBrowser } =
      await import("./test-commercial-browser.mjs");
    if (!dynamicWorkspaceEnabled) {
      // Explicit denial of workspace.ai cannot become an implicit grant.
      const { chromium } = await import("playwright");
      const browser = await chromium.launch();
      try {
        const page = await browser.newPage({ baseURL: base });
        const [name, value] = cookieFor("commercial-learner").split("=");
        await page.context().addCookies([{ name, value, url: base, httpOnly: true }]);
        await page.goto("/?view=settings&workspaceExperience=dynamic");
        await page.getByRole("heading", { name: "Workspace access" }).waitFor();
        assert.equal(await page.locator("[data-workspace-variant]").count(), 0);
        assert.ok(await page.getByRole("button", { name: "Refresh access" }).isEnabled());
      } finally {
        await browser.close();
      }
      // Explicitly authorize just the layout for the remaining restricted UI checks.
      await request(accountEndpoint, {
        ...authorizedAdmin, method: "PUT",
        body: {
          action: "grant-feature", accountId: learnerId, expectedRevision: 2,
          feature: "workspace.ai", durationDays: 2, reason: "Isolated UI verification",
        },
      });
    }
    await verifyCommercialBrowser({
      base,
      adminCookie: cookieFor("admin"),
      learnerCookie: cookieFor("commercial-learner"),
      learnerEmail: learner.user.email,
    });
  }
  console.log(
    "PASS: versioned plan assignment, isolation, concurrent usage, preference authorization and academic data preservation.",
  );
}
