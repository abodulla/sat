import assert from "node:assert/strict";

// Reuse Phase 7's isolated sessions and deterministic grant withdrawal hook.
export async function verifyApprovals({ call, ids, revokeDuring }) {
  const users = "/api/admin/users";
  const invitations = "/api/admin/staff-invitations?target=" + ids.peer;
  const target = { email: "peer@example.test", targetAccountId: ids.peer };
  const promotion = { ...target, role: "admin" };
  const nominate = { action: "nominate", expected: null };
  await call("peer", users, promotion, 403);
  await call("admin", users, promotion, 403);
  await call("admin", invitations, nominate, 403);
  await revokeDuring("user:" + ids.peer, () =>
    call("reviewer", invitations, nominate, 403),
  );
  assert.equal((await call("reviewer", invitations)).active, false);
  await revokeDuring("user:" + ids.peer, () =>
    call("reviewer", users, { ...target, role: "instructor" }, 403),
  );
  assert.equal((await call("peer", "/api/auth/me")).user.role, "student");
  const invite = await call("reviewer", invitations, nominate);
  const { request } = await call("peer", "/api/access-requests", {
    role: "admin",
    invitation: invite.id,
  });
  const review = {
    ...promotion,
    staffReview: {
      expectedRole: "admin",
      expectedRequestedAt: request.requestedAt,
      expectedRequestId: request.requestId,
    },
  };
  await call("reviewer", users, review, 403);
  await call("admin", users, review, 409, "POST", {
    "x-sat-account": ids.reviewer,
  });
  const result = await Promise.all(
    [1, 2].map(() => call("admin", users, review, [200, 409])),
  );
  assert.equal(result.filter((r) => r.user?.role === "admin").length, 1);
  const restored = await call("admin", users, { ...target, role: "student" });
  assert.equal(restored.user.role, "student");
  assert.equal(restored.audit.filter((e) => e.afterRole === "admin").length, 1);
  await call("admin", users, review, 409);
  await call("peer", "/api/admin/commercial", undefined, 403);

  const commercial = "/api/admin/commercial";
  const catalog = "commercial:v1:catalog";
  const account = commercial + "/account";
  const record = "commercial:v1:account:" + ids.student;
  const reason = "Interrupted administrator action";
  await revokeDuring(catalog, () =>
    call(
      "reviewer",
      commercial,
      {
        action: "set-feature-availability",
        feature: "ai.tutoring",
        enabled: false,
        expectedRevision: 0,
        reason,
      },
      403,
      "PUT",
    ),
  );
  assert.equal((await call("admin", commercial)).revision, 0);
  await revokeDuring(record, () =>
    call(
      "reviewer",
      account,
      {
        action: "grant-feature",
        accountId: ids.student,
        durationDays: 1,
        feature: "ai.tutoring",
        expectedRevision: 0,
        reason,
      },
      403,
      "PUT",
    ),
  );
  const path = account + "?id=" + ids.student;
  assert.equal((await call("admin", path)).record.grants.length, 0);
  await revokeDuring(record, () => call("reviewer", path, undefined, 403));
}
