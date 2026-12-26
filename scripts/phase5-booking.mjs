import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { exercise } from "./phase4-browser.mjs";

export async function verifyBooking({
  call,
  base,
  cookieJars,
  parent,
  center,
  teacher,
  room,
  learners,
  orientation,
}) {
  const venue = randomUUID();
  const rooms = "/api/center/rooms";
  const events = "/api/classrooms/" + room + "/events";
  const plan = {
    action: "add",
    id: venue,
    name: "North laboratory",
    location: "North",
    capacity: 6,
    equipment: "Screen, speakers",
    accessible: true,
  };
  await call(center, rooms, plan);
  const start = Date.now() + 45 * 86400000;
  const { event } = await call(teacher, events, {
    action: "create",
    kind: "lesson",
    title: "Equipment check",
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + 3600000).toISOString(),
  });
  for (const mode of ["dynamic", "ai"]) {
    for (const [user, role] of [
      [parent, "parent"],
      [center, "center"],
    ]) {
      const path = "/api/account/role-experience?role=" + role;
      const { workspaceExperience: old } = await call(user, path);
      if (old !== mode)
        await call(
          user,
          path,
          { workspaceExperience: mode, expectedWorkspaceExperience: old },
          200,
          "PUT",
        );
    }
    await exercise(
      { mode, base, cookieJars },
      async function linkedRoom({ open }) {
        const page = await open(center, "center-calendar");
        const expand = page
          .locator("summary")
          .filter({ hasText: "Rooms and reservations" });
        await expand.press("Enter");
        await page
          .getByLabel("Managed classroom for booking")
          .selectOption(room);
        await page
          .getByLabel("Scheduled session", { exact: true })
          .selectOption(event.id);
        const equipment = page.getByLabel(/Equipment for this session/);
        await equipment.fill("Projector");
        await page.getByText(/No free room matches the roster/).waitFor();
        await equipment.fill("speakers");
        await page
          .getByLabel(/Require step-free access for this session/)
          .check();
        const reserve = page.getByRole("button", {
          name: "Reserve and show on class calendar",
        });
        assert.ok(await reserve.isDisabled());
        await page
          .getByLabel("Available rooms", { exact: true })
          .selectOption(venue);
        const post = page.waitForResponse(
          (r) => r.url().endsWith(rooms) && r.request().method() === "POST",
        );
        await reserve.press("Enter");
        const result = await post;
        assert.equal(result.status(), 200);
        const sent = result.request().postDataJSON();
        assert.equal(sent.accessible, true);
        assert.equal(sent.equipment, "speakers");
        assert.equal(sent.expectedLocation, "North");
        await page.reload();
        await expand.press("Enter");
        await page
          .getByRole("button", { name: "Cancel booking", exact: true })
          .waitFor();
        const studentRoom = (await call(learners[0], "/api/classrooms/" + room))
          .room;
        assert.equal(
          studentRoom.events.find((e) => e.id === event.id).venue.name,
          plan.name,
        );
        const guardian = await open(parent, "parent-calendar");
        const details = guardian
          .locator("summary")
          .filter({ hasText: "North branch" });
        await details.press("Enter");
        const task = guardian.getByLabel(/Confirm the branch and room/);
        await task.press("Space");
        const checked = mode === "dynamic";
        await guardian
          .locator(
            "input[type=checkbox]" + (checked ? ":checked" : ":not(:checked)"),
          )
          .and(task)
          .waitFor();
        await guardian.reload();
        await details.press("Enter");
        assert.equal(await task.isChecked(), checked);
        assert.equal(
          (await call(parent, orientation)).entries[0].tasks[0],
          checked,
        );
        const { bookings } = await call(center, rooms);
        await call(center, rooms, {
          action: "cancel",
          id: bookings.find((b) => b.roomId === venue).id,
        });
      },
    );
  }
  await call(teacher, events, { action: "delete", id: event.id });
  await call(center, rooms, { action: "remove", id: venue });
}
