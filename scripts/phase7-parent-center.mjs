import { availableWorkspaceModes } from "../lib/domain/workspace-experience.ts";
import { familyWithdrawal, finalSeat } from "./phase8-parent-center.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { approveFixtureCenter } from "./test-center-review.mjs";

const links = "/api/consent-links";
const planning = "/api/center/seat-planning";
const seats = "/api/center/seats";
const assistant = "/api/center/assistant";
const study = "/api/account/study-access";
const future = (days) => new Date(Date.now() + days * 86400000).toISOString();

// Run in a dedicated integration worker with the disposable Redis and account fixtures.
export async function verifyParentCenter(ctx) {
  const { base, request, values, storagePrefix } = ctx;
  assert.equal(new URL(base).hostname, "127.0.0.1");
  assert.ok(values instanceof Map);
  const admin = (await request("/api/auth/me", { user: "admin" })).user.id;
  const catalog = "/api/admin/billing/plans";
  const existing = await request(catalog, { user: "admin" });
  assert.equal(existing.configuration.mode, "test");
  const plan = {
    id: "family-fixture",
    name: "Family study fixture",
    description: "Isolated study coverage",
    amountCents: 10000,
    durationDays: 30,
    active: true,
    features: ["Study practice"],
    entitlements: { tutor: 12, agent: 8, coach: 4 },
  };
  await request(catalog, {
    user: "admin",
    method: "POST",
    body: { expectedRevision: existing.revision, plan },
  });
  for (const mode of availableWorkspaceModes.toReversed()) {
    const ids = { admin };
    const call = (
      user,
      path,
      body,
      status = 200,
      method = body ? "POST" : "GET",
    ) =>
      request(path, {
        user,
        body,
        status,
        method,
        expectedAccountId: ids[user],
      });
    const read = (key) => JSON.parse(values.get(storagePrefix + key) ?? "null");
    const write = (key, data) =>
      values.set(storagePrefix + key, JSON.stringify(data));
    const [parent, center, teacher, staff, peer, ...learners] = [
      "parent",
      "center",
      "teacher",
      "staff",
      "peer",
      "first",
      "second",
      "third",
    ].map((x) => "p7-" + mode + "-" + x);
    const [first, second, third] = learners;
    for (const user of [parent, center, teacher, staff, peer, ...learners]) {
      const role =
        user === parent || user === peer
          ? "parent"
          : user === center
            ? "center"
            : "student";
      const email = user + "@example.test";
      const initial = await ctx.registerAccount(user, {
        role,
        email,
        name:
          user === first ? "Alexandra Martin Independent Study Group" : user,
        password: "isolated-phase-seven-pass",
        preferredExam: "sat",
        ...(user === first && {
          studentOnboarding: {
            target: 1440,
            weekdayMinutes: [30, 30, 30, 30, 30, 0, 0],
            reportedBaseline: {
              date: "2025-11-20",
              source: "Bluebook practice",
              rw: 610,
              math: 640,
            },
          },
        }),
      });
      ids[user] = initial.user.id;
      if (user === teacher || user === staff)
        await call("admin", "/api/admin/users", {
          email,
          role: "instructor",
          reason: "Isolated class fixture",
        });
      if (user === center) await approveFixtureCenter(request, user, ids[user]);
      if (role !== "student") {
        const path = "/api/account/role-experience?role=" + role;
        const { workspaceExperience: previous } = await call(user, path);
        if (previous !== mode)
          await call(
            user,
            path,
            {
              expectedWorkspaceExperience: previous,
              workspaceExperience: mode,
            },
            200,
            "PUT",
          );
      }
      if (user === second)
        await call(
          user,
          "/api/workspace",
          {
            data: {
              ...initial.data,
              tasks: [
                {
                  id: "history",
                  title: "Review linear functions",
                  category: "Algebra",
                  done: true,
                  createdAt: new Date().toISOString(),
                },
              ],
            },
          },
          200,
          "PUT",
        );
    }
    const history = async () => (await call(second, "/api/workspace")).data;
    const saved = await history();
    assert.equal(saved.tasks[0].title, "Review linear functions");
    const gift = "/api/family-gifts?learner=" + ids[first];
    const check = {
      mode,
      call,
      ids,
      parent,
      center,
      teacher,
      staff,
      peer,
      learners,
      gift,
      plan,
      read,
      write,
      interrupt: ctx.interrupt,
    };
    const exercise =
      process.env.SAT_BROWSER_TESTS === "1"
        ? (await import("./phase4-browser.mjs")).exercise
        : null;
    const browser = async (name, options = {}) => {
      const tests = await import("./phase7-parent-center-browser.mjs");
      await exercise({ ...ctx, mode }, ({ open }) =>
        tests[name]({ ...check, ...options, open }),
      );
    };
    for (const [user, kind, recipient] of [
      [parent, "parent", first],
      [center, "center", teacher],
    ]) {
      await call(user, links, {
        kind,
        action: "request",
        email: recipient + "@example.test",
      });
      await call(recipient, links, {
        kind,
        action: "approve",
        requesterId: ids[user],
        ...(kind === "parent" && {
          permissions: {
            scores: false,
            activity: true,
            attendance: false,
            calendar: false,
            assignments: false,
          },
        }),
      });
    }
    for (const [user, path] of [
      [parent, gift],
      [center, planning],
      [center, assistant + "?classroomId=" + randomUUID()],
    ]) {
      await request(path, { user, expectedAccountId: ids[first], status: 409 });
      await call(first, path, undefined, 403);
      await request(path, {
        user,
        method: "POST",
        body: {},
        expectedAccountId: ids[user],
        requestOrigin: "https://untrusted.example",
        status: 403,
      });
    }
    assert.equal((await call(center, planning)).forecast.learners, 0);
    if (exercise) await browser("gifts");
    await verifyGifts(check);
    const names = ["Saturday study group", "Sunday practice workshop"];
    const rooms = [];
    for (const [index, name] of names.entries()) {
      const {
        proposal: { id },
      } = await call(
        center,
        "/api/center/classrooms",
        {
          action: "propose",
          name,
          instructorId: ids[teacher],
          idempotencyKey: randomUUID(),
        },
        201,
      );
      rooms.push(id);
      const desk = "/api/center/classrooms/" + id;
      await call(center, desk, undefined, 403);
      if (index) {
        const report = await call(center, links + "?kind=center");
        assert.deepEqual(
          report.links[0].classrooms.map((c) => c.id),
          [rooms[0]],
        );
      }
      await call(teacher, "/api/center/instructor-proposals", {
        action: "approve",
        proposalId: id,
        scopes: ["reporting", "attendance", "enrollment", "schedule"],
      });
      await request(desk, {
        user: center,
        expectedAccountId: ids[first],
        status: 409,
      });
      const url = "/api/classrooms/" + id;
      const {
        room: { code },
      } = await call(teacher, url);
      for (const learner of index ? learners.slice(0, 2) : learners) {
        await call(learner, "/api/classrooms", {
          action: "join",
          code,
          centerConsent: { centerId: ids[center], version: 1 },
        });
        if (!index)
          await call(teacher, url + "/members", {
            action: "approve",
            studentId: ids[learner],
          });
      }
      if (index) await finalSeat(check, id, code);
    }
    Object.assign(check, { rooms, names });
    await familyWithdrawal(check, exercise && browser);
    if (exercise) {
      const { familyFilters } = await import("./test-role-ui.mjs");
      await exercise({ ...ctx, ...check }, familyFilters);
    }
    await verifyCenter(check, exercise && browser);
    assert.deepEqual(await history(), saved);
    await call(first, links, {
      kind: "parent",
      action: "revoke",
      requesterId: ids[parent],
    });
    await call(parent, gift, undefined, 403);
    await call(parent, gift, { action: "callback", id: check.giftId }, 403);
    console.log(
      "PASS",
      mode,
      "P11 F12 C15 C16 L16, revocation and preserved learner history",
    );
  }
}

