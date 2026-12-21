import assert from "node:assert/strict";
import test from "node:test";
import {
  catalogRows,
  coverageRows,
  deliveryHolds,
  emptyReviews,
  instructorReports,
  questionIssues,
  reviewChange,
  type CatalogEntry,
} from "../lib/domain/catalog-review.ts";
import {
  duplicateAudit,
  type DuplicateMatch,
} from "../lib/domain/duplicate-audit.ts";
import { SAT_SKILLS } from "../lib/domain/sat-skills.ts";
import type { Question } from "../lib/domain/types.ts";

const skill = SAT_SKILLS.find((s) => s.id === "linear-one")!;
const base: CatalogEntry = {
  id: "question:review",
  kind: "Question",
  title: "Sample",
  version: "one",
  channel: "Practice",
  skill: skill.id,
  section: skill.section,
  difficulty: "easy",
  source: "Test",
  rights: "original",
  issues: [],
};
const admin = { id: "reviewer", role: "admin" };
const editor = { id: "another-reviewer", role: "admin" };
const teacher = { id: "reporter", role: "instructor" };
function fixture(...items: CatalogEntry[]) {
  const entries = new Map(items.map((q) => [q.id, q]));
  const log = emptyReviews();
  const change = (
    actor: typeof admin,
    action: string,
    item = base,
    extra: Record<string, unknown> = {},
  ) =>
    reviewChange(
      log,
      entries,
      actor,
      {
        revision: log.revision,
        action,
        id: item.id,
        version: item.version,
        note: "Private review evidence",
        independent: true,
        ...extra,
      },
      "2030-01-01T00:00:00Z",
      "alert",
    );
  return { entries, log, change, holds: () => deliveryHolds(entries, log) };
}

test("AD08 validates choice and numeric structure, explanation and attribution independently", () => {
  const choice: Question = {
    id: "x",
    section: "math",
    category: skill.domain,
    skill: skill.id,
    difficulty: "easy",
    passage: "",
    prompt: "Solve for x",
    options: ["1", "2", "3", "4"],
    correct: 2,
    explanation: "Use the rule.",
    source: "Test bank",
    rights: "original",
  };
  assert.deepEqual(questionIssues(choice), []);
  assert.equal(
    questionIssues({
      ...choice,
      correct: 5,
      explanation: " ",
      source: "",
      rights: undefined,
      difficulty: "other",
      section: "rw",
    }).length,
    6,
  );
  const numeric = {
    id: "n",
    category: skill.domain,
    skill: skill.id,
    difficulty: "medium",
    prompt: "Solve for x",
    answer: 2,
    explanation: "Apply the rule.",
    source: "Test bank",
    rights: "authorized",
  } as const;
  assert.deepEqual(questionIssues(numeric), []);
  assert.match(
    questionIssues({ ...numeric, answer: NaN }).join(),
    /invalid answer keys/,
  );
  const bad = { ...base, issues: ["invalid key"] };
  assert.throws(() => fixture(bad).change(admin, "endorsed"), /structural/);
});

test("AD08/AD09 approval requires independent rights work and is bound to one immutable edition", () => {
  for (const kind of ["Question", "Lesson", "Vocabulary", "Video"] as const) {
    const item = { ...base, kind };
    const f = fixture(item);
    for (const role of ["student", "instructor", "center", "parent"])
      assert.throws(
        () => f.change({ id: role, role }, "endorsed"),
        /unavailable/,
      );
    assert.throws(() => f.change(admin, "approved"), /another administrator/);
    assert.throws(
      () => f.change(admin, "endorsed", item, { independent: false }),
      /Confirm independent/,
    );
    assert.throws(
      () => f.change(admin, "rejected", item, { note: "" }),
      /feedback/,
    );
    f.change(admin, "rejected");
    assert.ok(f.holds().has(item.id));
    assert.throws(
      () => f.change(admin, "returned", item, { revision: 0 }),
      /changed/,
    );
    f.change(admin, "endorsed");
    assert.ok(f.holds().has(item.id));
    assert.throws(() => f.change(admin, "approved"), /another administrator/);
    f.change(editor, "approved");
    assert.equal(f.holds().size, 0);
    f.entries.set(item.id, { ...item, version: "two" });
    assert.ok(f.holds().has(item.id));
    assert.throws(() => f.change(editor, "rejected"), /changed/);
    assert.equal(f.log.decisions.length, 3);
  }
});

