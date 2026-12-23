import test from "node:test";
import assert from "node:assert/strict";
import { emptyData, parseImport } from "../lib/core.ts";
import {
  reminderEnabled,
  showStreaks,
  studyOptions,
} from "../lib/domain/study-options.ts";

test("quiet study keeps deadlines and unfinished exams without losing category choices", () => {
  const data = emptyData();
  data.studyOptions = {
    hidden: ["parent", "message"],
    quiet: true,
    streaks: false,
  };
  const saved = parseImport(data).studyOptions!;
  assert.equal(reminderEnabled(saved, "message"), false);
  assert.equal(reminderEnabled(saved, "milestone"), false);
  assert.equal(reminderEnabled(saved, "assignment"), true);
  assert.equal(reminderEnabled(saved, "exam"), true);
  assert.equal(showStreaks({ quiet: true }), false);
  saved.quiet = false;
  assert.equal(reminderEnabled(saved, "milestone"), true);
  assert.equal(reminderEnabled(saved, "parent"), false);
  assert.equal(showStreaks(saved), false);
  assert.equal(showStreaks(undefined), true);
  assert.deepEqual(
    studyOptions({ hidden: ["milestone", "exam", "assignment", "unknown"] })
      .hidden,
    ["milestone"],
  );
});
