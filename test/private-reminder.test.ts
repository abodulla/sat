import test from "node:test";
import assert from "node:assert/strict";
import { calendarReminder } from "../lib/domain/private-reminder.ts";
test("Weekly and one-off reminders contain only times and a generic label", () => {
  const now = Date.UTC(2026, 0, 1);
  const when = now + 3600000;
  const weekly = calendarReminder(when, when + 900000, true, now);
  const meeting = calendarReminder(when, when + 900000, false, now);
  assert.match(weekly, /RRULE:FREQ=WEEKLY\r\n/);
  assert.match(weekly, /Weekly study review/);
  assert.doesNotMatch(meeting, /RRULE/);
  for (const item of [meeting, weekly]) {
    assert.match(item, /DTSTART:20260101T010000Z\r\nDTEND:20260101T011500Z/);
    assert.match(item, /TRIGGER:-PT10M/);
    assert.doesNotMatch(item, /ATTENDEE|ORGANIZER|LOCATION|URL:|mailto:/);
  }
  assert.throws(() => calendarReminder(now, when, false, now));
  assert.throws(() => calendarReminder(when, Number.NaN, true, now));
});
