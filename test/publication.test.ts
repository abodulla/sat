import test from "node:test";
import assert from "node:assert/strict";
import {
  changePublication,
  distributable,
  releaseDue,
  licenseState,
  licenseFrom,
  type Resource,
} from "../lib/domain/resources.ts";

const now = Date.parse("2028-04-01T15:00Z");
const actor = { role: "admin", id: "publisher" };
function scheduled(id: string): Resource {
  const row: Resource = {
    id,
    series: id,
    version: 1,
    revision: 2,
    title: "Geometry",
    collection: "Lessons",
    source: "Course",
    author: "author",
    by: "Author",
    license: { owner: "School", terms: "Education use", expires: "2028-04-12" },
    material: {
      kind: "lesson",
      text: "Lesson material",
      alternative: "Lesson explanation",
    },
    status: "approved",
    reviewer: "other",
    grants: [],
    history: [],
  };
  changePublication(
    row,
    actor,
    {
      action: "schedule",
      release: now + 1000,
      exam: "2028-04-09",
      revision: 2,
      batch: "pair",
    },
    now,
  );
  return row;
}
test("publication batches survive restart, release once and respect inclusive UTC end dates", () => {
  const rows: Resource[] = JSON.parse(
    JSON.stringify([scheduled("A"), scheduled("B")]),
  );
  const valid = new Set(["publisher", "other"]);
  assert.equal(releaseDue(rows, now, valid), 0);
  assert.equal(releaseDue(rows, now + 1000, valid), 1);
  assert.equal(releaseDue(rows, now + 2000, valid), 0);
  for (const row of rows) {
    assert.equal(row.history.length, 2);
    assert.equal(licenseState(row.license, now), "renew soon");
    assert.ok(distributable(row, Date.parse("2028-04-12T23:59:59.999Z")));
    assert.ok(!distributable(row, Date.parse("2028-04-13T00:00Z")));
  }
  assert.throws(
    () => licenseFrom({ ...rows[0].license, expires: "2028-02-31" }, now),
    /calendar/,
  );
});
test("changed rights, missed exams and revoked roles withhold the entire scheduled batch", () => {
  for (const cause of ["publisher", "other", "expiry", "exam", "self"]) {
    const rows = [scheduled("A"), scheduled("B")];
    const valid = new Set(["publisher", "other"]);
    valid.delete(cause);
    if (cause === "expiry") rows[1].license.expires = "2028-03-31";
    if (cause === "self") rows[1].author = "other";
    releaseDue(
      rows,
      cause === "exam" ? Date.parse("2028-04-10") : now + 1000,
      valid,
    );
    assert.ok(rows.every((row) => row.status === "withdrawn" && !row.schedule));
  }
});
