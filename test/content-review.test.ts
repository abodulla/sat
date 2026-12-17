import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

test("review register matches the source bank, linked assemblies and video bytes", () => {
  const result = execFileSync(
    process.execPath,
    ["--experimental-strip-types", "scripts/review-content.mjs", "--check"],
    { encoding: "utf8" },
  );
  assert.match(result, /1710 review records/);
});

test("shared review metadata carries no keys, questions, auto-approvals or private notes", () => {
  const report = readFileSync("docs/review/ITEMS.csv", "utf8");
  const [header, ...rows] = report.trimEnd().split("\n");
  assert.doesNotMatch(
    header,
    /prompt|passage|answer|correct|options|explanation|reviewer|notes/i,
  );
  assert.equal(rows.length, 1710);
  assert.equal(rows.filter((row) => row.includes('"Legacy"')).length, 144);
  assert.equal(rows.filter((row) => row.includes('"Archive"')).length, 106);
  for (const row of rows)
    assert.match(row, /,"[a-f0-9]{64}","Pending","Pending"$/);
  for (const file of [
    "exam-choices",
    "form-b-choices",
    "exam-numeric",
    "form-b-numeric",
  ]) {
    for (const item of JSON.parse(
      readFileSync("lib/content/" + file + ".json", "utf8"),
    )) {
      assert.equal(report.includes(item.prompt), false);
      assert.equal(report.includes(item.explanation), false);
    }
  }
});
