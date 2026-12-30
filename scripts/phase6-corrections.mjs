import { availableWorkspaceModes } from "../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { checkLayout } from "./phase5-layout.mjs";

const path = "/api/academic-review";
const proposal = {
  key: "0",
  reason: "The first option is the revised fixture key.",
};

// Reusable by reporting tests with their own enrolled fixture and consent setup.
// No direct storage mutation. Caller can assert CSV/report values at each step.
export async function correctionFixture({
  call,
  scope,
  learner,
  reviewer,
  reviewScope = scope,
  attempt,
  key = "0",
  invalidate,
  inspect = async () => {},
}) {
  const load = () => call(learner, path + "?scope=" + scope);
  const row = (await load()).choices.find((a) => a.attempt === attempt);
  assert.ok(row, "Released response is available");
  const issue = {
    scope,
    action: "submit",
    attempt,
    source: row.source,
    version: row.version,
    reason: "The recorded key differs from my solution.",
    evidence: "Checked the answer against the supplied passage.",
  };
  const { id: dispute } = await call(learner, path, issue);
  const act = (action, body = {}, status = 200) =>
    call(
      reviewer,
      path,
      { scope: reviewScope, dispute, action, ...body },
      status,
    );
  await act("assign");
  await act("accept", { reason: "Confirmed against the submitted version." });
  const input = { ...proposal, key };
  if (invalidate) {
    const { preview } = await act("preview", input);
    await invalidate();
    await act(
      "approve",
      { ...input, confirm: true, token: preview.token },
      409,
    );
  }
  const { preview } = await act("preview", input);
  await inspect("preview", preview);
  const approval = { ...input, confirm: true, token: preview.token };
  const results = await Promise.all([
    act("approve", approval),
    act("approve", approval),
  ]);
  assert.equal(results.filter((r) => r.changed).length, 1);
  assert.equal((await act("approve", approval)).changed, false);
  await inspect("approved", preview);
  return async () => {
    const reversal = {
      reverseOf: preview.token,
      reason: "Restore the isolated test copy.",
    };
    const undo = await act("preview", reversal);
    await act("approve", {
      ...reversal,
      token: undo.preview.token,
      confirm: true,
    });
    await inspect("reversed", undo.preview);
  };
}

async function browserCase(ctx, learner, mode, reviewScope, call) {
  const { exercise } = await import("./phase4-browser.mjs");
  const endpoint = "/api/account/role-experience?role=admin";
  const previous = (await call("admin", endpoint)).workspaceExperience;
  const switchTo = (from, to) =>
    call(
      "admin",
      endpoint,
      { workspaceExperience: to, expectedWorkspaceExperience: from },
      200,
      "PUT",
    );
  if (previous !== mode) await switchTo(previous, mode);
  try {
    await exercise({ ...ctx, mode }, async function disputes({ open }) {
      async function board(user) {
        const page = await open(user, "help");
        const panel = page.locator(".academic-board");
        await panel.locator("summary").first().press("Enter");
        await panel.getByLabel("Review source").waitFor();
        return { page, panel };
      }
      const { page, panel } = await board(learner);
      await panel
        .locator("summary")
        .filter({ hasText: "Report a disputed answer" })
        .press("Enter");
      await panel.getByLabel("Dispute reason").fill("Request a second review");
      await panel
        .getByLabel("Supporting evidence")
        .fill("Check the first option in the fixture.");
      await checkLayout(
        page,
        "open-dispute",
        panel.getByText("Submit dispute", { exact: true }),
      );
      await panel.getByText("Submit dispute", { exact: true }).press("Enter");
      await panel.locator("h4").filter({ hasText: "submitted" }).waitFor();
      const admin = await board("admin");
      if (
        (await admin.panel.getByLabel("Review source").inputValue()) !==
        reviewScope
      )
        await admin.panel.getByLabel("Review source").selectOption(reviewScope);
      const button = (name) =>
        admin.panel.getByRole("button", { name, exact: true });
      await button("Assign to me").press("Enter");
      await admin.panel
        .getByLabel("Decision rationale")
        .fill("Question and version verified.");
      await button("Accept for preview").press("Enter");
      await admin.panel.getByLabel("Proposed correct answer").selectOption("0");
      await admin.panel.getByLabel("Correction reason").fill(proposal.reason);
      await button("Preview correction").press("Enter");
      await admin.panel.getByText(/0\/1 → 1\/1/).waitFor();
      const effects = admin.panel.getByRole("region", {
        name: "Dependent results",
      });
      for (const text of [
        "Mistake reviews",
        "Mastery records to recalculate",
        "Independent checks retained",
        "monthly reports",
      ])
        await effects.getByText(text, { exact: false }).waitFor();
      await checkLayout(
        admin.page,
        "correction-preview",
        button("Approve this revision"),
      );
      await button("Approve this revision").press("Enter");
      await admin.panel
        .locator("h4")
        .filter({ hasText: "applied" })
        .first()
        .waitFor();
      await panel.getByText("Refresh reviews").press("Enter");
      await panel
        .locator("h4")
        .first()
        .filter({ hasText: "applied" })
        .waitFor();
    });
  } finally {
    if (previous !== mode) await switchTo(mode, previous);
  }
}

