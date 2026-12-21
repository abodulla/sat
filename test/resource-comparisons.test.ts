import assert from "node:assert/strict";
import test from "node:test";
import {
  resourceMatches,
  comparisonKey,
} from "../lib/domain/resource-comparisons.ts";
import { changePublication, type Resource } from "../lib/domain/resources.ts";
const now = Date.UTC(2028, 1, 2);
const reviewer = { id: "campus", role: "center" };
const approve = {
  action: "approve",
  revision: 0,
  confirmed: true,
  note: "This variation models a different context.",
};
const question = (
  id: string,
  prompt: string,
  institution = "campus",
): Resource => ({
  id,
  series: id,
  revision: 0,
  version: 1,
  institution,
  title: id,
  collection: "Plane geometry",
  author: "teacher",
  by: "Teacher",
  source: "Original drawing",
  status: "submitted",
  grants: [],
  history: [],
  license: { owner: "Teacher", terms: "School use", expires: "2030-10-15" },
  material: {
    kind: "question",
    question: {
      id,
      version: 1,
      createdAt: "2028-01-01",
      updatedAt: "2028-01-01",
      status: "published",
      rights: "original",
      exam: "sat",
      section: "math",
      category: "Algebra",
      difficulty: "Easy",
      passage: "",
      prompt,
      options: ["0", "1", "2", "3"],
      correct: 1,
      explanation: "Read the line.",
      tags: [],
      diagram: {
        points: [
          [0, 0],
          [50, 50],
        ],
        alt: "A straight line.",
      },
    },
  },
});
test("X07 version comparisons detect changed numbers, exact reuse and reversed paths within an authorized collection", () => {
  const current = question("original", "Estimate 3.25% of 100.");
  const matching = question("related", "Estimate 6% of 50.");
  if (matching.material.kind === "question")
    matching.material.question.diagram = {
      points: [
        [50, 50],
        [0, 0],
      ],
      alt: "Separate text.",
    };
  const older = {
    ...question("prior", "Estimate 3.25% of 100."),
    series: current.series,
  };
  const exact = question("exact", "Estimate 3.25% of 100.");
  const outside = question("other", "Estimate 3.25% of 100.", "another");
  const rows = [older, matching, current, exact, outside];
  const matches = resourceMatches(current, rows);
  assert.deepEqual(
    matches.map((m) => m.types.toSorted()),
    [
      ["Changed numbers", "Reused diagram"],
      ["Identical text", "Reused diagram"],
    ],
  );
  assert.equal(comparisonKey(matches), "exact,related");
  assert.throws(
    () => changePublication(current, reviewer, approve, now, rows),
    /Compare/,
  );
  assert.throws(
    () =>
      changePublication(
        current,
        reviewer,
        { ...approve, comparison: "related" },
        now,
        rows,
      ),
    /Compare/,
  );
  assert.equal(current.status, "submitted");
  changePublication(
    current,
    reviewer,
    { ...approve, comparison: comparisonKey(matches) },
    now,
    rows,
  );
  assert.equal(current.status, "approved");
  assert.deepEqual(current.history.at(-1)?.compared, ["related", "exact"]);
});
test("X07 another pending submission invalidates comparison approval and a return records both references", () => {
  const current = question("q1", "Read the graph");
  const rows = [current, question("q2", "Read the graph")];
  const stale = {
    ...approve,
    comparison: comparisonKey(resourceMatches(current, rows)),
  };
  rows.push(question("q3", "Read the graph"));
  assert.throws(
    () => changePublication(current, reviewer, stale, now, rows),
    /Compare/,
  );
  changePublication(
    current,
    reviewer,
    { ...approve, action: "return", note: "Provide a new diagram." },
    now,
    rows,
  );
  assert.equal(current.status, "returned");
  assert.deepEqual(current.history.at(-1)?.compared, ["q2", "q3"]);
});
