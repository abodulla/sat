import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { formatEgp } from "../features/billing/billing-view-model.ts";
import { dateInputText, parseDateInput } from "../lib/client/date-input.ts";
import { displayDate, displayDateTime, fmt } from "../lib/client/format.ts";
import { usableModelText } from "../lib/domain/ai-provider.ts";
import {
  guidedTutorReply,
  normalizeTutorInput,
  tutorMessages,
} from "../lib/server/tutor-guidance.ts";

test("US date fields round-trip calendar dates and local times without timezone shifts", () => {
  for (const [value, text] of [
    ["2028-02-29", "02/29/2028"],
    ["2028-02-29T00:05", "02/29/2028 12:05 AM"],
    ["2028-02-29T12:00", "02/29/2028 12:00 PM"],
    ["2028-02-29T23:59", "02/29/2028 11:59 PM"],
  ]) {
    const time = value.includes("T");
    assert.equal(dateInputText(value), text);
    assert.equal(parseDateInput(text, time), value);
    assert.equal(parseDateInput(value, time), value);
    assert.equal(parseDateInput(text, !time), null);
  }
  assert.equal(parseDateInput("", false), "");
  for (const invalid of [
    "02/29/2027",
    "04/31/2028",
    "2028-13-01",
    "01/01/2028 13:00 PM",
    "2028-01-01T24:00",
    "2028-01-01T23:60",
  ])
    assert.equal(parseDateInput(invalid, /T|PM/.test(invalid)), null);
});

test("English dates, staff expiration times, numbers and Egyptian pounds", () => {
  assert.equal(displayDate("2028-02-29"), "Feb 29, 2028");
  const timestamp = Date.parse("2028-02-29T17:30:00Z");
  const date = displayDateTime(timestamp, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  });
  assert.match(date, /^Tuesday, February 29, 2028.*5:30\sPM$/);
  assert.match(
    displayDateTime(timestamp, { timeZone: "America/New_York" }),
    /12:30:00\sPM$/,
  );
  assert.equal(fmt(12345.67), "12,345.67");
  assert.match(formatEgp(123456), /^EGP\s1,234\.56$/);
});

test("language requests cannot override English tutoring or change learner text", () => {
  const message = "أريد تلميحاً";
  const input = normalizeTutorInput({ message });
  const messages = tutorMessages(input);
  assert.match(messages[0].content, /Respond only in English/);
  assert.equal(messages.at(-1)?.content, message);
  assert.doesNotMatch(guidedTutorReply(input), /\p{Script=Arabic}/u);
  assert.equal(usableModelText(message), false);
  assert.equal(usableModelText("Subtract ٢."), false);
  assert.equal(usableModelText("Use πr² or θ = 90° when x ≥ 1."), true);
});

test("production text, date controls and locale APIs stay English across browser defaults", () => {
  for (const root of ["app", "components", "features", "lib", "public"]) {
    for (const entry of readdirSync(root, {
      recursive: true,
      withFileTypes: true,
    })) {
      if (
        !entry.isFile() ||
        !/\.(?:tsx?|jsx?|mjs|css|json|svg|html|txt)$/.test(entry.name)
      )
        continue;
      const file = join(entry.parentPath, entry.name);
      const source = readFileSync(file, "utf8");
      assert.doesNotMatch(
        source,
        /\p{Script=Arabic}|navigator\.languages?\b|\bdir=["']rtl["']|preferred language|type=["'](?:date|datetime-local|time|month|week)["']/iu,
        file,
      );
      assert.doesNotMatch(
        source,
        /(?:\.toLocale(?:(?:Date|Time)?String|LowerCase|UpperCase)|Intl\.(?:NumberFormat|DateTimeFormat|DisplayNames))\((?!\s*\[?["']en-US["'])/,
        file,
      );
    }
  }
});
