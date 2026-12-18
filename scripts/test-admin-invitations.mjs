import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
export async function checkInternalInvitations({
  request,
  registerAccount,
  issuerId,
}) {
  const email = "internal-nominee@example.test";
  const { user } = await registerAccount("internal-nominee", {
    email,
    name: "Nominee",
    password: "isolated-nominee-password",
    role: "student",
    preferredExam: "sat",
  });
  const admin = {
    user: "admin",
    expectedAccountId: (await request("/api/auth/me", { user: "admin" })).user
      .id,
  };
  const second = { user: "invite-probe", expectedAccountId: issuerId };
  const candidate = { user: "internal-nominee", expectedAccountId: user.id };
  const url = "/api/admin/staff-invitations?target=" + user.id;
  const nominate = (
    actor,
    expected = null,
    status = 200,
    action = "nominate",
  ) =>
    request(url, {
      ...actor,
      method: "POST",
      body: { action, expected },
      status,
    });
  const accept = (invitation, status = 200) =>
    request("/api/access-requests", {
      ...candidate,
      method: "POST",
      body: { role: "admin", invitation },
      status,
    });
  const change = (who, body, status = 200) =>
    request("/api/admin/users", {
      ...who,
      method: "POST",
      body: { email, role: "admin", targetAccountId: user.id, ...body },
      status,
    });
  await nominate(admin, null, 403);
  await nominate(candidate, null, 403);
  const first = await nominate(second);
  assert.ok(first.active);
  await nominate(second, null, 409);
  await change(admin, {}, 403);
  // Exercise invalid IDs on a separate candidate so the three-request daily
  // quota stays active for the entire withdrawal / reissue journey.
  const other = await registerAccount("internal-other", {
    name: "Other nominee",
    email: "internal-other@example.test",
    password: "other-nominee-password",
    role: "student",
    preferredExam: "sat",
  });
  const otherUrl = "/api/admin/staff-invitations?target=" + other.user.id;
  await request(otherUrl, {
    ...second,
    method: "POST",
    body: { action: "nominate", expected: null },
  });
  for (const invitation of [randomUUID(), first.id]) {
    await request("/api/access-requests", {
      user: "internal-other",
      expectedAccountId: other.user.id,
      method: "POST",
      body: { role: "admin", invitation },
      status: 403,
    });
  }
  const pending = (await accept(first.id)).request;
  assert.equal(pending.status, "pending");
  await nominate(second, first.id, 200, "withdraw");
  assert.equal(
    (await request("/api/access-requests", candidate)).request.status,
    "cancelled",
  );
  await accept(first.id, 403);
  const fresh = await nominate(second, first.id);
  const newer = (await accept(fresh.id)).request;
  const review = (r) => ({
    staffReview: {
      expectedRole: "admin",
      expectedRequestedAt: r.requestedAt,
      expectedRequestId: r.requestId,
    },
  });
  await change(admin, review(pending), 409);
  await change(second, review(newer), 403);
  assert.equal((await change(admin, review(newer))).user.role, "admin");
  assert.equal((await change(admin, { role: "student" })).user.role, "student");
  await change(admin, review(newer), 409);
  assert.equal(
    (await request("/api/access-requests", candidate)).invitation,
    null,
  );
  console.log(
    "PASS: separate staff nominator, verified candidate, independent primary approval, withdrawal, stale decisions and revocation.",
  );
}