async function verifyGifts(ctx) {
  const {
    ids,
    parent,
    learners: [first, other],
    call,
    gift,
    plan,
    read,
    write,
    interrupt,
  } = ctx;
  const key = "family-gifts:simulation:v1:" + ids[first];
  const act = (input, status) => call(parent, gift, input, status);
  const permissions = async () =>
    (await call(parent, links + "?kind=parent")).links[0].permissions;
  const original = await permissions();
  assert.equal(original.scores, false);
  assert.equal(original.assignments, false);
  await call(parent, "/api/family-gifts?learner=" + ids[other], undefined, 403);
  const preview = {
    action: "preview",
    requestKey: randomUUID(),
    planId: plan.id,
  };
  const [a, b] = await Promise.all([act(preview), act(preview)]);
  assert.equal(a.recipient.id, ids[first]);
  const { id } = a.gifts[0];
  ctx.giftId = id;
  assert.equal(b.gifts[0].id, id);
  assert.equal(a.gifts[0].status, "pending");
  const payment = { action: "callback", id };
  interrupt(key);
  await act(payment, 503);
  assert.equal((await act()).gifts[0].status, "pending");
  const [paid, replay] = await Promise.all([act(payment), act(payment)]);
  assert.equal(paid.gifts[0].active, true);
  assert.deepEqual(replay.gifts, paid.gifts);
  assert.equal(read(key)[0].order.transactions.length, 1);
  assert.deepEqual((await call(first, study)).coverage ?? [], []);
  const schedule = {
    action: "schedule",
    id,
    sendAt: future(1),
    revision: null,
  };
  const initial = (await act(schedule)).gifts[0].message;
  assert.equal(initial.text, "");
  await act({ action: "deliver", id }, 409);
  const revision = initial.revision;
  const edited = (
    await act({
      ...schedule,
      revision,
      text: "Keep studying!",
      sendAt: future(2),
    })
  ).gifts[0].message;
  assert.equal(edited.text, "Keep studying!");
  await act({ action: "cancel", id, revision }, 409);
  const cancelled = (
    await act({ action: "cancel", id, revision: edited.revision })
  ).gifts[0].message;
  assert.equal(cancelled.state, "cancelled");
  await act({ action: "deliver", id }, 409);
  await act({ ...schedule, revision: cancelled.revision });
  const due = read(key);
  due[0].message.sendAt = future(-0.001);
  write(key, due);
  const deliver = () => act({ action: "deliver", id });
  const receipts = await Promise.all([deliver(), deliver(), deliver()]);
  for (const response of receipts) {
    assert.equal(response.gifts[0].message.state, "delivered");
    assert.deepEqual(response.gifts[0].message, receipts[0].gifts[0].message);
  }
  const next = (await act({ ...preview, requestKey: randomUUID() })).gifts[0];
  assert.ok(next.overlap);
  assert.equal(
    (await act({ action: "callback", id: next.id })).gifts.filter(
      (g) => g.active,
    ).length,
    paid.gifts.length + 1,
  );
  const expired = read(key);
  expired[0].order.pass = {
    state: "active",
    startsAt: future(-31),
    endsAt: future(-1),
  };
  write(key, expired);
  const after = (await act({ action: "callback", id: next.id })).gifts;
  assert.equal(after[0].active, false);
  assert.equal(after[1].active, true);
  assert.equal(after[1].endsAt, paid.gifts[0].endsAt);
  assert.deepEqual(await permissions(), original);
  assert.deepEqual((await call(parent, "/api/billing")).orders, []);
}

