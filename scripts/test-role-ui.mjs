import assert from "node:assert/strict";

// Run with phase4-browser.exercise and the isolated phase7-admin accounts.
export async function adminRoleReview({ open }) {
  const page = await open("admin", "admin-users");
  await page.setViewportSize({ width: 320, height: 760 });
  const manager = page.getByRole("region", { name: "Admin account management" });
  const button = (name) => manager.getByRole("button", { name, exact: true });
  const role = manager.getByLabel("Account role", { exact: true });
  const waitForFocus = (locator) => locator.and(page.locator(":focus")).waitFor();
  const directory = page.getByRole("region", { name: "Admin account directory" });
  await directory.getByText(/indexed$/).waitFor();
  let directoryReads = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/admin/directory") directoryReads++;
  });
  const find = async (name) => {
    await manager.getByLabel("Registered email").fill(name + "@example.test");
    await button("Find user").press("Enter");
    await manager.getByText(name + "@example.test", { exact: true }).waitFor();
  };
  await find("admin");
  assert.ok(await role.isDisabled(), "Administrators cannot change their own role");
  await find("student");
  await role.selectOption("instructor");
  await button("Review role change").press("Enter");
  const heading = manager.getByRole("heading", { name: "Review permission change" });
  await heading.waitFor();
  await waitForFocus(heading);
  assert.ok(await button("Confirm role change").isDisabled());
  await manager.getByLabel("Reason for change").fill("Temporary access");
  assert.ok(await button("Confirm role change").isEnabled());
  await button("Cancel review").press("Enter");
  await waitForFocus(role);
  assert.equal(await role.inputValue(), "student");
  await manager.getByLabel("Display name").fill("Revised name");
  assert.equal(await manager.getByLabel("Reason for name change").inputValue(), "");
  assert.equal(directoryReads, 0, "Read-only lookups should not reload the directory");

  await page.route("**/api/admin/directory?*", (route) => {
    const index = Number(new URL(route.request().url()).searchParams.get("page"));
    return route.fulfill({
      json: {
        totalIndexed: 2, page: index, limit: 1, hasMore: index === 0, note: "",
        users: [{ id: String(index), name: "Member " + index, role: "student", email: "member" + index + "@example.test" }],
      },
    });
  });
  const headingAccounts = directory.getByRole("heading", { name: "Registered accounts" });
  for (const [label, member] of [["Refresh directory", 0], ["Next", 1], ["Previous", 0]]) {
    await directory.getByRole("button", { name: label, exact: true }).press("Enter");
    await directory.getByText("Member " + member).waitFor();
    await waitForFocus(headingAccounts);
  }
  assert.ok(await directory.getByRole("button", { name: "Previous" }).isDisabled());

  const reviewer = await open("reviewer", "admin-users");
  await reviewer.getByLabel("Registered email").fill("admin@example.test");
  await reviewer.getByRole("button", { name: "Find user" }).press("Enter");
  await reviewer.getByText("Only the primary administrator may modify another administrator account.").waitFor();
  assert.ok(await reviewer.getByLabel("Account role", { exact: true }).isDisabled());
  assert.ok(await reviewer.getByLabel("Display name", { exact: true }).isDisabled());
  await reviewer.close();

  // Simulate a retriable failure without modifying real enrollment or management.
  const decisions = [];
  await page.route("**/api/admin/classrooms", (route) => {
    decisions.push(route.request());
    return route.fulfill(decisions.length === 1
      ? { status: 503, json: { error: "Decision service unavailable" } }
      : { json: { action: "uphold" } });
  });
  await page.route("**/api/admin/classrooms?*", (route) => route.fulfill({
    json: {
      totalIndexed: 1, page: 0, limit: 10, hasMore: false, note: "",
      classrooms: [{
        id: "review", revision: "saved", name: "Algebra", instructorName: "Instructor",
        createdAt: "2026-07-01", approvedStudents: 2, pendingEnrollments: 1,
        activities: 0, submissionCount: 0, resolutions: [],
        management: { center: "Center", status: "active", scopes: [] },
        relationships: [
          { reference: "single", approved: 1, pending: 0 },
          { reference: "duplicate", approved: 1, pending: 1 },
        ],
      }],
    },
  }));
  await page.goto("/?view=admin-classrooms", { waitUntil: "domcontentloaded" });
  const rooms = page.getByRole("region", { name: "Platform classroom directory" });
  await rooms.getByText("Review relationships", { exact: true }).press("Enter");
  const target = rooms.getByLabel("Enrollment reference");
  const decision = rooms.getByLabel("Decision");
  const actions = () => decision.locator("option").evaluateAll((items) => items.map((item) => item.value));
  await decision.waitFor();
  assert.deepEqual(await actions(), ["uphold", "revoke"]);
  await decision.selectOption("revoke");
  await target.selectOption("single");
  assert.equal(await decision.inputValue(), "uphold");
  assert.deepEqual(await actions(), ["uphold", "remove"]);
  await target.selectOption("duplicate");
  assert.deepEqual(await actions(), ["uphold", "deduplicate", "remove"]);
  const reason = rooms.getByLabel("Reason or case reference, without personal details");
  const submit = rooms.getByRole("button", { name: "Review decision" });
  await reason.fill("Isolated enrollment review");
  await submit.press("Enter");
  await rooms.getByText("Decision service unavailable").waitFor();
  assert.equal(await reason.inputValue(), "Isolated enrollment review");
  assert.equal(await target.inputValue(), "duplicate");
  await submit.press("Enter");
  await rooms.getByText("Decision recorded for Algebra.").waitFor();
  assert.equal(decisions.length, 2);
  for (const request of decisions) {
    assert.equal(request.method(), "POST");
    assert.ok(request.headers()["x-sat-account"]);
    assert.deepEqual(request.postDataJSON(), {
      action: "uphold", id: "review", expected: "saved", confirmed: true,
      reference: "duplicate", reason: "Isolated enrollment review",
    });
  }
}