export async function verifyCorrections(context) {
  const { request, base, values, storagePrefix, registerAccount, interrupt } =
    context;
  assert.equal(new URL(base).hostname, "127.0.0.1");
  const ids = {
    admin: (await request("/api/auth/me", { user: "admin" })).user.id,
  };
  const call = (user, p, body, status = 200, method = body ? "POST" : "GET") =>
    request(p, { body, method, user, status, expectedAccountId: ids[user] });
  for (const mode of availableWorkspaceModes.toReversed()) {
    const learner = "review-" + mode;
    const create = async (user) => {
      const reg = await registerAccount(user, {
        name: "Review " + mode,
        email: user + "@example.test",
        role: "student",
        workspaceExperience: mode,
        password: "review-fixture-password",
      });
      ids[user] = reg.user.id;
      return reg.data;
    };
    const initial = await create(learner);
    const sessionId = randomUUID(),
      q = "studio-rw-001";
    const { submittedAt, ...grade } = await call(
      learner,
      "/api/practice/grade",
      {
        sessionId,
        answers: [{ id: q, answer: 0 }],
        reflections: { [q]: { confidence: "high" } },
      },
    );
    assert.equal(grade.correct, 0);
    const date = new Date(submittedAt).toISOString();
    const practice = {
      ...grade,
      id: sessionId,
      date,
      category: "Craft & Structure",
      section: "rw",
      answers: { [q]: 0 },
      questionIds: [q],
      seconds: 16,
    };
    const score = {
      id: "score",
      date: date.slice(0, 10),
      rw: 600,
      math: 630,
      source: "Entered",
      notes: "Official score report",
    };
    const save = (data) =>
      call(learner, "/api/workspace", { data }, 200, "PUT");
    const read = async () => (await call(learner, "/api/workspace")).data;
    await save({ ...initial, practices: [practice], tests: [score] });
    const raw = await read();
    const [answer] = (await call(learner, path)).choices;
    const issue = {
      action: "submit",
      scope: "personal",
      source: "practice",
      attempt: sessionId,
      version: answer.version,
      reason: "Check this question again.",
      evidence: "Compare the recorded response with option A.",
    };
    await call(learner, path, { ...issue, version: "invalid" }, 403);
    const hold = storagePrefix + "mini-exam-holds:" + ids[learner];
    values.set(
      hold,
      JSON.stringify([
        { attempt: "held", ids: [q], until: Date.now() + 60000 },
      ]),
    );
    await call(learner, path, undefined, 409);
    values.delete(hold);
    const rejected = (await call(learner, path, issue)).id;
    await call(learner, path, issue, 409);
    const scope = (await call("admin", path)).scope;
    const act = (dispute, action, body = {}, status) =>
      call("admin", path, { scope, dispute, action, ...body }, status);
    await call(learner, path, { action: "assign", dispute: rejected }, 403);
    await act(rejected, "accept", { reason: "Not assigned" }, 403);
    await act(rejected, "assign");
    await act(rejected, "reject", {
      reason: "Insufficient supporting material.",
    });
    await act(rejected, "preview", proposal, 409);
    assert.deepEqual(await read(), raw);
    const dispute = (await call(learner, path, issue)).id;
    await act(dispute, "assign");
    await act(dispute, "accept", { reason: "Verified answer mismatch." });
    const ledger = "academic-ledger:v1:" + ids[learner];
    const audit = () => values.get(storagePrefix + ledger);
    // A pending review must survive normal receipt expiry without trusting an import.
    const receiptKey =
      storagePrefix + "practice-grade:" + ids[learner] + ":" + sessionId;
    const originalReceipt = values.get(receiptKey);
    assert.ok(originalReceipt);
    values.delete(receiptKey);
    const before = audit();
    const { preview } = await act(dispute, "preview", proposal);
    assert.equal(audit(), before);
    assert.deepEqual(await read(), raw);
    assert.deepEqual(
      preview.changes.map((r) => [r.score, r.after, r.total]),
      [[0, 1, 1]],
    );
    const approval = { ...proposal, confirm: true, token: preview.token };
    await act(dispute, "approve", { ...approval, key: "2" }, 409);
    await act(dispute, "approve", { ...approval, confirm: false }, 428);
    interrupt(ledger);
    await act(dispute, "approve", approval, 503);
    assert.equal(audit(), before);
    const duplicates = await Promise.all(
      Array.from({ length: 3 }, () => act(dispute, "approve", approval)),
    );
    assert.equal(duplicates.filter((r) => r.changed).length, 1);
    assert.equal((await act(dispute, "approve", approval)).changed, false);
    values.set(receiptKey, originalReceipt);
    const corrected = await read();
    assert.equal(corrected.practices.length, 1);
    assert.deepEqual(corrected.tests, raw.tests);
    assert.equal(corrected.practices[0].correct, 1);
    assert.equal(
      corrected.practices[0].categoryStats[practice.category].correct,
      1,
    );
    assert.equal(JSON.parse(audit()).corrections.length, 1);
    assert.deepEqual(
      JSON.parse(audit()).corrections[0].impacts[0].item,
      grade.review[0],
    );
    const metrics = await call(
      learner,
      "/api/account/learning-feature?feature=analytics.advanced",
    );
    for (const count of [
      metrics.analytics.overall,
      metrics.progress.groups.high,
      metrics.progress.current.accuracy,
    ])
      assert.deepEqual(count, { correct: 1, total: 1 });
    await save({ ...corrected, target: 1510 });
    assert.equal((await read()).practices[0].correct, 1);
    assert.equal(
      JSON.parse(values.get(storagePrefix + "workspace:" + ids[learner]))
        .practices[0].correct,
      0,
    );
    const reversal = {
      reverseOf: preview.token,
      reason: "Restore this isolated test record.",
    };
    const undo = await act(dispute, "preview", reversal);
    await act(dispute, "approve", {
      ...reversal,
      token: undo.preview.token,
      confirm: true,
    });
    assert.deepEqual((await read()).practices, raw.practices);
    assert.equal(JSON.parse(audit()).corrections.length, 2);
    if (process.env.SAT_BROWSER_TESTS === "1")
      await browserCase(context, learner, mode, scope, call);

    // Same bank ID with a distinct captured version. The immutable archive
    // stays untouched while the authorized history page reflects the revision.
    const examId = randomUUID();
    const archived = {
      id: examId,
      startedAt: date,
      completedAt: date,
      correct: 0,
      total: 1,
      seconds: 20,
      modules: [
        {
          index: 0,
          title: "Section",
          section: "rw",
          seconds: 20,
          timedOut: false,
          correct: 0,
          total: 1,
          review: [
            {
              ...grade.review[0],
              prompt: "A different released version of the same item.",
            },
          ],
        },
      ],
    };
    const archiveKey =
      storagePrefix +
      "exam-history-result:" +
      ids[learner] +
      ":" +
      createHash("sha256").update(examId).digest("hex");
    values.set(
      archiveKey,
      JSON.stringify({ result: archived, source: "exam-server" }),
    );
    values.set(
      storagePrefix + "exam-history-index:" + ids[learner],
      JSON.stringify([{ id: examId, completedAt: date }]),
    );
    const priorPractice = (await read()).practices;
    const restoreExam = await correctionFixture({
      call,
      learner,
      scope: "personal",
      reviewScope: scope,
      reviewer: "admin",
      attempt: examId,
      inspect: async (stage, plan) => {
        assert.equal(plan.changes.length, 1);
        const saved = (await call(learner, "/api/exams/history")).records;
        assert.equal(saved.length, 1);
        assert.equal(saved[0].correct, stage === "approved" ? 1 : 0);
        assert.equal(saved[0].modules[0].correct, saved[0].correct);
        assert.deepEqual(JSON.parse(values.get(archiveKey)).result, archived);
        assert.deepEqual((await read()).practices, priorPractice);
      },
    });
    await restoreExam();

    const owner = "review-owner-" + mode;
    await create(owner);
    await call("admin", "/api/admin/users", {
      email: owner + "@example.test",
      role: "instructor",
      reason: "Isolated review fixture",
    });
    const roomId = randomUUID(),
      assignment = randomUUID(),
      attempt = randomUUID();
    const roomKey = storagePrefix + "academy-room:" + roomId;
    const get = () => JSON.parse(values.get(roomKey));
    const put = (r) => values.set(roomKey, JSON.stringify(r));
    const task = {
      id: assignment,
      kind: "assignment",
      title: "Reading",
      questionIds: [q],
      customQuestions: [],
    };
    const row = {
      id: attempt,
      studentId: ids[learner],
      studentName: "Anonymous fixture",
      assignmentId: assignment,
      submittedAt: date,
      correct: 0,
      total: 1,
      review: grade.review,
    };
    put({
      id: roomId,
      teacherId: ids[owner],
      name: "Review seminar",
      members: [{ id: ids[learner], joinedAt: date }],
      assignments: [task, { ...task, id: "held", withholdSolutions: true }],
      submissions: [row, { ...row, id: "private", assignmentId: "held" }],
    });
    for (const name of [owner, learner])
      values.set(
        storagePrefix + "academy-index:" + ids[name],
        JSON.stringify([roomId]),
      );
    const roomPath = path + "?scope=" + roomId;
    assert.equal((await call(learner, roomPath)).choices.length, 1);
    const restore = await correctionFixture({
      call,
      scope: roomId,
      learner,
      reviewer: owner,
      attempt,
      inspect: async (stage, plan) => {
        assert.equal(plan.changes.length, 1);
        const room = get();
        if (stage === "preview") {
          // A different submission joins this exact version after the preview.
          const other = randomUUID();
          put({
            ...room,
            members: [...room.members, { id: other, joinedAt: date }],
            submissions: [
              ...room.submissions,
              { ...row, id: randomUUID(), studentId: other },
            ],
          });
          await call(
            owner,
            path,
            {
              scope: roomId,
              action: "approve",
              confirm: true,
              dispute: plan.dispute,
              ...proposal,
              token: plan.token,
            },
            409,
          );
          assert.equal(get().academic.corrections.length, 0);
          put(room);
        }
        assert.equal(room.submissions.length, 2);
        assert.equal(room.submissions[0].correct, stage === "approved" ? 1 : 0);
        assert.deepEqual(room.submissions[1].review, grade.review);
        assert.equal(
          (await call(learner, roomPath)).choices[0].score,
          room.submissions[0].correct,
        );
        if (stage === "approved") {
          assert.equal(room.academic.corrections.length, 1);
          assert.equal(room.academic.corrections[0].by, ids[owner]);
        }
      },
    });
    await restore();
    assert.deepEqual(get().submissions[0], row);
    assert.equal(get().academic.corrections.length, 2);
    // Instructor-originated concerns need a separate learner decision.
    const [released] = (await call(owner, roomPath)).choices;
    const report = await call(owner, path, {
      scope: roomId,
      action: "submit",
      source: "classroom",
      version: released.version,
      attempt,
      evidence: "Review the released answer.",
      reason: "The recorded key may be incorrect.",
    });
    const decision = (user, action, status = 200) =>
      call(user, path, { scope: roomId, dispute: report.id, action }, status);
    await decision(owner, "assign", 403);
    await decision(owner, "join", 403);
    await decision("admin", "assign", 403);
    const pending = (await call(learner, roomPath)).cases.at(-1);
    assert.equal(pending.awaitingLearner, true);
    if (process.env.SAT_BROWSER_TESTS === "1") {
      const { exercise } = await import("./phase4-browser.mjs");
      await exercise(
        { ...context, mode },
        async function learnerReview({ open }) {
          const page = await open(learner, "help");
          const panel = page.locator(".academic-board");
          await panel.locator("summary").first().press("Enter");
          const select = panel.getByLabel("Review source");
          await select.selectOption(roomId);
          const join = panel.getByRole("button", {
            name: "Request answer review",
          });
          await join.waitFor();
          await checkLayout(page, "learner-confirmation", join);
          await join.press("Enter");
          await panel.getByText("Review saved.", { exact: true }).waitFor();
          await join.waitFor({ state: "detached" });
        },
      );
    } else await decision(learner, "join");
    await decision(learner, "join", 403);
    await decision(learner, "assign", 403);
    await decision(owner, "assign");
    assert.deepEqual(
      get()
        .academic.cases.at(-1)
        .history.map((event) => event.by),
      [ids[owner], ids[learner], ids[owner]],
    );
    assert.equal(get().academic.corrections.length, 2);
    assert.deepEqual(get().submissions[0], row);
    put({ ...get(), members: [] });
    await call(learner, roomPath, undefined, 403);
    assert.equal((await call(owner, roomPath)).cases.length, 0);
    console.log(
      "PASS",
      mode,
      "AD12 X10 · release, preview, permissions, interrupted and concurrent retry, analytics, reversal",
    );
  }
}
