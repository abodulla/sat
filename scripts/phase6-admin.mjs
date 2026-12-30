import { availableWorkspaceModes } from "../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { checkLayout } from "./phase5-layout.mjs";
import { correctionFixture } from "./phase6-corrections.mjs";

export async function runAdmin({
  request,
  registerAccount,
  base,
  cookieJars,
  values,
  storagePrefix,
}) {
  assert.equal(new URL(base).hostname, "127.0.0.1");
  const ids = {
    admin: (await request("/api/auth/me", { user: "admin" })).user.id,
  };
  const call = (
    user,
    path,
    body,
    status = 200,
    method = body ? "POST" : "GET",
  ) =>
    request(path, { user, body, status, method, expectedAccountId: ids[user] });
  const learn = "/api/admin/learning?days=30&cohort=assignment";
  const briefing = "/api/admin/briefing";
  const endpoint = "/api/account/role-experience?role=admin";
  const previous = (await call("admin", endpoint)).workspaceExperience;
  const switchMode = async (mode) => {
    const { workspaceExperience: expectedWorkspaceExperience } = await call(
      "admin",
      endpoint,
    );
    if (mode !== expectedWorkspaceExperience)
      await call(
        "admin",
        endpoint,
        { workspaceExperience: mode, expectedWorkspaceExperience },
        200,
        "PUT",
      );
  };
  const email = (user) => user + "@example.test";
  const queue = async (user = "admin") => (await call(user, briefing)).items;
  const enroll = async (user, role = "student") => {
    ids[user] = (
      await registerAccount(user, {
        name: "Fixture " + user,
        email: email(user),
        password: "isolated-phase6-password",
        role: "student",
        preferredExam: "sat",
      })
    ).user.id;
    if (role !== "student")
      await call("admin", "/api/admin/users", {
        email: email(user),
        role,
        reason: "Phase 6 classroom analytics coverage",
      });
  };
  const teacher = "p6-metrics-owner",
    reviewer = "p6-reviewer",
    applicant = "p6-staff-pending";
  await enroll(teacher, "instructor");
  await enroll(reviewer, "admin");
  await enroll(applicant);
  const learners = Array.from({ length: 6 }, (_, i) => "p6-metric-" + i);
  const active = learners.slice(0, 3);
  for (const user of learners) await enroll(user);
  await call(teacher, learn, undefined, 403);
  await call(applicant, briefing, undefined, 403);
  await call("admin", learn + "&learner=" + ids[applicant], undefined, 400);
  const staff = (
    await call(applicant, "/api/access-requests", { role: "admin" })
  ).request;
  const ticket = {
    id: randomUUID(),
    action: "open",
    kind: "incident",
    summary: "This private incident description stays in the case desk.",
  };
  const issue = "case:" + ticket.id;
  const application = "staff:" + staff.requestId;
  await call(applicant, "/api/cases", ticket);
  await call(applicant, "/api/cases", ticket);
  const pending = await queue();
  assert.equal(pending.filter((i) => i.id === issue).length, 1);
  assert.ok(pending.some((i) => i.id === application));
  assert.ok(!JSON.stringify(pending).includes(ticket.summary));
  assert.ok(!(await queue(reviewer)).some((i) => i.id === application));
  const { id: scope, code } = await call(
    teacher,
    "/api/classrooms",
    { action: "create", name: "Analytics cohort" },
    201,
  );
  const path = "/api/classrooms/" + scope;
  const evidence = (u, input) => call(u, path + "/evidence", input);
  for (const u of learners) {
    await call(u, "/api/classrooms", { action: "join", code });
    await call(teacher, path + "/members", {
      action: "approve",
      studentId: ids[u],
    });
  }
  const { question } = await call(
    teacher,
    "/api/question-bank",
    {
      action: "create",
      operation: randomUUID(),
      exam: "sat",
      section: "math",
      category: "Algebra",
      difficulty: "Easy",
      skill: "linear-one",
      prompt: "Which value satisfies 3x = 21?",
      options: ["7", "5", "3", "1"],
      correct: 1,
      explanation:
        "A deliberately incorrect key for an isolated correction exercise.",
      rights: "original",
      status: "published",
    },
    201,
  );
  const { id: assignmentId } = await call(
    teacher,
    path + "/assignments",
    {
      title: "First checks",
      kind: "assignment",
      section: "math",
      count: 1,
      difficulty: "easy",
      durationMinutes: 20,
      withholdSolutions: true,
      materialsDeclaration: "original",
      bankQuestionIds: [question.id],
    },
    201,
  );
  const submissions = {};
  for (const u of active) {
    const attempt = (body) =>
      call(u, path + "/attempt", { assignmentId, ...body });
    const { questions } = await attempt({ action: "start" });
    await attempt({ action: "start" });
    submissions[u] = (
      await attempt({
        action: "submit",
        answers: [{ id: questions[0].id, answer: 0 }],
      })
    ).submission.id;
    await call(u, path + "/reviewed", { submission: submissions[u] }, 403);
  }
  await call(teacher, path + "/instructor", {
    action: "release",
    assignmentId,
    expectedRelease: null,
  });
  const initial = (await call("admin", learn)).current;
  assert.ok(initial.started >= 3 && initial.completed >= 3);
  await call(
    learners[3],
    path + "/reviewed",
    { submission: submissions[active[0]] },
    403,
  );
  const bank = JSON.parse(
    await readFile("lib/content/mastery-skills.json", "utf8"),
  );
  for (const user of active) {
    const submission = submissions[user];
    const observe = () => call(user, path + "/reviewed", { submission });
    await Promise.all([observe(), observe()]);
    const { mistakes } = (await evidence(teacher)).assignments.find(
      (r) => r.id === submission,
    );
    await evidence(teacher, {
      action: "attach",
      submission,
      version: mistakes[0].version,
      instruction: "Divide both sides by three and check the result.",
      level: "standard",
    });
    const { id } = (await evidence(user)).lessons[0];
    await evidence(user, { action: "complete", id });
    const check = async (attempt) => {
      const { question: q } = (
        await evidence(user, { action: "draw", attempt, id })
      ).lessons[0];
      await evidence(user, {
        action: "answer",
        id,
        question: q.id,
        method: "independent",
        selected: bank.find((b) => b.id === q.id).correct,
      });
    };
    await check(0);
    const key = storagePrefix + "academy-room:" + scope;
    const room = JSON.parse(values.get(key));
    const lesson = room.teachingEvidence.lessons.find((l) => l.id === id);
    const shift = 49 * 3600000;
    // Advance the isolated lesson evidence clock, as in phase6-teaching.
    lesson.assigned -= shift;
    lesson.completed -= shift;
    lesson.checks[0].issued -= shift;
    lesson.checks[0].answer.at -= shift;
    values.set(key, JSON.stringify(room));
    await check(1);
  }
  const before = await call("admin", learn);
  assert.ok(!JSON.stringify(before).includes(ids[active[0]]));
  for (const key of ["reviewed", "returned", "mastered"]) {
    assert.ok(before.current[key] >= 3, key);
    if (initial[key] !== null)
      assert.equal(before.current[key], initial[key] + 3, key);
  }
  // A legitimate service alert generated from a disposable usage ledger,
  // with the original fixture restored for the remaining integration tests.
  const costKey =
    storagePrefix + "ai-usage:v1:" + new Date().toISOString().slice(0, 10);
  const saved = values.get(costKey);
  values.set(
    costKey,
    JSON.stringify({
      agent: {
        responses: 1,
        reported: 0,
        priced: 0,
        input: 0,
        cached: 0,
        output: 0,
        estimatedUsd: 0,
      },
    }),
  );
  try {
    for (const mode of availableWorkspaceModes.toReversed()) {
      await switchMode(mode);
      const rows = await queue();
      assert.ok(
        rows.some(
          (i) => i.id === "service:costs" && i.status === "Unpriced responses",
        ),
      );
      const reverse = await correctionFixture({
        call,
        scope,
        learner: active[0],
        reviewer: teacher,
        attempt: submissions[active[0]],
        inspect: async (stage) => {
          const { current } = await call("admin", learn);
          assert.equal(
            current.correct,
            before.current.correct + (stage === "approved" ? 3 : 0),
          );
          assert.equal(current.total, before.current.total);
          assert.equal(current.completed, before.current.completed);
          assert.equal(current.reviewed, before.current.reviewed);
        },
      });
      await reverse();
      if (process.env.SAT_BROWSER_TESTS === "1") {
        const { exercise } = await import("./phase4-browser.mjs");
        await exercise(
          { base, cookieJars, mode },
          async function briefingAndOutcomes({ open }) {
            const page = await open("admin", "dashboard");
            const panel = page.getByRole("region", {
              name: "Daily owner briefing",
            });
            const filter = panel.getByRole("button", {
              name: "Approval",
              exact: true,
            });
            await filter.waitFor();
            await checkLayout(page, "owner-briefing", filter);
            await filter.click();
            await panel
              .locator("li")
              .filter({ hasText: staff.requestId.slice(0, 8) })
              .getByRole("button", { name: "Review application" })
              .press("Enter");
            await page
              .locator('.role-list-item[tabindex="-1"]')
              .filter({ hasText: email(applicant) })
              .waitFor();
            await page.goto("/?view=dashboard", {
              waitUntil: "domcontentloaded",
            });
            await panel
              .locator("li")
              .filter({ hasText: ticket.id.slice(0, 8) })
              .getByRole("button", { name: "Claim case" })
              .click();
            await page
              .locator('.support-desk article[tabindex="-1"]')
              .filter({ hasText: ticket.summary })
              .waitFor();
            await page.goto("/?view=dashboard", {
              waitUntil: "domcontentloaded",
            });
            await panel.getByRole("button", { name: "Inspect usage" }).click();
            await page
              .locator(
                '[aria-labelledby="provider-cost-heading"][tabindex="-1"]',
              )
              .waitFor();
            const chart = page.getByRole("region", {
              name: "Learning outcomes",
            });
            const period = chart.getByLabel("Reporting period");
            await chart
              .getByLabel("Activity cohort")
              .selectOption("assignment");
            await chart.getByText("Reached lesson mastery").waitFor();
            await checkLayout(page, "admin-learning", period);
            await period.selectOption("7");
            await chart.getByText("Assigned learners").waitFor();
            await chart
              .getByLabel("Activity cohort")
              .selectOption("assessment");
            await chart
              .getByText("Correct responses", { exact: true })
              .waitFor();
            const reset = chart.getByRole("button", { name: "Reset outcomes filters" });
            await reset.press("Enter");
            assert.equal(await period.inputValue(), "30");
            assert.equal(await chart.getByLabel("Activity cohort").inputValue(), "all");
            assert.ok(await reset.isDisabled());
            assert.ok(await period.evaluate(node => document.activeElement === node));
            await chart.getByText("Reached lesson mastery").waitFor();
          },
        );
      }
    }
  } finally {
    if (saved === undefined) values.delete(costKey);
    else values.set(costKey, saved);
    await switchMode(previous);
  }
  const action = (user, action, revision, extra = {}) =>
    call(user, "/api/cases", {
      id: ticket.id,
      action,
      revision,
      reason: "Reviewed incident record",
      ...extra,
    });
  await action(reviewer, "claim", 1);
  assert.equal(
    (await queue(reviewer)).find((i) => i.id === issue).owner,
    "You",
  );
  await action(reviewer, "respond", 2, {
    response: "Resolved by the isolated operator.",
  });
  await action("admin", "approve", 3);
  assert.ok(!(await queue()).some((i) => i.id === issue));
  await call(
    applicant,
    "/api/access-requests",
    {
      expectedRole: "admin",
      expectedRequestedAt: staff.requestedAt,
      expectedRequestId: staff.requestId,
    },
    200,
    "DELETE",
  );
  assert.ok(!(await queue()).some((i) => i.id === application));
  await call("admin", "/api/admin/users", {
    email: email(reviewer),
    role: "student",
    reason: "Temporary review concluded",
  });
  await call(reviewer, briefing, undefined, 403);
  await call(reviewer, learn, undefined, 403);
  console.log(
    "AD01 AD13 X01 · live decisions, access withdrawal, distinct learner outcomes, review deduplication and corrections",
  );
}
