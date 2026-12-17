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
import {betaContentTargets} from "../lib/domain/beta-content.ts";
import {reviewSkill} from "../lib/domain/review-skill.ts";
const supplemental=read<Question>("content/practice-skills");
const diagnostics=read<Question>("content/diagnostic-skills");
const mastery=read<Question>("content/mastery-skills");
const bank = [
  ...supplemental,...diagnostics,...mastery,
  ...read<Question>("questions"),
  ...read<Question>("content/sat-questions"),
  ...read<MathInputQuestion>("content/sat-numeric"),
  ...satExamMathInputQuestions,
  ...choices,
  ...numeric,
];

test("all practice, legacy and protected pools have distinct IDs and complete material", () => {
  const report = summarizeContentGovernance(bank);
  assert.equal(report.totalQuestions, 735);
  assert.equal(report.rights.reviewRequired,144);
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
    23 + (9 - 6) * 3,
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

test("ten operational coverage measures, isolated pools and compatibility of historic skill mappings",()=>{
 const practice=[...read<Question>("content/sat-questions"),...supplemental];
 const targets=betaContentTargets(practice,diagnostics,mastery,choices,numeric);
 assert.equal(targets.length,10);
 assert.deepEqual(targets.filter(t=>!t.met),[]);
 for(const item of [...practice,...diagnostics,...mastery,...choices]){
   assert.equal(reviewSkill({...item,skill:undefined}),item.skill,item.id);
   assert.equal(item.rights,"original");
   assert.ok(item.options[item.correct]&&item.explanation.length>=25,item.id);
   const comparable=item.options.map(option=>{
     const frac=option.match(/^(\d+)\/(\d+)$/);
     return frac?Number(frac[1])/Number(frac[2]):option.normalize("NFKC").toLowerCase().trim();
   });
   assert.equal(new Set(comparable).size,4,item.id);
 }
});

test("recalculate every supplemental math key from the printed givens and check the reserved items", () => {
  // Solve the printed problem independently of its explanation or answer order.
  const solve: Record<string, (givens: number[], text: string) => string | number> = {
    "linear-one": ([fee, rate, cost]) => (cost - fee) / rate,
    "linear-two": ([a, b, total, x]) => (total - a * x) / b,
    "linear-functions": ([x1, y1, x2, y2, x]) => y1 + (x - x1) * (y2 - y1) / (x2 - x1),
    "linear-systems": ([sum, difference]) => (sum + difference) / 2,
    "linear-inequalities": ([a, b, bound]) => Math.ceil((bound - b) / a) - 1,
    "equivalent-expressions": ([a, b, c]) => a * c + b,
    "nonlinear-equations": ([sum, product]) => (sum - Math.sqrt(sum ** 2 - 4 * product)) / 2,
    "nonlinear-functions": ([a, h, k, x]) => a * (x - h) ** 2 + k,
    "ratios-rates": ([count, duration, time]) => count / duration * time,
    percentages: ([count, percent]) => count * percent / 100,
    "one-variable-data": ([n, mean, reduced]) => n * mean - (n - 1) * reduced,
    "two-variable-data": ([m, b, x, actual]) => actual - (m * x + b),
    probability: ([, seniors, chess]) => chess + "/" + seniors,
    "inference-margin": ([estimate, margin]) => estimate + margin,
    "statistical-claims": (_, text) => "All " + text.match(/sample of \d+ (.+?) in a county/)?.[1] + " in the county",
    "area-volume": ([a, b, c]) => a * b * c / 2,
    "lines-angles-triangles": ([a, b]) => 180 - (180 - a - b),
    "right-triangles-trig": ([a, b]) => Math.sqrt(a ** 2 + b ** 2),
    circles: ([circumference, degrees]) => circumference * degrees / 360,
  };
  // The third and fifth exercises use different representations of each skill.
  const transfer: Record<string, (string | number)[]> = {
    "linear-one": [8 / 2, (510 - 174) / 24],
    "linear-two": ["2x + y = 1", "3a + 2s = 110"],
    "linear-functions": [6 - 3 / 1.5, "$" + (940 + 2 * (940 - 700) / 3).toLocaleString("en-US")],
    "linear-systems": [-4 * 9 / 6, (71 - 3 * 12) / (8 - 3)],
    "linear-inequalities": [5 + 3 * 2 - 1, Math.floor((950 - 320) / 45)],
    "equivalent-expressions": ["x¹⁰", "x + 2"],
    "nonlinear-equations": [12 ** 2 / 4, (Math.sqrt(16 + 4 * 96) - 4) / 2],
    "nonlinear-functions": [12 / Math.sqrt(108 / 12), 4],
    "ratios-rates": [1200 / (450 / 5 / 3 * 5), 14 * 15 / 4],
    percentages: [25 * 100 / 125 + "%", (840 - 714) * 100 / 840 + "%"],
    "one-variable-data": [(8 * 74 + 12 * 84) / 20, "Standard deviation"],
    "two-variable-data": [4.2 + 1.6 * 9 - 2, "Predicted initial depth"],
    probability: ["7/20", "1/4"],
    "inference-margin": [0.46, 4 * 2 + " minutes"],
    "statistical-claims": ["Comparing plan effects for the volunteers", "Self-selection of respondents"],
    "area-volume": ["27/8", 2 * 126 / 18],
    "lines-angles-triangles": [180 * 8 / 15 + "°", 180 - 117 + "°"],
    "right-triangles-trig": ["12/13", 39 * 5 / 13],
    circles: [Math.sqrt(11 + 4 ** 2 + 3 ** 2), 36 * 360 / 144 + "°"],
  };
  const reserved: Record<string, (string | number)[]> = {
    "linear-one": [4 * 11 - 5, 19 + 7],
    "linear-two": ["2x + y = 6", "−10"],
    "linear-functions": ["Percentage points lost each hour", 9 + 4 * 2],
    "linear-systems": [14 / 2, "$" + (19 - 13) / 2],
    "linear-inequalities": [Math.ceil((95 - 33) / 8), "x ≤ −5"],
    "equivalent-expressions": ["(5x − 9)(5x + 9)", "2a⁵"],
    "nonlinear-equations": [(1 + Math.sqrt(49)) / 2, Math.sqrt((103 - 5) / 2)],
    "nonlinear-functions": ["12 · 3ᵈ", 17],
    "ratios-rates": [1.75 * 3600 / 1000, 640 * 3 / 10],
    percentages: [120 * 80 / 100 + "%", "$" + 54 / 0.9],
    "one-variable-data": [(2 + 3 * 5 + 5 * 3) / 10, "Median"],
    "two-variable-data": ["Strong positive association", "A decrease of $" + 2 * 35],
    probability: ["3/28", "1/2"],
    "inference-margin": [(85 - 71) / 2, "Increasing the random sample size"],
    "statistical-claims": ["Random assignment to treatments", "Other factors may affect both reading and scores."],
    "area-volume": [27 * 49 / 9, 3 ** 2 * 11 + "π"],
    "lines-angles-triangles": [(180 - 34) / 2 + "°", (12 + 18) / (7 - 4)],
    "right-triangles-trig": [0.72, "9/40"],
    circles: ["90°", Math.sqrt(121)],
  };
  const math = [...supplemental, ...diagnostics, ...mastery].filter(q => q.section === "math" && q.source!=="sat-studio-transfer").concat(read<Question>("content/archived-skills"));
  assert.equal(math.length, 201);
  for (const q of math) {
    const values = (q.prompt.match(/\d+/g) ?? []).map(Number);
    const check = q.id.match(/^mastery-.*-0([67])$/);
    const variant = q.id.match(/^mastery-.*-0([35])$/);
    const expected = check ? reserved[q.skill!][Number(check[1]) - 6] :
      variant ? transfer[q.skill!][variant[1] === "3" ? 0 : 1] : solve[q.skill!](values, q.prompt);
    assert.equal(q.options[q.correct], String(expected).replace(/^-/, "−"), q.id);
  }
});
