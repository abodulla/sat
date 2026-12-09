import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  CONCEPT_LESSONS,
  conceptLessonSkill,
  normalizeConceptData,
  updateConceptProgress,
} from "../lib/domain/concepts.ts";
import type { MathInputQuestion } from "../lib/domain/math-response.ts";
import {
  createMixedExamQuestionSets,
  gradeExamModule,
  selectAdaptiveMixedMathQuestions,
  selectAdaptiveQuestions,
  SAT_RW_MODULE_1_DOMAIN_QUOTAS,
  SAT_RW_MODULE_2_DOMAIN_QUOTAS,
  SAT_MATH_CHOICE_MODULE_1_DOMAIN_QUOTAS,
  SAT_MATH_CHOICE_MODULE_2_DOMAIN_QUOTAS,
  SAT_MATH_NUMERIC_DOMAIN_QUOTAS,
} from "../lib/domain/mock-exams.ts";
import { SAT_SKILLS } from "../lib/domain/sat-skills.ts";
import type { Question } from "../lib/domain/types.ts";

const readBank = <T>(filename: string): T[] =>
  JSON.parse(
    readFileSync(
      new URL(`../lib/content/${filename}.json`, import.meta.url),
      "utf8",
    ),
  );
const choice = readBank<Question>("sat-questions");
const numeric = readBank<MathInputQuestion>("sat-numeric");
const choiceById = new Map(choice.map((item) => [item.id, item]));
const numericById = new Map(numeric.map((item) => [item.id, item]));
const findItem = (id: string) => (choiceById.get(id) ?? numericById.get(id))!;
const tiers = ["easy", "medium", "hard"];

test("every SAT Studio skill has original choice items across all three tiers and a linked lesson", () => {
  const all = [...choice, ...numeric];
  assert.equal(new Set(all.map((item) => item.id)).size, all.length);
  assert.equal(
    new Set(
      all.map((item) => item.prompt + ("passage" in item ? item.passage : "")),
    ).size,
    all.length,
  );
  const courses = new Set(CONCEPT_LESSONS.map(conceptLessonSkill));
  for (const skill of SAT_SKILLS) {
    assert.ok(courses.has(skill.id), `Missing lesson for ${skill.label}`);
    assert.deepEqual(
      new Set(
        choice
          .filter((item) => item.skill === skill.id)
          .map((item) => item.difficulty.toLowerCase()),
      ),
      new Set(tiers),
      skill.label,
    );
  }
  for (const item of all) {
    const skill = SAT_SKILLS.find((candidate) => candidate.id === item.skill);
    assert.ok(skill && skill.domain === item.category);
    assert.equal(skill.section, "section" in item ? item.section : "math");
    assert.equal(item.rights, "original");
    assert.equal(item.source, "sat-studio-phase3");
    assert.ok(item.explanation.length >= 65);
    if ("options" in item) {
      assert.equal(new Set(item.options).size, 4);
      assert.ok(
        Number.isInteger(item.correct) && item.correct >= 0 && item.correct < 4,
      );
      if (item.section === "rw") assert.ok(item.passage.trim());
    } else assert.ok(Number.isFinite(item.answer));
  }
});

test("lesson progress can persist across the complete expanded library", () => {
  const progress = CONCEPT_LESSONS.reduce<
    ReturnType<typeof updateConceptProgress>
  >((records, lesson) => updateConceptProgress(records, lesson.id, 2), []);
  assert.deepEqual(
    normalizeConceptData({ conceptProgress: progress }).conceptProgress,
    progress,
  );
});

test("authored Math keys agree with independently recomputed answers", () => {
  // Ordered by the authored item IDs. Expressions document the independent
  // calculation, including textual/equivalent-expression responses where needed.
  const mathChoiceAnswers = [
    (31 - 7) / 4,
    (96 + 12) / 3,
    (90 + 24 - 30) / (6 + 5 - 7),
    2 * 8 - 5,
    (-4 - 8) / (5 + 3),
    20 / ((20 - 4 * 3) / 2),
    "The starting volume in liters",
    13 - 2 * ((25 - 13) / 4),
    9 + 24,
    (11 + 3) / 2,
    (207 - 18 * 9) / (14 - 9),
    3 * 2,
    Math.floor((32 - 8) / 3),
    "x > −3",
    Math.floor((86 - 4 * 12) / 7),
    "4r(2r − 3)",
    "x + 3",
    "3b⁴/a³",
    Math.sqrt(16) - 1,
    3,
    1 - 36 / 4,
    5,
    7,
    "15%",
    2 * (2 + 2) * (2 - 6),
    "(x + 7)² − 37",
    2 ** 1,
    (3 + Math.sqrt(3 ** 2 + 4 * 18)) / 2,
    2 * 4 ** 2 - 6,
    (12 * 5) / 3,
    (18 + 36) / (18 / 12 + 36 / 24),
    75 * 0.8,
    "22.5%",
    9,
    (7 * 14 - 20 + 6) / 7,
    18 + 7 * 5 - 49,
    240 * (240 / 200) - (240 + 40),
    "3/5",
    "59%",
    "The survey can support an association for the sampled population, but it does not establish that joining caused more cycling.",
    "The interval includes 50%, so the estimate alone does not establish whether a majority favors the proposal.",
    "The methods can be compared causally for the study participants, while generalizing beyond them needs separate evidence.",
    9 * 5 * 4,
    (375 * 27) / 125,
    "75°",
    14,
    (15 * 20) / 12,
    Math.sqrt(13 ** 2 - 5 ** 2),
    "15/17",
    (20 * 3) / 4,
    Math.sqrt(36),
    "4π",
    "−3/4",
    "It is twice as large.",
    "2/5",
    "35/66",
    "36%",
    "The median",
    "100 dollars",
    ((420 / 14) * 60) / 1000,
    "A computer uses a random-number generator to assign plants to receive either a new fertilizer or water alone.",
    4,
  ];
  const mathChoice = choice.filter((item) => item.section === "math");
  assert.equal(mathChoice.length, mathChoiceAnswers.length);
  for (const [index, expected] of mathChoiceAnswers.entries()) {
    const item = mathChoice[index];
    const answer = item.options[item.correct];
    const [numerator, denominator = "1"] = answer
      .replaceAll("−", "-")
      .split("/");
    assert.equal(
      typeof expected === "number"
        ? Number(numerator) / Number(denominator)
        : answer,
      expected,
      item.id,
    );
  }
  assert.deepEqual(
    numeric.map((item) => item.answer),
    [
      16 + 6 * 2.5,
      (44 - 9) / 5,
      5 - 2 * 2,
      64 - 25 * 2,
      Math.ceil((92 - 50) / 14),
      (31 + 17) / 6 + (31 - 16) / 3,
      -6 + 18,
      -11,
      Math.sqrt(144 / 9),
      7 + 4,
      6400 * (3 / 4) ** 2,
      8 + 1,
      3 * 9,
      6 ** 2 - 2,
      (1 + 2 + 4 + 6 + 7) / 5,
      (84 / 7) * 20,
      ((300 - 240) / 240) * 100,
      18 / 30,
      41 - (15 + 6 * 5) + 70 - (15 + 6 * 8),
      18 * 11,
      180 - 42,
      Math.sqrt(15 ** 2 - 9 ** 2),
      -2 + Math.sqrt(25 - 3 ** 2),
      2 * 2 * 36,
    ],
  );
});

