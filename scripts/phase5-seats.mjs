import { checkLayout } from "./phase5-layout.mjs";
import assert from "node:assert/strict";

// P59 / P70. Use the approved reporting classroom, without creating a
// purchase or contacting a model. Each layout starts with zero used seats.
export async function verifySeats({ open, mode, center, learners, call }) {
  const role = "/api/account/role-experience?role=admin";
  const { workspaceExperience: previous } = await call("admin", role);
  const selectMode = (from, to) =>
    call(
      "admin",
      role,
      {
        workspaceExperience: to,
        expectedWorkspaceExperience: from,
      },
      200,
      "PUT",
    );
  if (previous !== mode) await selectMode(previous, mode);
  const panel = async (scope) => {
    const summary = scope
      .locator("summary")
      .filter({ hasText: "Sponsored study seats" });
    await summary.press("Enter");
    const area = summary.locator("..");
    await area.getByLabel(/Reason for seat change/).waitFor();
    return area;
  };
  const save = async (area, button, reason) => {
    await area.getByLabel(/Reason for seat change/).fill(reason);
    const [response] = await Promise.all([
      area
        .page()
        .waitForResponse(
          (r) =>
            new URL(r.url()).pathname === "/api/center/seats" &&
            r.request().method() === "POST",
        ),
      button.press("Enter"),
    ]);
    assert.equal(response.status(), 200);
    await area.getByText("Allocation updated.").waitFor();
    return response.json();
  };
  try {
    const admin = await open("admin", "admin-centers");
    const row = admin
      .locator("article")
      .filter({ hasText: center + "@example.test" });
    const budget = await panel(row);
    await budget.getByLabel(/Seat limit/).fill("1");
    await budget.getByLabel("Days from today").fill("7");
    await budget.getByLabel("tutor per hour").fill("60");
    const provision = budget.getByRole("button", { name: "Set allocation" });
    await checkLayout(admin, "admin-seats", provision);
    await provision.press("Enter");
    await budget.getByText(/Enter the reason before changing/).waitFor();
    const cap = await save(budget, provision, "Isolated weekly class");
    assert.equal(cap.budget.count, 1);
    assert.equal(cap.used, 0);
    await admin.reload();
    await (await panel(row)).getByText("0/1", { exact: true }).waitFor();

    const manager = await open(center, "center-classrooms");
    const classroom = manager
      .locator(".consent-link-card")
      .filter({ hasText: "Academic reporting workshop" });
    async function manage() {
      await classroom
        .getByRole("button", { name: "Manage classroom" })
        .press("Enter");
      return panel(manager);
    }
    const editor = await manage();
    assert.equal(await editor.getByLabel(/Seat limit/).count(), 0);
    const assign = editor.getByRole("button", {
      name: "Assign seat",
      exact: true,
    });
    await checkLayout(manager, "center-seats", assign.first());
    const grant = await save(
      editor,
      assign.first(),
      "Current course enrollment",
    );
    assert.equal(grant.used, 1);
    assert.equal(await assign.count(), learners.length - 1);
    assert.ok(await assign.first().isDisabled());
    const sponsored = async () =>
      Promise.all(
        learners.map(async (user) => {
          const access = await call(user, "/api/account/study-access");
          const active = (access.coverage ?? []).some(
            (c) => c.source === "sponsorship",
          );
          assert.equal(
            active,
            access.planNames.some((name) => name.startsWith("Sponsored")),
          );
          return active;
        }),
      );
    assert.equal((await sponsored()).filter(Boolean).length, 1);
    await admin.reload();
    const review = await panel(row);
    await review.getByText("1/1", { exact: true }).waitFor();
    assert.doesNotMatch(await review.innerText(), /report-learner/);

    await manager.reload();
    const saved = await manage();
    const result = await save(
      saved,
      saved.getByRole("button", { name: "Release seat", exact: true }),
      "Course completed",
    );
    assert.equal(result.used, 0);
    assert.ok(!(await sponsored()).some(Boolean));
    assert.equal(
      (await call(center, "/api/center/seats")).history.at(-1).action,
      "release",
    );
    console.log(
      "PASS Chromium",
      mode,
      "P59 P70 allocation, single seat limit, saved learner access, private admin totals and release",
    );
  } finally {
    if (previous !== mode) await selectMode(mode, previous);
  }
}
