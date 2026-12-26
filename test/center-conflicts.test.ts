import test from "node:test";
import assert from "node:assert/strict";
import { centerConflicts } from "../lib/domain/center-conflicts.ts";

test("Center alerts compare authorized instructor schedules and drop cancelled or expired conflicts", () => {
  const at = (n: number) =>
    new Date(1_800_000_000_000 + n * 60000).toISOString();
  const event = (start: number, end: number, kind = "lesson") => ({
    startsAt: at(start),
    endsAt: at(end),
    kind,
    title: "SAT",
  });
  const first = {
    name: "North",
    instructor: "first",
    events: [event(0, 60), event(20, 30, "deadline")],
  };
  const second = {
    name: "South",
    instructor: "first",
    events: [event(30, 70, "exam")],
  };
  const now = Date.parse(at(0));
  assert.deepEqual(centerConflicts([first, second], now), [
    "North · SAT overlaps South · SAT",
  ]);
  for (const other of [
    { ...second, instructor: "second" },
    { ...second, events: [] },
    { ...second, events: [event(60, 70)] },
  ])
    assert.deepEqual(centerConflicts([first, other], now), []);
  assert.deepEqual(centerConflicts([first, second], Date.parse(at(61))), []);
});
