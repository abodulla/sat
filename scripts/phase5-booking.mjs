import { availableWorkspaceModes } from "../lib/domain/workspace-experience.ts";
import { checkLayout } from "./phase5-layout.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { verifySeats } from "./phase5-seats.mjs";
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
  // Both visits exercise state carried forward on the same account.
  for (const [visit, mode] of [availableWorkspaceModes.at(-1), "ai"].entries()) {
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
      async function sponsorship({ open }) {
        await verifySeats({ open, mode, center, learners, call });
      },
    );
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
          .getByRole("combobox", { name: "Scheduled session", exact: true })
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
          .getByRole("combobox", { name: "Available rooms", exact: true })
          .selectOption(venue);
        const calendarRow = page
          .locator(".center-calendar-row")
          .filter({ hasText: event.title });
        await calendarRow.waitFor();
        await checkLayout(page, "linked-room", reserve);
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
        assert.equal(sent.action, "link");
        assert.equal(sent.classId, room);
        assert.equal(sent.eventId, event.id);
        assert.equal(sent.roomId, venue);
        assert.ok(sent.branchId && sent.branchId === sent.classroomBranchId);
        await calendarRow.getByText(/North laboratory · North/).waitFor();
        await page.reload();
        await calendarRow.getByText(/North laboratory · North/).waitFor();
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
        await checkLayout(guardian, "orientation", task);
        const save = guardian.waitForResponse(
          (r) =>
            r.url().endsWith(orientation) && r.request().method() === "POST",
        );
        await task.press("Space");
        assert.equal((await save).status(), 200);
        const checked = visit === 0;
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
        const cancel = page.getByRole("button", {
          name: "Cancel booking",
          exact: true,
        });
        const cancelled = page.waitForResponse(
          (r) => r.url().endsWith(rooms) && r.request().method() === "POST",
        );
        await cancel.press("Enter");
        assert.equal((await cancelled).status(), 200);
        await cancel.waitFor({ state: "hidden" });
        await calendarRow
          .getByText(/North laboratory/)
          .waitFor({ state: "hidden" });
        await calendarRow.waitFor();
        const unlinked = async () => {
          const current = (await call(learners[0], "/api/classrooms/" + room))
            .room;
          assert.equal(
            current.events.find((e) => e.id === event.id).venue,
            undefined,
          );
        };
        await unlinked();

        // A second tab can replace the room while the first tab still has
        // the original selection. Replay the actual browser request unchanged.
        const book = (body, status) => call(center, rooms, body, status);
        for (const [change, status] of [
          [{ equipment: "Screen" }, 409],
          [{ accessible: false }, 409],
          [{ location: "West" }, 409],
          [{ capacity: 1 }, 400],
        ]) {
          await book({ action: "remove", id: venue });
          await book({ ...plan, ...change });
          await book(sent, status);
          assert.ok(
            !(await call(center, rooms)).bookings.some(
              (b) => b.roomId === venue,
            ),
          );
          await unlinked();
        }
        await book({ action: "remove", id: venue });
        await book(plan);
        const conflict = randomUUID();
        await book({
          action: "reserve",
          id: conflict,
          roomId: venue,
          seats: 1,
          start: start + 60000,
          end: start + 120000,
        });
        await book(sent, 409);
        await unlinked();
        await book({ action: "cancel", id: conflict });
        const race = await Promise.all([
          book(sent, [200, 409]),
          book(sent, [200, 409]),
        ]);
        assert.equal(race.filter((r) => r.bookings).length, 1);
        const claims = (await call(center, rooms)).bookings.filter(
          (b) => b.roomId === venue,
        );
        assert.equal(claims.length, 1);
        assert.deepEqual(claims[0].link, { classId: room, eventId: event.id });
        assert.equal(claims[0].seats, learners.length);
        const saved = (await call(learners[0], "/api/classrooms/" + room)).room;
        assert.equal(
          saved.events.find((e) => e.id === event.id).venue.id,
          claims[0].id,
        );
        await book({ action: "cancel", id: claims[0].id });
        await unlinked();
      },
    );
  }
  await call(teacher, events, { action: "delete", id: event.id });
  await call(center, rooms, { action: "remove", id: venue });
}