// Model a pre-existing personal entitlement in the disposable Redis map.
// A simulated payment must never become a real billing order.
function existingCoverage({ read, write, ids, plan }, user) {
  const owner = ids[user];
  const id = "sat_" + "7".repeat(40);
  const raw = "billing:v1:beneficiary:" + owner;
  assert.equal(read(raw), null);
  write(raw, [id]);
  write("billing:v1:order:" + id, {
    version: 1,
    id,
    buyerId: owner,
    beneficiaryId: owner,
    plan: { ...plan, name: "Private personal coverage" },
    mode: "live",
    status: "paid",
    pass: { state: "active", startsAt: future(-1), endsAt: future(29) },
  });
}

async function verifyCenter(ctx, browser) {
  const {
    center,
    teacher,
    call,
    rooms,
    ids,
    learners: [first, second, third],
    read,
    write,
    interrupt,
  } = ctx;
  const key = "center-seats:v1:" + ids[center];
  const view = (body) => call(center, planning, body);
  const budget = await call("admin", seats + "?center=" + ids[center], {
    action: "provision",
    count: 2,
    days: 7,
    limits: { tutor: 50, agent: 9, coach: 10 },
    expected: "initial",
    reason: "Isolated course allocation",
  });
  // Check the shared licensing contract without changing production catalogs.
  const commercial = "/api/admin/commercial";
  const assign = async (tier) => {
    const planId = "p7-" + ctx.mode + "-" + tier.toLowerCase();
    const reason = "Private forecast regression";
    await call(
      "admin",
      commercial,
      {
        expectedRevision: (await call("admin", commercial)).revision,
        action: "publish-plan",
        tier,
        planId,
        name: tier + " study license",
        durationDays: 30,
        roles: ["student"],
        benefits: {},
        active: true,
        description: "Private fixture",
        reason,
        allowances: { tutor: 15, agent: 10, coach: 8 },
      },
      200,
      "PUT",
    );
    const account = commercial + "/account";
    const accountId = ids[third];
    const result = await call(
      "admin",
      account,
      {
        expectedRevision: (await call("admin", account + "?id=" + accountId))
          .record.revision,
        action: "assign-plan",
        accountId,
        planId,
        planVersion: 1,
        source: "manual",
        reason,
      },
      200,
      "PUT",
    );
    assert.equal(result.access.activePlan.tier, tier);
  };
  await assign("Free");
  const before = await call(center, seats);
  assert.equal(before.used, 0);
  assert.equal(before.revision, budget.revision);
  const { forecast, candidates, revision } = await view();
  assert.deepEqual(
    [
      forecast.classes,
      forecast.enrollments,
      forecast.learners,
      forecast.covered,
      forecast.demand,
      forecast.available,
      forecast.shortfall,
    ],
    [2, 5, 3, 1, 2, 2, 0],
  );
  const learners = [ids[second], ids[third]].sort();
  assert.deepEqual(candidates.map((c) => c.learner).sort(), learners);
  const preview = { action: "preview", learners, revision };
  await call(
    center,
    planning,
    { ...preview, learners: [ids[second], ids[second]] },
    400,
  );
  await call(center, planning, { ...preview, learners: [ids[first]] }, 409);
  const {
    preview: { token },
  } = await view(preview);
  const allocate = {
    ...preview,
    action: "allocate",
    token,
    reason: "Saturday and Sunday classes",
    confirm: true,
  };
  await call(center, planning, { ...allocate, confirm: false }, 400);
  await call(center, planning, { ...allocate, token: "stale" }, 409);
  assert.deepEqual(await call(center, seats), before);
  interrupt(key);
  await call(center, planning, allocate, 503);
  assert.deepEqual(await call(center, seats), before);
  if (browser) await browser("allocation");
  else assert.equal((await view(allocate)).allocated, 2);
  await call(center, planning, allocate, 409);
  assert.equal((await call(center, seats)).used, 2);
  assert.equal((await view()).forecast.demand, 0);
  assert.equal((await call(second, study)).features.tutor, 50);
  existingCoverage(ctx, second);
  const access = async () => await call(second, study);
  assert.deepEqual(
    (await access()).coverage.map((c) => c.source),
    ["personal", "sponsorship"],
  );
  const ledger = read(key);
  ledger.budget.until = Date.now() - 1;
  write(key, ledger);
  const expired = await call(center, seats);
  assert.equal(expired.used, 0);
  assert.deepEqual(expired.seats, []);
  assert.equal(expired.revision, ledger.revision);
  assert.deepEqual(
    expired.history.map((row) => row.action),
    ["provision", "grant", "grant"],
  );
  const personal = await access();
  assert.deepEqual(
    personal.coverage.map((c) => c.source),
    ["personal"],
  );
  assert.equal(personal.features.tutor, 12);
  assert.deepEqual((await call(third, study)).coverage ?? [], []);
  const fresh = await view();
  assert.equal(fresh.forecast.demand, 1);
  assert.equal(fresh.forecast.shortfall, 1);
  assert.doesNotMatch(JSON.stringify(fresh), /Private personal coverage/);
  await assign("Plus");
  const licensed = await view();
  assert.equal(licensed.forecast.demand, 0);
  assert.deepEqual(await call(center, seats), expired);

  const classroomId = rooms[0];
  const load = () => call(center, assistant + "?classroomId=" + classroomId);
  const board = () => call(first, "/api/center/updates?room=" + classroomId);
  const events = async () =>
    (await call(teacher, "/api/classrooms/" + classroomId)).room.events ?? [];
  const initial = await load();
  assert.ok(initial.source.join(" ").includes(ctx.names[0]));
  assert.ok(initial.announcement && initial.timetable);
  assert.doesNotMatch(JSON.stringify(initial), /Alexandra|example.test/);
  const proposal = (action, version = initial.revision) => ({
    action,
    classroomId,
    revision: version,
    confirm: true,
  });
  for (const action of ["announcement", "timetable"]) {
    await call(center, assistant, { ...proposal(action), confirm: false }, 400);
    await call(center, assistant, proposal(action, "stale"), 409);
  }
  assert.deepEqual((await board()).notices, []);
  assert.deepEqual(await events(), []);
  if (browser) await browser("suggestions");
  else {
    await call(center, assistant, proposal("announcement"));
    await call(
      center,
      assistant,
      proposal("timetable", (await load()).revision),
    );
  }
  const { notices } = await board();
  assert.equal(notices.length, 1);
  assert.equal(notices[0].body, initial.announcement);
  assert.equal((await events())[0].title, initial.timetable.title);
  await call(center, assistant, proposal("timetable"), 409);
  assert.equal((await events()).length, 1);
  const latest = await load();
  await call(teacher, links, {
    kind: "center",
    action: "revoke",
    requesterId: ids[center],
  });
  await call(center, assistant, proposal("timetable", latest.revision), 403);
  await call(center, assistant + "?classroomId=" + classroomId, undefined, 403);
  assert.equal((await view()).forecast.learners, 0);
  await call(center, planning, allocate, 409);
  assert.equal((await events()).length, 1);
}
