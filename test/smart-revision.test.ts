import test from "node:test";
import assert from "node:assert/strict";
import { duplicateAudit } from "../lib/domain/duplicate-audit.ts";
import { smartRevision } from "../lib/domain/smart-revision.ts";
import { masteryRecoveryCycles } from "../lib/domain/mastery-cycle.ts";
import type { Data } from "../lib/domain/types.ts";

test("changed numbers, diagrams and cross-pool reuse are counted without exposing content", () => {
  const item = {
    id: "a",
    prompt: "Find 12.3% of 54",
    diagram: "<svg> <path/> </svg>",
  };
  assert.deepEqual(
    duplicateAudit({
      protected: [item],
      practice: [
        { ...item, id: "b", diagram: "<svg><path/></svg>" },
        { id: "c", prompt: "Find 2% of 80" },
      ],
      mastery: [],
      diagnostic: [],
    }),
    { exact: 1, numericVariants: 1, reusedDiagrams: 1, protectedOverlap: 2 },
  );
});
test("revision separates sibling skills, ignores repeats and waits for the delayed independent check", () => {
  const now = Date.UTC(2026, 1, 1);
  const data = {
    practices: [
      {
        id: "a",
        date: new Date(now - 1000).toISOString(),
        review: [
          {
            id: "x",
            section: "math",
            category: "Algebra",
            skill: "linear-one",
            isCorrect: true,
            guessed: true,
          },
        ],
      },
      {
        id: "b",
        date: new Date(now).toISOString(),
        review: [
          ...Array.from({ length: 5 }, (_, i) => ({
            id: "fresh" + i,
            section: "math",
            category: "Algebra",
            skill: "linear-one",
            isCorrect: true,
          })),
          ...Array(3).fill({
            id: "once",
            section: "math",
            category: "Algebra",
            skill: "linear-two",
            isCorrect: true,
          }),
        ],
      },
    ],
  } as Data;
  const cycles = masteryRecoveryCycles(data);
  const q = smartRevision(data, cycles, now + 86400000);
  assert.deepEqual(
    q.map((r) => [r.id, r.ready]),
    [
      ["linear-two", true],
      ["linear-one", false],
    ],
  );
  assert.equal(
    smartRevision(data, cycles, now + 172800000)[0].reason,
    "Independent check",
  );
});
