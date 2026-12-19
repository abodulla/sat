import assert from "node:assert/strict";
export async function approveFixtureCenter(request, user, id) {
  const route = "/api/center/review?target=" + id;
  const actor = { user, expectedAccountId: id };
  const original = await request(route, actor);
  assert.equal(original.status, "pending");
  await request("/api/center/rooms", { ...actor, status: 401 });
  const pending = await request(route, {
    ...actor,
    method: "POST",
    body: {
      action: "submit",
      expected: original.revision,
      organization: "Campus",
      preference: "Morning",
      coordinator: "Fixture Coordinator",
      documentation: "Sample registration",
    },
  });
  const approved = await request(route, {
    user: "admin",
    expectedAccountId: (await request("/api/auth/me", { user: "admin" })).user
      .id,
    method: "POST",
    body: {
      action: "approved",
      expected: pending.revision,
      confirmed: true,
      note: "Isolated fixture reviewed.",
    },
  });
  assert.equal(approved.status, "approved");
}
export async function testCenterReview({ request, registerAccount }) {
  const account = {
    name: "Review center",
    email: "review-center@example.test",
    password: "isolated-center-password",
    role: "center",
    preferredExam: "sat",
  };
  const { user } = await registerAccount("review-center", account);
  const admin = {
    user: "admin",
    expectedAccountId: (await request("/api/auth/me", { user: "admin" })).user
      .id,
  };
  const center = { user: "review-center", expectedAccountId: user.id };
  const route = "/api/center/review?target=" + user.id;
  const own = (body, status = 200) =>
    request(route, { ...center, status, method: body ? "POST" : "GET", body });
  const review = (action, expected, status = 200, confirmed = true) =>
    request(route, {
      ...admin,
      status,
      method: "POST",
      body: {
        action,
        expected,
        confirmed,
        note: "Isolated center record decision.",
      },
    });
  const details = {
    action: "submit",
    coordinator: "Responsible Staff",
    organization: "Branch A",
    documentation: "Institution registration",
    preference: "Morning",
  };
  const original = await own();
  assert.equal(original.status, "pending");
  await request("/api/center/rooms", { ...center, status: 401 });
  await review("approved", original.revision, 409);
  await request(route, { user: "parent", status: 403 });
  await request(route, {
    user: "center",
    expectedAccountId: (await request("/api/auth/me", { user: "center" })).user
      .id,
    status: 403,
  });
  await own(
    { action: "approved", expected: original.revision, confirmed: true },
    403,
  );
  const pending = await own({ ...details, expected: original.revision });
  assert.equal(pending.status, "pending");
  assert.equal(pending.history, undefined);
  await own({ ...details, expected: pending.revision }, 409);
  await request("/api/center/rooms", { ...center, status: 401 });
  await review("approved", pending.revision, 403, false);
  const rejected = await review("rejected", pending.revision);
  assert.equal(rejected.status, "rejected");
  await review("approved", rejected.revision, 409);
  await review("approved", pending.revision, 409);
  const revised = await own({
    ...details,
    dispute: true,
    expected: rejected.revision,
  });
  await review("approved", revised.revision, 403);
  const independent = {
    user: "invite-probe",
    expectedAccountId: (await request("/api/auth/me", { user: "invite-probe" }))
      .user.id,
  };
  assert.equal(
    (await request(route, admin)).details.documentation,
    details.documentation,
  );
  const approved = await request(route, {
    ...independent,
    method: "POST",
    body: {
      action: "approved",
      confirmed: true,
      expected: revised.revision,
      note: "Independent evidence reviewed.",
    },
  });
  assert.equal(approved.status, "approved");
  await request("/api/center/rooms", center);
  const suspended = await review("suspended", approved.revision);
  await request("/api/center/rooms", { ...center, status: 401 });
  const resumed = await review("approved", suspended.revision);
  assert.equal(resumed.history.length, 6);
  await request("/api/center/rooms", { ...center, status: 401 });
  await request("/api/auth/login", {
    user: center.user,
    method: "POST",
    body: { email: account.email, password: account.password },
  });
  await request("/api/center/rooms", center);
  console.log(
    "PASS: institutional review, revision conflict, self-approval denial, suspension and old-session invalidation after reinstatement.",
  );
}
