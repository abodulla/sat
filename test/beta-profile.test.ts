import test from "node:test";
import assert from "node:assert/strict";
import { parseSetup } from "../lib/domain/account-setup.ts";

test("onboarding preferences stay scoped and never grant approval or consent", () => {
  assert.equal(
    parseSetup({ qualification: " Instructor " }, "instructor")?.qualification,
    "Instructor",
  );
  assert.equal(
    parseSetup({ documentation: "Charter", coordinator: "Mira" }, "center")
      ?.coordinator,
    "Mira",
  );
  assert.equal(
    parseSetup({ preference: "Plan weekly" }, "parent")?.preference,
    "Plan weekly",
  );
  assert.equal(parseSetup({ documentation: "x" }, "instructor"), null);
  assert.equal(parseSetup({ qualification: "x" }, "center"), null);
  assert.equal(parseSetup({ qualification: "x" }, "parent"), null);
  assert.equal(parseSetup({ preference: "x".repeat(101) }, "parent"), null);
  assert.equal(parseSetup({ preference: "x" }, "student"), null);
  assert.equal(parseSetup({ approved: true }, "center"), null);
  assert.equal(parseSetup({ scores: true }, "parent"), null);
});
