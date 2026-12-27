import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { hashToken } from "../lib/server/auth/credentials.ts";
const quality = "/api/admin/quality",
  cases = "/api/cases",
  chat = "/api/student-chat";
const reusable = "Please use the manual study tools while AI is unavailable.";
const prompt = "Review the explanation about the slope.";
export async function api({ call, ids, values, storagePrefix }) {
  const get = () => call("admin", quality);
  const templateId = randomUUID(),
    id = randomUUID();
  const unsafe = "Alex Taylor, email learner@example.test. Case " + id + ". ";
  const propose = {
    action: "propose",
    text: unsafe + reusable,
    id: templateId,
    revision: 0,
  };
  const result = await Promise.all(
    [1, 2].map(() => call("admin", quality, propose, [200, 409])),
  );
  assert.equal(result.filter((r) => r.revision === 1).length, 1);
  const saved = (await get()).templates[0];
  assert.equal(saved.text, reusable);
  assert.ok(!JSON.stringify(saved).includes(id));
  const approve = {
    action: "approve",
    revision: 1,
    id: templateId,
    reviewed: true,
  };
  await call("admin", quality, approve, 403);
  await call("reviewer", quality, { ...approve, reviewed: false }, 400);
  const issue = {
    action: "open",
    id,
    summary: unsafe + prompt,
    kind: "support",
  };
  await call("student", cases, { ...issue, file: "private.jpg" }, 400);
  await call("student", cases, issue);
  assert.equal((await call("student", cases)).report, undefined);
  const claim = {
    action: "claim",
    id,
    revision: 1,
    reason: "Review explanation",
  };
  await call("student", cases, claim, 403);
  const { report } = await call("admin", cases, claim);
  assert.match(report, /support · assigned/);
  assert.doesNotMatch(report, /Taylor|learner|@|slope/);
  const respond = {
    action: "respond",
    id,
    revision: 2,
    templateId,
    response: reusable,
    reviewed: true,
  };
  await call("admin", cases, respond, 403);
  await call("reviewer", quality, approve);
  await call("admin", cases, { ...respond, reviewed: false }, 403);
  const flag = {
    action: "flag",
    id,
    revision: 2,
    reason: "Incorrect explanation",
  };
  await call("reviewer", cases, flag, 403);
  await call("admin", cases, flag);
  await call("admin", cases, { ...respond, revision: 3 });
  assert.equal((await get()).flags[0].status, "review");
  assert.equal((await call("student", cases)).cases[0].response, undefined);
  const decision = {
    id,
    action: "approve",
    reason: "Verified explanation",
    revision: 4,
  };
  await call("admin", cases, decision, 403);
  await call("reviewer", cases, decision);
  assert.equal((await call("student", cases)).cases[0].response, reusable);
  await call("student", cases, {
    ...issue,
    id: randomUUID(),
    summary: "Check the saved status of my lesson.",
  });
  const compare = {
    action: "compare",
    id: randomUUID(),
    revision: 2,
    topic: "Algebra",
    englishReviewed: true,
    left: {
      version: "test-v1",
      cost: 0.0003,
      text: "Find the rate of change.",
      correctness: "Correct",
      safe: "Safe",
    },
    right: { version: "test-v2", cost: 30, failure: "Provider outage" },
  };
  await call(
    "admin",
    quality,
    { ...compare, left: { ...compare.left, text: "شرح الرياضيات" } },
    400,
  );
  await call("admin", quality, compare);
  assert.equal((await get()).comparisons[0].right.cost, 0);
  const message = { requestId: randomUUID(), message: "Model outage test" };
  const usage = async () =>
    (await call("admin", "/api/admin/analytics")).providerUsage.services.tutor;
  const before = await usage();
  const allowances = () => call("student", "/api/account/study-access");
  const baseline = await allowances();
  assert.equal(
    (await call("student", "/api/tutor", message)).reason,
    "provider-unavailable",
  );
  await call("student", "/api/tutor", message, 409);
  assert.deepEqual(await usage(), before);
  assert.deepEqual(await allowances(), baseline);
  const retry = {
    requestId: randomUUID(),
    message: "Explain the distributive property.",
  };
  const replies = await Promise.all(
    [1, 2].map(() => call("student", "/api/tutor", retry, [200, 409])),
  );
  assert.equal(replies.filter((r) => r.mode === "ai").length, 1);
  assert.equal((await usage()).responses, (before?.responses ?? 0) + 1);
  const throttle =
    storagePrefix + "throttle:live-tutor:" + hashToken(ids.student);
  values.set(throttle, String(baseline.features.tutor));
  const capped = await call("student", "/api/tutor", {
    ...retry,
    requestId: randomUUID(),
  });
  assert.equal(capped.reason, "plan-limit");
  assert.deepEqual((await get()).outcomes.tutor, {
    delivered: 1,
    duplicate: 2,
    unavailable: 1,
    quota: 1,
  });
  const postId = randomUUID(),
    at = new Date().toISOString();
  values.set(
    storagePrefix + "student-chat:v1",
    JSON.stringify({
      paused: true,
      blocks: [],
      suspended: [],
      posts: [
        {
          id: postId,
          author: ids.student,
          status: "reported",
          at,
          text: "Review this message.",
          reports: [{ by: randomUUID(), at, reason: "spam" }],
        },
      ],
    }),
  );
  const peers = "/api/student/peers";
  const join = { kind: "partner", action: "join" };
  const { matchId } = await call("student", peers, join);
  assert.equal((await call("peer", peers, join)).matchId, matchId);
  const reportPeer = {
    ...join,
    matchId,
    action: "report",
    reason: "unsafe content",
  };
  await call("peer", peers, { ...reportPeer, matchId: randomUUID() }, 403);
  for (const who of ["student", "student", "peer"])
    assert.equal((await call(who, peers, reportPeer)).reported, true);
  const peerReports = (await call("admin", chat)).posts.filter(
    (p) => p.privateReport,
  );
  assert.equal(peerReports.length, 2);
  assert.ok(
    peerReports.every(
      (p) =>
        p.text === "Private partner interaction" && p.status === "escalated",
    ),
  );
  assert.ok(!JSON.stringify(peerReports).includes(matchId));
  assert.equal((await call("student", chat)).disabled, true);
  await call("admin", chat, { action: "resume" }, 403);
  await call("reviewer", chat, { action: "review" }, 403);
  await call("student", chat, { action: "send", text: "Closed" }, 403);
  await call("admin", chat, { action: "review" });
  const moderatorKey = storagePrefix + "user:" + ids.admin;
  const moderator = values.get(moderatorKey);
  values.set(
    moderatorKey,
    JSON.stringify({ ...JSON.parse(moderator), suspended: true }),
  );
  try {
    await call("student", chat);
    assert.equal(
      JSON.parse(values.get(storagePrefix + "student-chat:v1")).coverage,
      undefined,
    );
  } finally {
    values.set(moderatorKey, moderator);
  }
  await call("admin", chat, { action: "review" });
  const privateId = hashToken(
    JSON.stringify(["partner", matchId, ids.student, ids.peer]),
  );
  await call("admin", chat, { action: "approve", postId: privateId }, 403);
  await call("admin", chat, { action: "suspend", postId: privateId });
  await call("peer", peers, { ...join, action: "status" }, 403);
  await call("student", chat, { action: "appeal", postId: privateId }, 403);
  await call("peer", chat, { action: "appeal", postId: privateId });
  assert.ok(
    (await call("admin", chat)).cases.some(
      (item) => item.privateReport && item.appeal === "pending",
    ),
  );
  const workKey = storagePrefix + "workspace:" + ids.student;
  const work = values.get(workKey);
  const snapshot = JSON.stringify({
    ...(await call("student", "/api/workspace")).data,
    activeExam: { id: randomUUID(), startedAt: Date.now(), answers: [1, 0] },
  });
  values.set(workKey, snapshot);
  await call("admin", chat, { action: "suspend", postId });
  assert.equal(values.get(workKey), snapshot);
  assert.equal((await call("student", chat)).disabled, true);
  if (work) values.set(workKey, work);
  else values.delete(workKey);
  assert.equal((await call("student", chat)).suspended, true);
  await call("student", chat, { action: "appeal", postId: randomUUID() }, 403);
  await call("student", chat, { action: "appeal", postId });
  await call("student", chat, { action: "appeal", postId }, 403);
  assert.equal((await call("admin", chat)).cases[0].appeal, "pending");
}
export async function browser({ open, checkLayout, call }) {
  const page = await open("admin", "admin-security");
  const desk = page.locator(".support-desk");
  await desk.locator("summary").first().press("Enter");
  await desk.getByText("Redacted text report", { exact: true }).press("Enter");
  await desk.getByRole("link", { name: "Download text report" }).waitFor();
  await desk.getByText("Response library", { exact: true }).press("Enter");
  await desk
    .getByText("Thank you for reporting this issue.", { exact: true })
    .click();
  const propose = desk.getByRole("button", { name: "Propose response" });
  await propose.press("Enter");
  await desk.getByText("Awaiting independent approval").waitFor();
  await checkLayout(page, "library", propose);
  const card = desk
    .locator("article")
    .filter({ hasText: "Check the saved status of my lesson." });
  await card.getByLabel(/Reason for decision/).fill("Check saved work");
  await card.getByRole("button", { name: "Assign to me" }).press("Enter");
  await card.getByLabel("Approved response").selectOption({ label: reusable });
  const send = card.getByRole("button", { name: "Send and close" });
  assert.equal(await send.isDisabled(), true);
  await card.getByRole("checkbox").press("Space");
  await send.press("Enter");
  await card.getByText(/support .*closed/).waitFor();
  const refreshCases = desk.getByRole("button", { name: "Refresh requests" });
  await page.route(
    "**/api/cases",
    (route) =>
      route.fulfill({ status: 403, json: { error: "Case access changed." } }),
    { times: 1 },
  );
  await refreshCases.press("Enter");
  await desk.getByText("Case access changed.").waitFor();
  assert.equal(await desk.locator("article").count(), 0);
  assert.equal(await desk.getByText("Redacted text report").count(), 0);
  assert.equal(await desk.getByText("Response library").count(), 0);
  await refreshCases.press("Enter");
  await card.getByText(/support .*closed/).waitFor();
  await page
    .locator("summary")
    .filter({ hasText: "Student chat moderation" })
    .press("Enter");
  const dismiss = page.getByRole("button", { name: "Dismiss private report" });
  await checkLayout(page, "private-reports", dismiss);
  await dismiss.press("Enter");
  await dismiss.waitFor({ state: "detached" });
  assert.equal((await call("admin", chat)).cases.length, 2);
  const privateGrant = page.getByRole("button", {
    name: "Grant private appeal",
  });
  await privateGrant.press("Enter");
  await privateGrant.waitFor({ state: "detached" });
  assert.equal((await call("admin", chat)).posts.length, 0);
  assert.equal((await call("peer", chat)).suspended, false);
  assert.equal((await call("peer", chat)).cases[0].appeal, "granted");
  const grant = page.getByRole("button", { name: /Grant appeal/ });
  await checkLayout(page, "appeals", grant);
  await grant.press("Enter");
  await page.getByText("pending ·", { exact: false }).first().waitFor();
  assert.equal((await call("admin", chat)).cases.length, 0);
  assert.equal((await call("student", chat)).disabled, true);
  assert.equal(
    (
      await call("peer", "/api/student/peers", {
        kind: "partner",
        action: "status",
      })
    ).state,
    "pending",
  );
  const analytics = await open("admin", "admin-analytics");
  const panel = analytics.getByRole("region", {
    name: "AI quality",
    exact: true,
  });
  await panel.getByText(/Incorrect explanation · closed/).waitFor();
  await panel
    .getByText("1 unavailable · 2 duplicates", { exact: true })
    .waitFor();
  await panel.getByText("Compare English explanations").press("Enter");
  for (const side of ["A", "B"]) {
    const sample = panel.getByRole("group", { name: "Sample " + side });
    await sample.getByLabel("Model or prompt version").fill("analysis-" + side);
    await sample
      .getByLabel("English explanation")
      .fill(
        side === "A" ? "Divide both sides by three." : "Multiply by one third.",
      );
    await sample.getByLabel("Correctness").selectOption("Correct");
    await sample.getByLabel("Safety").selectOption("Safe");
    await sample.getByLabel("Estimated cost").fill("0.002");
  }
  await panel.getByRole("checkbox").press("Space");
  const save = panel.getByRole("button", { name: "Save comparison" });
  await checkLayout(analytics, "comparison", save);
  await save.press("Enter");
  await panel.getByText(/analysis-A ·/).waitFor();
  await analytics.reload();
  await panel.getByText(/analysis-B ·/).waitFor();
  await analytics.route(
    "**/api/admin/quality",
    (route) =>
      route.fulfill({ status: 403, json: { error: "Review access changed." } }),
    { times: 1 },
  );
  const refresh = panel.getByRole("button", { name: "Refresh reviews" });
  await refresh.press("Enter");
  await panel.getByText("Review access changed.").waitFor();
  assert.equal(await panel.locator("article").count(), 0);
  await refresh.press("Enter");
  await panel.getByText(/analysis-B ·/).waitFor();
  await checkLayout(
    analytics,
    "ai-quality",
    panel.getByRole("button", { name: "Refresh reviews" }),
  );
}