test("AD10 protected exam holds follow member decisions and survive partial re-review", () => {
  const protectedItem = { ...base, channel: "Protected" } as const;
  const form: CatalogEntry = {
    ...protectedItem,
    kind: "Exam",
    id: "exam:set",
    members: [base.id],
  };
  const f = fixture(protectedItem, form);
  assert.throws(
    () => f.change(admin, "endorsed", form),
    /individual questions/,
  );
  f.change(admin, "endorsed");
  f.change(editor, "approved");
  f.change(admin, "endorsed", form);
  f.change(editor, "approved", form);
  assert.equal(f.holds().size, 0);
  f.change(editor, "returned");
  assert.ok(f.holds().has(form.id));
  assert.throws(
    () => f.change(teacher, "report", base, { concern: "Diagram" }),
    /unavailable/,
  );
});

test("T15 investigation prevents duplicate alerts, skips, self-decisions and leakage", () => {
  const f = fixture(base);
  const send = () =>
    f.change(teacher, "report", base, {
      concern: "Incorrect key",
      note: "Check calculation",
    });
  send();
  assert.throws(send, /already on file/);
  assert.throws(() => f.change(admin, "endorsed"), /open alerts/);
  const step = (action: string, actor = admin) =>
    f.change(actor, action, base, { ref: "alert" });
  assert.throws(() => step("upheld"), /stage/);
  assert.throws(
    () => step("investigating", { ...teacher, role: "admin" }),
    /independent reviewer/,
  );
  step("investigating");
  step("upheld");
  assert.ok(f.holds().has(base.id));
  assert.throws(() => step("dismissed"), /stage/);
  assert.deepEqual(instructorReports(f.log.alerts, "other"), []);
  const visible = instructorReports(f.log.alerts, teacher.id);
  assert.doesNotMatch(
    JSON.stringify(visible),
    /Private review evidence|reviewer|reporter/,
  );
  assert.deepEqual(
    visible[0].timeline.map((t) => t.stage),
    ["submitted", "investigating", "upheld"],
  );
});

test("X07 exact, numeric and diagram matches expose references only and preserve human decisions", () => {
  const a = {
    id: "a",
    prompt: "Estimate 1.5% of 100",
    diagram: "<svg> <path/> </svg>",
  };
  const matches: DuplicateMatch[] = [];
  duplicateAudit(
    {
      protected: [a],
      diagnostic: [],
      mastery: [],
      practice: [
        { ...a, id: "b", diagram: "<svg><path/></svg>" },
        { id: "c", prompt: "Estimate 2% of 150" },
      ],
    },
    (m) => matches.push(m),
  );
  assert.deepEqual(
    matches.map((m) => m.type),
    ["Reused diagram", "Identical text", "Changed numbers"],
  );
  assert.doesNotMatch(JSON.stringify(matches), /svg|Estimate/);
  const duplicate = { ...base, id: "q2" };
  const pair: CatalogEntry = {
    ...base,
    id: "pair",
    kind: "Comparison",
    channel: "Comparison",
    pair: [base.id, "q2"],
  };
  const f = fixture(base, duplicate, pair);
  f.change(admin, "distinct", pair);
  assert.equal(f.holds().size, 0);
  f.change(admin, "duplicate", pair);
  assert.deepEqual([...f.holds()], ["q2"]);
  assert.deepEqual(
    f.log.decisions.map((d) => d.action),
    ["distinct", "duplicate", "returned"],
  );
});

test("X09 coverage partitions current items, retains empty cells and excludes archives", () => {
  const f = fixture(
    base,
    { ...base, id: "awaiting" },
    { ...base, id: "exam", channel: "Protected" },
    { ...base, id: "old", channel: "Archived" },
    { ...base, id: "hold" },
  );
  f.change(admin, "endorsed");
  f.change(editor, "approved");
  f.change(admin, "rejected", f.entries.get("hold"));
  const cells = coverageRows(catalogRows(f.entries, f.log));
  assert.equal(cells.length, SAT_SKILLS.length * 3);
  const row = cells.find((c) => c.total)!;
  assert.deepEqual(
    [row.available, row.approved, row.restricted, row.total],
    [1, 1, 2, 4],
  );
  assert.equal(cells.filter((c) => !c.total).length, cells.length - 1);
});

test("AD09 new library editions require approval even without previous decisions", () => {
  for (const kind of ["Lesson", "Vocabulary", "Video"] as const) {
    const item = {
      ...base,
      channel: "Library" as const,
      kind,
      id: kind + ":new",
    };
    const f = fixture(item);
    assert.ok(f.holds().has(item.id));
    assert.ok(catalogRows(f.entries, f.log)[0].blocked);
    f.change(admin, "endorsed", item);
    assert.ok(f.holds().has(item.id));
    f.change(editor, "approved", item);
    assert.equal(f.holds().size, 0);
    const original = { ...item, installed: true };
    const existing = fixture(original);
    assert.equal(existing.holds().size, 0);
    assert.equal(
      catalogRows(existing.entries, existing.log)[0].status,
      "pending",
    );
    existing.change(admin, "returned", original);
    assert.ok(existing.holds().has(item.id));
  }
});