// These filters hide or disable their own clear button when reset.
async function resetSearch(page, label, action) {
  const search = page.getByLabel(label, { exact: true });
  await search.fill("unmatched-collection-2049");
  await page.getByRole("button", { name: action, exact: true }).press("Enter");
  assert.equal(await search.inputValue(), "");
  await search.and(page.locator(":focus")).waitFor();
}

// Call after the isolated instructor's teaching groups are populated.
export async function instructorFilters({ open, owner, title }) {
  const page = await open(owner, "classrooms");
  await page.setViewportSize({ width: 360, height: 800 });
  await resetSearch(page, "Search classrooms", "Clear filters");
  await page.locator(".directory-room").filter({ hasText: title })
    .getByRole("button", { name: "Manage classroom" }).press("Enter");
  await resetSearch(page, "Search enrolled students", "Clear search");
  for (const [view, label, action] of [
    ["instructor-students", "Search student names", "Clear search"],
    ["instructor-assignments", "Search assignments", "Clear filters"],
  ]) {
    await page.goto("/?view=" + view, { waitUntil: "domcontentloaded" });
    await page.locator("#role-classroom-selection").selectOption({ label: title });
    await resetSearch(page, label, action);
  }
}

// Call with the approved family and center fixtures after familyWithdrawal.
export async function familyFilters({ open, parent, center, ids, learners }) {
  const family = await open(parent, "parent-assignments");
  await family.setViewportSize({ width: 390, height: 800 });
  await family.locator("#family-child-selection").selectOption(ids[learners[0]]);
  await family.getByLabel("Submission status").selectOption("late");
  await resetSearch(family, "Find an assignment", "Clear filters");
  assert.equal(await family.getByLabel("Submission status").inputValue(), "all");
  const group = await open(center, "center-classrooms");
  await group.setViewportSize({ width: 768, height: 900 });
  await resetSearch(group, "Search center classrooms", "Clear search");
  await group.getByRole("heading", { name: "Saturday study group", exact: true }).first().waitFor();
}
