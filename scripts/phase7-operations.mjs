import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const route = "/api/admin/operations";
const feed = "/api/service-status";
const deadline = () =>
  new Date(Date.now() + 86400000).toISOString().slice(0, 10);
const test = "The isolated fixture recorded an interruption.";
const correction = "Reconcile delayed tasks and verify a fresh run.";
export async function api({ call, ids, values, storagePrefix }) {
  await call("guest", feed, undefined, 401);
  await call("admin", feed, undefined, 409, "GET", {
    "x-sat-account": ids.student,
  });
  assert.deepEqual(await call("student", feed), { updates: [], notices: [] });
  const read = () => call("admin", route);
  let state = await read();
  assert.equal(state.revision, 0);
  assert.equal(state.observed.storage.passed, true);
  const mailKey = storagePrefix + "service-observation:v1:email";
  const previous = values.get(mailKey);
  const observed = {
    at: "2026-11-12T13:00:00.000Z",
    passed: false,
    lastSuccess: "2026-11-12T12:00:00.000Z",
  };
  values.set(mailKey, JSON.stringify(observed));
  assert.deepEqual((await read()).observed.email, observed);
  if (previous === undefined) values.delete(mailKey);
  else values.set(mailKey, previous);
  const cmd = (data) => ({
    id: randomUUID(),
    revision: state.revision,
    ...data,
  });
  const change = async (data, user = "admin", status = 200) => {
    const result = await call(user, route, cmd(data), status);
    if (status === 200) state = result;
    else assert.equal((await read()).revision, state.revision);
  };
  for (const service of ["storage", "email", "ai"]) {
    const success = {
      action: "check",
      service,
      passed: true,
      evidence: "Clean isolated task completed successfully.",
    };
    await change(success);
    const last = state.checks[service].lastSuccess;
    const failure = {
      ...success,
      passed: false,
      evidence: test,
      correction,
      due: deadline(),
    };
    await change({ ...failure, due: "2020-01-01" }, "admin", 400);
    const request = cmd(failure);
    const [first, replayed] = await Promise.all([
      call("admin", route, request),
      call("admin", route, request),
    ]);
    assert.equal(first.revision, replayed.revision);
    assert.equal(first.revision, state.revision + 1);
    state = await read();
    assert.equal(state.checks[service].lastSuccess, last);
    assert.equal(state.incidents[0].owner, ids.admin);
    const target = request.id;
    const approval = { action: "approveStatus", target };
    const resolution = {
      action: "resolve",
      target,
      evidence: "Fresh fixture completed after the corrective action.",
    };
    await change(approval, "admin", 403);
    await change(approval, "reviewer");
    const status = await call("student", feed);
    assert.ok(
      status.updates.some((row) => row.message.includes("may be interrupted")),
    );
    assert.ok(
      !JSON.stringify(status).includes(test) &&
        !JSON.stringify(status).includes(ids.admin),
    );
    await change(resolution, "admin", 400);
    await change(success);
    await change({ ...resolution, evidence: "" }, "admin", 400);
    await change(resolution, "reviewer", 403);
    await change(resolution);
    await change(approval, "reviewer");
  }
  const updates = (await call("student", feed)).updates;
  assert.equal(updates.length, 3);
  assert.ok(updates.every((u) => u.message.includes("Recovery checks passed")));
  const draft = {
    action: "draft",
    audience: "admin",
    topic: "safety",
    channel: "help",
  };
  await change({ ...draft, channel: "email" }, "admin", 403);
  await change(draft);
  const approval = { action: "approveNotice", target: state.notices[0].id };
  await change(approval, "admin", 403);
  assert.deepEqual((await call("admin", feed)).notices, []);
  await change(approval, "reviewer");
  assert.equal((await call("admin", feed)).notices.length, 1);
  assert.deepEqual(
    (await call("student", feed + "?audience=admin")).notices,
    [],
  );
  const before = [...values.keys()]
    .filter((k) => k.startsWith(storagePrefix))
    .sort();
  await change({ action: "rehearse", isolated: false }, "admin", 400);
  const drill = cmd({ action: "rehearse", isolated: true });
  await call("student", route, drill, 403);
  await call("admin", route, drill, 409, "POST", { "x-sat-account": ids.student });
  assert.equal((await read()).revision, state.revision);
  state = await call("admin", route, drill);
  const replay = await call("admin", route, drill);
  assert.equal(replay.revision, state.revision);
  assert.equal(replay.rehearsals.length, 1);
  assert.deepEqual(replay.rehearsals, state.rehearsals);
  await call("admin", route, { ...drill, id: randomUUID() }, 409);
  assert.ok(
    state.rehearsals[0].rollbackVerified && state.rehearsals[0].staleRejected,
  );
  assert.ok(Number.isInteger(state.rehearsals[0].elapsedMs));
  const extra = [...values.keys()].filter(
    (k) => !before.includes(k) && !k.includes("isolated-rehearsal"),
  );
  assert.deepEqual(extra, []);
}
export async function browser({ open, checkLayout, call }) {
  const page = await open("admin", "admin-integrations");
  const region = page.getByRole("region", {
    name: "Service monitoring",
    exact: true,
  });
  const select = region.getByRole("button", { name: /^Email/ });
  await select.press("Enter");
  await region
    .getByText("Record service check", { exact: true })
    .press("Enter");
  await region.getByLabel("Test evidence").fill(test);
  await region
    .getByLabel("Corrective action", { exact: true })
    .fill(correction);
  await region.getByLabel("Deadline (UTC)").fill(deadline());
  await region
    .getByRole("button", { name: "Open incident", exact: true })
    .press("Enter");
  await region.getByText("Private status preview", { exact: true }).waitFor();
  await region
    .getByRole("combobox", { name: "Audience", exact: true })
    .selectOption("center");
  await region
    .getByRole("combobox", { name: "Topic", exact: true })
    .selectOption("access");
  await region
    .getByRole("button", { name: "Request notice approval" })
    .press("Enter");
  await region.getByText("Pending review", { exact: true }).waitFor();
  await checkLayout(page, "incident", select);
  const review = await open("reviewer", "admin-integrations");
  const reviewPanel = review.getByRole("region", {
    name: "Service monitoring",
    exact: true,
  });
  await reviewPanel.getByRole("button", { name: /^Email/ }).press("Enter");
  await reviewPanel
    .getByRole("button", { name: "Approve status update" })
    .press("Enter");
  await reviewPanel.getByText("Approved update", { exact: true }).waitFor();
  await reviewPanel
    .getByRole("button", { name: "Approve for Help" })
    .press("Enter");
  await reviewPanel
    .getByText("Pending review", { exact: true })
    .waitFor({ state: "detached" });
  assert.equal((await call("center", feed)).notices.length, 1);
  await region.getByRole("button", { name: "Reload records" }).press("Enter");
  await region.getByText("Approved update", { exact: true }).waitFor();
  const monitoring = region.getByRole("region", {
    name: "Email monitoring",
    exact: true,
  });
  const outcome = monitoring.getByRole("combobox", {
    name: "Observed outcome",
    exact: true,
  });
  if (!(await outcome.isVisible()))
    await monitoring
      .getByText("Record recovery test", { exact: true })
      .press("Enter");
  await outcome.selectOption("pass");
  await monitoring
    .getByLabel("Test evidence")
    .fill("Disposable local mailbox accepted a receipt.");
  await monitoring
    .getByRole("button", { name: "Save test result" })
    .press("Enter");
  await monitoring
    .getByLabel("Resolution evidence")
    .fill("Pending links reconciled against mailbox receipts.");
  await monitoring
    .getByRole("button", { name: "Resolve incident" })
    .press("Enter");
  await monitoring
    .getByText("Private status preview", { exact: true })
    .waitFor();
  await reviewPanel
    .getByRole("button", { name: "Reload records" })
    .press("Enter");
  await reviewPanel
    .getByRole("button", { name: "Approve status update" })
    .press("Enter");
  await reviewPanel.getByText("Approved update", { exact: true }).waitFor();
  assert.match(
    (await call("student", feed)).updates.find((row) => row.service === "Email")
      .message,
    /Recovery checks passed/,
  );
  const manual = region.getByRole("link", { name: "Open Help manually" });
  assert.equal(
    await manual.getAttribute("href"),
    "/?view=help#admin-service-status",
  );
  await manual.press("Enter");
  await page
    .locator('.role-layout[data-page="help"] #admin-service-status')
    .waitFor();
  const backup = await open("admin", "admin-backups");
  const recovery = backup.getByRole("region", {
    name: "Isolated recovery",
    exact: true,
  });
  await recovery.getByRole("checkbox").press("Space");
  const run = recovery.getByRole("button", { name: "Run rollback rehearsal" });
  await backup.route(
    "**/api/admin/operations",
    (route) =>
      route.fulfill({
        status: 503,
        json: { error: "Temporary recovery outage." },
      }),
    { times: 1 },
  );
  await run.press("Enter");
  await recovery.getByRole("button", { name: "Retry save" }).press("Enter");
  await recovery
    .getByText("Verified rehearsals (2)", { exact: true })
    .waitFor();
  await recovery.getByText(/Verified in \d+ ms. Duplicate restore rejected/).first().waitFor();
  await checkLayout(backup, "recovery", run);
}
