import assert from "node:assert/strict";
import test from "node:test";
import {
  dispatch,
  editBoard,
  defaults,
  boardView,
  type FamilyBoardData,
} from "../lib/domain/family-board.ts";
import { privatePermissions } from "../lib/domain/consent-links.ts";
import { changeMeetings, type Meeting } from "../lib/domain/family-meetings.ts";

const allowed = { ...privatePermissions, calendar: true, activity: true };
const sunday = Date.parse("2027-03-14T07:00:00.000Z");
const dates = ["2027-03-15", "2027-03-22"];
test("Local delivery waits through overnight quiet hours across DST, permits opted-in urgent alerts and deduplicates retries", () => {
  const board: FamilyBoardData = {
    revision: "a",
    prefs: {
      ...defaults,
      zone: "America/New_York",
      day: 0,
      hour: 2,
      weekly: true,
      exam: "ticket",
    },
    outbox: [],
    exam: { day: dates[0], zone: "Asia/Tokyo", id: "ticket" },
  };
  assert.equal(dispatch(board, allowed, sunday, dates), false);
  board.prefs!.urgent = true;
  assert.equal(dispatch(board, privatePermissions, sunday, dates), false);
  assert.equal(dispatch(board, allowed, sunday, dates), true);
  assert.equal(dispatch(board, allowed, sunday, dates), false);
  assert.equal(dispatch(board, allowed, sunday + 5 * 3600000, dates), true);
  assert.equal(dispatch(board, allowed, sunday + 5 * 3600000, dates), false);
  assert.deepEqual(
    board.outbox.map((n) => n.kind),
    ["exam", "weekly"],
  );
  assert.equal(
    boardView(board, false, allowed, "epoch", [], sunday, "study").messages
      .length,
    1,
  );
  editBoard(
    board,
    {
      action: "exam",
      day: dates[1],
      zone: "Asia/Tokyo",
      confirm: true,
      revision: "a",
    },
    true,
    allowed,
    "epoch",
    dates,
    sunday,
    "b",
  );
  assert.equal(board.prefs?.exam, undefined);
  assert.deepEqual(
    board.outbox.map((n) => n.kind),
    ["weekly"],
  );
});
test("An unconfirmed achievement stays private and withdrawn activity hides an approved celebration", () => {
  const board: FamilyBoardData = { revision: "a", outbox: [] };
  const send = (confirm: boolean) =>
    editBoard(
      board,
      { action: "achievement", index: 1, confirm, revision: "a" },
      true,
      allowed,
      "epoch",
      dates,
      sunday,
      "b",
    );
  assert.throws(() => send(false), /Approve/);
  send(true);
  assert.throws(() => send(true), /Reload/);
  assert.equal(
    boardView(board, false, allowed, "epoch", dates, sunday, "").messages
      .length,
    1,
  );
  assert.deepEqual(
    boardView(board, false, privatePermissions, "epoch", dates, sunday, "")
      .messages,
    [],
  );
  assert.deepEqual(
    boardView(board, false, allowed, "different", dates, sunday, "").messages,
    [],
  );
  editBoard(
    board,
    { action: "prompt", index: -1, revision: "b" },
    true,
    allowed,
    "epoch",
    dates,
    sunday,
    "c",
  );
  assert.equal(
    boardView(board, true, allowed, "epoch", dates, sunday, "").promptChosen,
    true,
  );
  assert.equal(
    boardView(board, true, allowed, "epoch", dates, sunday + 7 * 86400000, "")
      .promptChosen,
    false,
  );
});
test("Only the first waiting learner can confirm a released place, and cancellation removes the agenda", () => {
  const rows: Meeting[] = [
    {
      id: "office",
      roomId: "room",
      start: sunday + 3600000,
      end: sunday + 5400000,
      revision: "a",
      office: true,
      queue: [
        { learner: "one", joinedAt: "first" },
        { learner: "two", joinedAt: "second" },
      ],
    },
  ];
  const act = (
    learner: string,
    action: string,
    revision: string,
    confirm = false,
  ) =>
    changeMeetings(
      rows,
      {
        id: "office",
        action,
        revision: rows[0].revision,
        confirm,
        text: "Private agenda",
      },
      "room",
      revision,
      sunday,
      { learner, guardian: learner, grant: "self" },
    );
  assert.throws(() => act("two", "book", "b", true), /changed/);
  assert.throws(() => act("one", "book", "b"), /changed/);
  act("one", "book", "b", true);
  act("one", "agenda", "c");
  assert.throws(() => act("two", "agenda", "d"), /changed/);
  assert.deepEqual(rows[0].booking?.agenda, ["Private agenda"]);
  act("one", "cancel", "e");
  assert.ok(!JSON.stringify(rows).includes("Private agenda"));
  act("two", "book", "f", true);
  assert.equal(rows[0].booking?.learner, "two");
});
