import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  applyOperation,
  emptyOperations,
  serviceStatus,
  type Command,
  type Operations,
  type Service,
} from "../lib/domain/service-operations.ts";
import { recoveryRehearsal } from "../lib/server/recovery-rehearsal.ts";

const at = "2026-12-28T12:00:00.000Z";
const evidence = "Private isolated fixture reported an interruption.";
const correction = "Reconfigure the isolated provider and verify delivery.";
const open = (service: Service) => ({
  action: "check",
  service,
  passed: false,
  evidence,
  due: "2026-12-30",
  correction,
});
function apply(state: Operations, data: Command, by = "author") {
  const input = { id: randomUUID(), revision: state.revision, ...data };
  return applyOperation(state, input, by, at, JSON.stringify(input));
}
test("Incident updates require an independent reviewer and never disclose private notes or owners", () => {
  for (const service of ["email", "ai", "storage"] as const) {
    const draft = apply(emptyOperations(), open(service));
    const target = draft.incidents[0].id;
    const approve = { action: "approveStatus", target };
    assert.deepEqual(serviceStatus(draft, "student").updates, []);
    assert.throws(() => apply(draft, approve), /different administrator/);
    const approved = apply(draft, approve, "reviewer");
    const feed = serviceStatus(approved, "center");
    assert.equal(feed.updates.length, 1);
    assert.doesNotMatch(
      JSON.stringify(feed),
      /author|reviewer|Private|isolated/,
    );
    assert.ok(!JSON.stringify(feed).includes(target));
    assert.equal(approved.incidents[0].owner, "author");
    assert.throws(
      () => apply(approved, { action: "resolve", target, evidence }),
      /successful recovery/,
    );
    const handover = apply(
      approved,
      { action: "claim", target, reason: "Receiving the next support shift." },
      "second",
    );
    const plan = { action: "plan", target, due: "2026-12-31", correction };
    assert.throws(() => apply(handover, plan), /assigned owner/);
    const passed = {
      ...open(service),
      passed: true,
      evidence: "An isolated receipt was verified.",
    };
    const verified = apply(handover, passed);
    const resolve = {
      action: "resolve",
      target,
      evidence: "No outstanding work after replay.",
    };
    assert.throws(
      () => apply(verified, { ...resolve, evidence: " " }, "second"),
      /resolution evidence/,
    );
    const changed = apply(verified, plan, "second");
    assert.throws(
      () => apply(changed, resolve, "second"),
      /successful recovery/,
    );
    const failedAgain = apply(verified, open(service));
    assert.throws(
      () => apply(failedAgain, resolve, "second"),
      /successful recovery/,
    );
    assert.equal(failedAgain.checks[service]?.lastSuccess, at);
    const closed = apply(verified, resolve, "second");
    assert.deepEqual(serviceStatus(closed, "center"), feed);
    assert.throws(
      () => apply(closed, approve, "second"),
      /different administrator/,
    );
    const updated = apply(closed, approve, "reviewer");
    assert.match(
      serviceStatus(updated, "center").updates[0].message,
      /Recovery checks passed/,
    );
    const newer = apply(updated, open(service));
    assert.throws(() => apply(newer, approve, "reviewer"), /latest incident/);
  }
});

test("Help notices are role scoped, approved for manual access only and withdrawn immediately", () => {
  const input = {
    action: "draft",
    channel: "help",
    audience: "parent",
    topic: "safety",
  };
  assert.throws(
    () => apply(emptyOperations(), { ...input, channel: "email" }),
    /disabled/,
  );
  assert.throws(
    () => apply(emptyOperations(), { ...input, audience: "__proto__" }),
    /valid option/,
  );
  const pending = apply(emptyOperations(), input);
  const target = pending.notices[0].id;
  const approve = { action: "approveNotice", target };
  assert.throws(() => apply(pending, approve), /different administrator/);
  assert.deepEqual(serviceStatus(pending, "parent").notices, []);
  const approved = apply(pending, approve, "reviewer");
  assert.equal(serviceStatus(approved, "parent").notices.length, 1);
  for (const role of ["admin", "student", "center", "instructor"])
    assert.deepEqual(serviceStatus(approved, role).notices, []);
  const withdrawn = apply(approved, {
    action: "withdraw",
    target,
    reason: "Outdated access instructions.",
  });
  assert.deepEqual(serviceStatus(withdrawn, "parent").notices, []);
  assert.throws(() => apply(withdrawn, approve, "reviewer"), /no longer/);
});

test("Stale requests, replay substitution, invalid deadlines and untrusted rehearsal results are rejected", () => {
  const cmd = { ...open("storage"), id: randomUUID(), revision: 0 };
  const first = apply(emptyOperations(), cmd);
  assert.equal(apply(first, cmd), first);
  assert.throws(
    () => apply(first, { ...cmd, evidence: "Changed failure details." }),
    /identifier/,
  );
  assert.throws(() => apply(first, cmd, "other"), /identifier/);
  assert.throws(() => apply(first, { ...cmd, id: randomUUID() }), /changed/);
  for (const due of ["2026-02-29", "2027-02-30", "2026-12-27", undefined])
    assert.throws(() => apply(emptyOperations(), { ...cmd, due }), /deadline/);
  assert.throws(
    () =>
      apply(emptyOperations(), { ...cmd, evidence: "operator@example.test" }),
    /personal/,
  );
  assert.throws(
    () =>
      apply(first, {
        action: "rehearse",
        isolated: true,
        rollbackVerified: true,
        denied: 1,
      }),
    /verified rollback/,
  );
});
test("Simultaneous restore rehearsals use separate stores, preserve newer saves and enforce revocation after rollback", async () => {
  const expected = {
    at,
    restored: 1,
    retained: 2,
    denied: 1,
    rollbackVerified: true,
    staleRejected: true,
  };
  const results = await Promise.all([
    recoveryRehearsal(at),
    recoveryRehearsal(at),
  ]);
  for (const { elapsedMs, ...result } of results) {
    assert.ok(Number.isInteger(elapsedMs) && elapsedMs! >= 0);
    assert.deepEqual(result, expected);
  }
});
