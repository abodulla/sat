import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  satExamMathInputQuestions,
  type MathInputQuestion,
} from "../lib/domain/math-response.ts";
import { CONCEPT_LESSONS } from "../lib/domain/concepts.ts";
import { SAT_SKILLS } from "../lib/domain/sat-skills.ts";
import { addStarterVocabulary } from "../lib/domain/vocabulary.ts";
import { summarizeContentGovernance } from "../lib/domain/content-governance.ts";
import type { Question } from "../lib/domain/types.ts";
const read = <T>(name: string): T[] =>
  JSON.parse(readFileSync("lib/" + name + ".json", "utf8"));
const choices = read<Question>("content/exam-choices");
const numeric = read<MathInputQuestion>("content/exam-numeric");
const bank = [
  ...read<Question>("questions"),
  ...read<Question>("content/sat-questions"),
  ...read<MathInputQuestion>("content/sat-numeric"),
  ...satExamMathInputQuestions,
  ...choices,
  ...numeric,
];

test("all practice, legacy and protected pools have distinct IDs and complete material", () => {
  const report = summarizeContentGovernance(bank);
  assert.equal(report.totalQuestions, 432);
  assert.ok(
    Object.values(report.integrity).every((count) => count === 0),
    JSON.stringify(report.integrity),
  );
  const seen = new Set<string>();
  function unique(text: string) {
    const stem = text
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\s’'"“”.,?!]/g, "");
    assert.ok(!seen.has(stem), text);
    seen.add(stem);
  }
  for (const q of bank) unique(("passage" in q ? q.passage : "") + q.prompt);
  for (const q of [...choices, ...numeric]) {
    assert.ok(
      SAT_SKILLS.some((s) => s.id === q.skill && s.domain === q.category),
    );
    assert.equal(q.rights, "original");
    if ("section" in q && q.section === "rw") assert.ok(q.passage.trim());
  }
  for (const lesson of CONCEPT_LESSONS) {
    assert.ok(
      [lesson.title, lesson.summary, lesson.rule, lesson.example].every((v) =>
        v.trim(),
      ),
    );
    for (const check of lesson.checks) {
      unique(check.prompt);
      assert.ok(check.options[check.correct] && check.explanation.trim());
      assert.equal(new Set(check.options).size, 4);
    }
  }
  const vocabulary = addStarterVocabulary([]);
  assert.equal(
    new Set(vocabulary.map((v) => v.term.toLowerCase())).size,
    vocabulary.length,
  );
  assert.ok(
    vocabulary.every((card) => card.definition.trim() && card.example.trim()),
  );
});

test("protected math keys agree with separate solutions", () => {
  const solutions = [
    (52 + 11) / 7,
    2 * (24 - 15),
    12 / 4,
    19 - 2 * 4,
    7 - 4,
    6 / 2,
    "72 − 5t",
    23 + 3 * 3,
    6 / 1.5,
    (17 + 4) / 3,
    (905 - 8 * 85) / 5,
    -9 / 3,
    2,
    Math.floor((76 - 17) / 6),
    "x ≤ −2",
    "x² + 5x − 14",
    "2x + 10",
    9 ** 2 - 2 * 14,
    "7x³",
    2 * 3 * 4,
    11,
    0,
    5 - 1,
    3 ** 2 - 2,
    7 ** 2,
    8,
    "6%",
    2 * 3 * -3,
    3 ** 5,
    0.512,
    42 / 3.5,
    "$80",
    8,
    16 - 19,
    "3/5",
    "48%",
    "Breakfast and reported focus are associated at this school.",
    (12 * 50 ** 2) / 10000,
    3 * 5 * 7,
    4 ** 2 * 9,
    "68°",
    192 * (3 / 8) ** 2,
    "8/17",
    "12/13",
    Math.sqrt(81),
    (360 * 5) / 18,
  ];
  assert.deepEqual(
    choices
      .filter((q) => q.section === "math")
      .map((q) => q.options[q.correct]),
    solutions.map((value) => String(value).replace(/^-/, "−")),
  );
  assert.deepEqual(
    numeric.map((q) => q.answer),
    [
      (112 - 13) / 9,
      (17 + 8) / 5,
      20 / 8,
      5 * 4,
      17 - 4 * 3,
      13,
      Math.sqrt(243 / 3),
      12 / 3,
      13 * 8,
      -2 * 6,
      (147 / 7 + 7) / 2,
      -(3 ** 2),
      260 * 0.35,
      (12 * 5) / 8,
      5 / 14,
      5 * 18 - 4 * 15,
      (78 * 2) / 12,
      (180 - 46) / 2,
      Math.sqrt(24 + 16 + 9),
      (7 * 24) / 2,
    ],
  );
});

test("historic Math keys remain correct for interrupted exams and saved reviews", () => {
  const legacy = read<Question>("questions").filter(
    (q) => q.section === "math",
  );
  const expected = [
    (25 - 7) / 3,
    -3,
    (13 + 5) / 2,
    "2 and 4",
    5,
    2 * 3 ** 2,
    "$60",
    (4 + 7 + 7 + 10 + 12) / 5,
    (150 * 10) / 6,
    11 * 4,
    Math.hypot(5, 12),
    "12π",
    (33 - 9) / 4,
    "y = (3x - 12)/2",
    (13 - 5) / (6 - 2),
    3 * 2,
    35 / 7,
    (5 + 1) / 2,
    2 * 4 ** 2 - 3,
    8 / 2,
    (12 - 4 ** 2) / 4,
    "x⁷",
    "$45",
    "8/25",
    6,
    ((200 * 0.3 + 50) * 100) / 250 + "%",
    18 / 2,
    9 * 4,
    Math.hypot(5, 12),
    "12π",
    (3 * 180) / (1 + 2 + 3) + "°",
    Math.hypot(3, 4),
    ...Array.from(
      { length: 10 },
      (_, i) =>
        ([6, 15, 26, 39, 54, 71, 90, 111, 134, 159][i] + 6 - i) / (i + 3),
    ),
    ...Array.from(
      { length: 8 },
      (_, i) => (i + 3 + (3 - i)) ** 2 + 2 * (i + 1),
    ),
    ...Array.from(
      { length: 8 },
      (_, i) => ((80 + 20 * i) * [8, 7, 9][i % 3]) / 10,
    ),
  ];
  assert.deepEqual(
    legacy.map((q) => q.options[q.correct].replace(/−/g, "-")),
    expected.map(String),
  );
  assert.deepEqual(
    satExamMathInputQuestions.map((q) => q.answer),
    [
      (34 - 7) / 3,
      4 ** 2 - 5 * 4 + 6,
      (18 * 100) / 30,
      84 / 7,
      (10 - 4) / (3 - 1),
      Math.sqrt(49),
      (4 + 6 + 8 + 10 + 12) / 5,
      Math.hypot(6, 8),
      11 / 2 + 3,
      3 / 12,
      -5,
      2 * 5,
      (5 + 6) / (5 - 3),
      (7 - Math.sqrt(49 - 24)) / 4,
      1 + Math.log2(64) / 2,
      (5 * 12 + 3 * 18) / 8,
      3 + Math.sqrt(2 + 7),
      10 ** 2 / 2,
      (4 * 3) / (10 * 9),
      (2 + Math.sqrt(4 + 96)) / 6,
      (20 + 16) / 9,
      (2 * 99) / (8 + 14),
      2 + Math.sqrt(49),
      10 ** 2 / 4,
    ],
  );
});