function domainCounts(ids: readonly string[]) {
  return Object.fromEntries(
    [...new Set(ids.map((id) => findItem(id).category))].map((domain) => [
      domain,
      ids.filter((id) => findItem(id).category === domain).length,
    ]),
  );
}
const difficultySum = (ids: readonly string[]) =>
  ids.reduce(
    (total, id) =>
      total + tiers.indexOf(findItem(id).difficulty!.toLowerCase()),
    0,
  );

test("authored bank supports both adaptive routes, all quotas and mixed difficulty across seeded attempts", () => {
  for (let seed = 1; seed <= 128; seed++) {
    let state = seed;
    const random = () =>
      (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 2 ** 32;
    const [rw1, rw2, math1, math2] = createMixedExamQuestionSets(
      choice,
      numeric,
      random,
      "sat-adaptive",
    );
    assert.deepEqual([rw2, math2], [[], []]);
    assert.deepEqual(domainCounts(rw1), SAT_RW_MODULE_1_DOMAIN_QUOTAS);
    assert.deepEqual(
      domainCounts(math1.filter((id) => choiceById.has(id))),
      SAT_MATH_CHOICE_MODULE_1_DOMAIN_QUOTAS,
    );
    assert.deepEqual(
      domainCounts(math1.filter((id) => numericById.has(id))),
      SAT_MATH_NUMERIC_DOMAIN_QUOTAS,
    );
    for (const ids of [rw1, math1]) {
      assert.deepEqual(
        new Set(ids.map((id) => findItem(id).difficulty?.toLowerCase())),
        new Set(tiers),
      );
    }
    const assigned = [...rw1, ...math1];
    const foundationRw = selectAdaptiveQuestions(
      choice,
      "rw",
      assigned,
      16,
      27,
      27,
      random,
    );
    const challengeRw = selectAdaptiveQuestions(
      choice,
      "rw",
      assigned,
      17,
      27,
      27,
      random,
    );
    const foundationMath = selectAdaptiveMixedMathQuestions(
      choice,
      numeric,
      assigned,
      13,
      22,
      random,
    );
    const challengeMath = selectAdaptiveMixedMathQuestions(
      choice,
      numeric,
      assigned,
      14,
      22,
      random,
    );
    assert.ok(difficultySum(challengeRw) > difficultySum(foundationRw));
    for (const bank of [choiceById, numericById]) {
      assert.ok(
        difficultySum(challengeMath.filter((id) => bank.has(id))) >
          difficultySum(foundationMath.filter((id) => bank.has(id))),
      );
    }
    for (const [rw, math] of [
      [foundationRw, foundationMath],
      [challengeRw, challengeMath],
    ]) {
      assert.deepEqual(domainCounts(rw), SAT_RW_MODULE_2_DOMAIN_QUOTAS);
      assert.deepEqual(
        domainCounts(math.filter((id) => choiceById.has(id))),
        SAT_MATH_CHOICE_MODULE_2_DOMAIN_QUOTAS,
      );
      assert.deepEqual(
        domainCounts(math.filter((id) => numericById.has(id))),
        SAT_MATH_NUMERIC_DOMAIN_QUOTAS,
      );
      assert.equal(new Set([...assigned, ...rw, ...math]).size, 98);
    }
    const answers = Object.fromEntries(
      challengeMath.map((id) => [
        id,
        choiceById.get(id)?.correct ?? String(numericById.get(id)!.answer),
      ]),
    );
    assert.equal(
      gradeExamModule(
        choice,
        challengeMath,
        answers,
        3,
        10,
        false,
        "sat-adaptive",
        numeric,
      ).correct,
      22,
    );
  }
});
