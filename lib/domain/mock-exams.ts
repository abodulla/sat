import { MINI_SIZE } from "./exam-types.ts";
import { reviewSkill } from "./review-skill.ts";
import type { Question, ReviewItem } from "./types.ts";
import { parseMathResponse, type MathInputQuestion } from "./math-response.ts";
import type {
  ActiveMockExam,
  MockExamResult,
  MockExamModuleResult,
  ExamFormat,
  MiniExamFormat,
  PublishedSatAttempt,
} from "./exam-types.ts";
import { isSatFormModuleIndex, normalizePublishedSatAttempt } from "./published-sat-forms.ts";

export const MOCK_EXAM_MODULES = [
  {
    title: "Reading & Writing · Module 1",
    section: "rw",
    count: 8,
    durationSeconds: 600,
  },
  {
    title: "Reading & Writing · Module 2",
    section: "rw",
    count: 8,
    durationSeconds: 600,
  },
  { title: "Math · Module 1", section: "math", count: 8, durationSeconds: 720 },
  { title: "Math · Module 2", section: "math", count: 8, durationSeconds: 720 },
] as const;

/** SAT-length multiple-choice practice selection; it is not an official SAT score or routing model. */
export const SAT_PRACTICE_MODULES = [
  { title: "Reading & Writing · Module 1", section: "rw", count: 27, durationSeconds: 32 * 60 },
  { title: "Reading & Writing · Module 2", section: "rw", count: 27, durationSeconds: 32 * 60 },
  { title: "Math · Module 1", section: "math", count: 22, durationSeconds: 35 * 60 },
  { title: "Math · Module 2", section: "math", count: 22, durationSeconds: 35 * 60 },
] as const;

/** The SAT-style 10-minute rest occurs after the second Reading & Writing module. */
export const SAT_BREAK_SECONDS = 10 * 60;

/** Only newly started SAT-length sessions opt into the rest; saved legacy sessions are unchanged. */
export function scheduledSatBreak(
  format: ExamFormat,
  breakEnabled: boolean,
  finishedModuleIndex: number,
  now: number,
): string | null {
  return (format === "sat-practice" || format === "sat-adaptive") && breakEnabled && finishedModuleIndex === 1
    ? new Date(now + SAT_BREAK_SECONDS * 1000).toISOString()
    : null;
}

export function breakCanResume(breakUntil: string, now = Date.now()) {
  return Number.isFinite(Date.parse(breakUntil)) && now >= Date.parse(breakUntil);
}

export function isMiniExam(format: unknown): format is MiniExamFormat {
  return format === "mini-rw" || format === "mini-math";
}

export const MINI_EXAM_MODULES = {
  "mini-rw": { title: "Reading & Writing · Mini exam", section: "rw", count: MINI_SIZE, durationSeconds: 420 },
  "mini-math": { title: "Math · Mini exam", section: "math", count: MINI_SIZE, durationSeconds: 420 },
} as const;

export function examModules(format: ExamFormat = "compact", standaloneModule?: number, section?:"rw"|"math") {
  if(section!==undefined){
    if(format!=="sat-practice" || standaloneModule!==undefined || !["rw","math"].includes(section))throw Error("Invalid SAT section.");
    return SAT_PRACTICE_MODULES.filter(m=>m.section===section);
  }
  if(standaloneModule!==undefined){
    if(format!=="sat-practice"||!isSatFormModuleIndex(standaloneModule))throw Error("Invalid standalone SAT module.");
    return [SAT_PRACTICE_MODULES[standaloneModule]];
  }
  if (isMiniExam(format)) return [MINI_EXAM_MODULES[format]];
  return format === "sat-practice" || format === "sat-adaptive" ? SAT_PRACTICE_MODULES : MOCK_EXAM_MODULES;
}

/** Select once on the server; modules never repeat a question within an attempt. */
export function createExamQuestionSets(
  bank: Question[],
  random = Math.random,
  format: ExamFormat = "compact",
): string[][] {
  if (isMiniExam(format)) throw Error("Mini exams require a personalized practice set.");
  const pools = {
    rw: bank.filter((q) => q.section === "rw"),
    math: bank.filter((q) => q.section === "math"),
  };
  for (const pool of Object.values(pools))
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
  const offsets = { rw: 0, math: 0 };

  return examModules(format).map((module, index) => {

    const selected = pools[module.section].slice(
      offsets[module.section],
      offsets[module.section] + module.count,
    );
    if (selected.length !== module.count)
      throw Error("The question bank is too small for this mock exam.");
    offsets[module.section] += module.count;
    return (format === "adaptive-practice" || format === "sat-adaptive") && (index === 1 || index === 3)
      ? [] // Chosen only after module 1 of this section is graded.
      : selected.map((q) => q.id);
  });
}

export {
  SAT_RW_MODULE_1_DOMAIN_QUOTAS,
  SAT_RW_MODULE_2_DOMAIN_QUOTAS,
  SAT_MATH_CHOICE_MODULE_1_DOMAIN_QUOTAS,
  SAT_MATH_CHOICE_MODULE_2_DOMAIN_QUOTAS,
  SAT_MATH_NUMERIC_DOMAIN_QUOTAS,
} from "./sat-domain-blueprint.ts";
import {
  SAT_RW_MODULE_1_DOMAIN_QUOTAS,
  SAT_RW_MODULE_2_DOMAIN_QUOTAS,
  SAT_MATH_CHOICE_MODULE_1_DOMAIN_QUOTAS,
  SAT_MATH_CHOICE_MODULE_2_DOMAIN_QUOTAS,
  SAT_MATH_NUMERIC_DOMAIN_QUOTAS,
} from "./sat-domain-blueprint.ts";

type DomainQuotas = Readonly<Record<string, number>>;

function shuffleByRandom<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

function selectByDomainQuotas<T extends { id: string; category: string; difficulty?: string }>(
  bank: readonly T[],
  quotas: DomainQuotas,
  alreadyAssigned: readonly string[],
  random: () => number,
  mixDifficulties = false,
): string[] {
  const excluded = new Set(alreadyAssigned);
  const selected: string[] = [];
  for (const [category, count] of Object.entries(quotas)) {
    const pool = shuffleByRandom(
      bank.filter((item) => item.category === category && !excluded.has(item.id)),
      random,
    );
    if (pool.length < count)
      throw Error(`Not enough questions in ${category} for a domain-balanced SAT module.`);
    if (mixDifficulties) {
      // Take a representative easy/medium/hard mix while leaving both ends
      // of the difficulty range available for the second module.
      const initial = [2, 1, 3].flatMap(rank =>
        pool.filter(item => difficultyRank(item.difficulty) === rank)
          .slice(0, Math.floor(count / 3)),
      );
      const used = new Set(initial.map(item => item.id));
      const remaining = pool.filter(item => !used.has(item.id))
        .sort((a, b) => Math.abs(difficultyRank(a.difficulty) - 2) -
          Math.abs(difficultyRank(b.difficulty) - 2));
      selected.push(...[...initial, ...remaining].slice(0, count).map(item => item.id));
    } else {
      selected.push(...pool.slice(0, count).map(item => item.id));
    }
  }
  if (new Set(selected).size !== selected.length)
    throw Error("A domain-balanced module contains duplicate questions.");
  return shuffleByRandom(selected, random);
}

/**
 * Reserve enough non-hard numeric items for a foundation route and enough
 * hard items for a challenge route after Math Module 1. Without this balanced
 * first-module selection, random sampling can consume the only easy items in
 * a domain before the adaptive route is chosen.
 */
function selectInitialAdaptiveNumericQuestions(
  bank: readonly MathInputQuestion[],
  quotas: DomainQuotas,
  random: () => number,
): string[] {
  const selected: string[] = [];
  let remainingChallengeItems = 0;
  for (const [category, count] of Object.entries(quotas)) {
    const pool = shuffleByRandom(
      bank.filter((item) => item.category === category),
      random,
    );
    const foundationPool = pool
      .filter((item) => difficultyRank(item.difficulty) < 3)
      .sort((a, b) => difficultyRank(a.difficulty) - difficultyRank(b.difficulty));
    const challengePool = pool.filter((item) => difficultyRank(item.difficulty) === 3);
    const hardToUse = Math.max(1, 2 * count - foundationPool.length);
    const foundationToUse = count - hardToUse;
    if (
      hardToUse > challengePool.length ||
      foundationToUse < 0 ||
      foundationPool.length - foundationToUse < count
    ) {
      throw Error(
        `The adaptive numeric bank cannot preserve both foundation and challenge routes for ${category}.`,
      );
    }
    remainingChallengeItems += challengePool.length - hardToUse;
    selected.push(
      ...shuffleByRandom(challengePool, random)
        .slice(0, hardToUse)
        .map((item) => item.id),
      ...shuffleByRandom(foundationPool, random)
        .slice(0, foundationToUse)
        .map((item) => item.id),
    );
  }
  if (remainingChallengeItems < 1)
    throw Error("The adaptive numeric bank cannot preserve a challenge route after Math Module 1.");
  if (new Set(selected).size !== selected.length)
    throw Error("The initial adaptive numeric module contains duplicate questions.");
  return shuffleByRandom(selected, random);
}

export const NUMERIC_MATH_PER_MODULE = 6;
export const CHOICE_MATH_PER_MODULE = 16;
const numericPositions = new Set([3, 7, 11, 15, 19, 21]);

export function mixMathItems(choices: string[], numeric: string[]): string[] {
  if (choices.length !== 16 || numeric.length !== 6 ||
      new Set([...choices, ...numeric]).size !== 22)
    throw Error("Math modules require 16 distinct choice and six numeric questions.");
  const result: string[] = [];
  let c = 0, n = 0;
  for (let i = 0; i < 22; i++)
    result.push(numericPositions.has(i) ? numeric[n++] : choices[c++]);
  return result;
}

/** Only newly started SAT-length sessions use domain-balanced mixed question sets. */
export function createMixedExamQuestionSets(
  bank: Question[], numericBank: readonly MathInputQuestion[],
  random = Math.random,
  format: "sat-practice" | "sat-adaptive" = "sat-practice",
): string[][] {
  const ids = numericBank.map((question) => question.id);
  if (ids.length < 12) throw Error("Not enough available numeric Math questions.");
  if (new Set(ids).size !== ids.length ||
      ids.some((id) => bank.some((question) => question.id === id)))
    throw Error("Math item IDs must be unique.");

  const rwPool = bank.filter((question) => question.section === "rw");
  const mathPool = bank.filter((question) => question.section === "math");
  const adaptive = format === "sat-adaptive";
  const rw1 = selectByDomainQuotas(rwPool, SAT_RW_MODULE_1_DOMAIN_QUOTAS, [], random, adaptive);
  const mathChoice1 = selectByDomainQuotas(
    mathPool, SAT_MATH_CHOICE_MODULE_1_DOMAIN_QUOTAS, [], random, adaptive,
  );
  const mathNumeric1 = format === "sat-adaptive"
    ? selectInitialAdaptiveNumericQuestions(
        numericBank, SAT_MATH_NUMERIC_DOMAIN_QUOTAS, random,
      )
    : selectByDomainQuotas(
        numericBank, SAT_MATH_NUMERIC_DOMAIN_QUOTAS, [], random,
      );

  if (format === "sat-adaptive")
    return [rw1, [], mixMathItems(mathChoice1, mathNumeric1), []];

  const rw2 = selectByDomainQuotas(
    rwPool, SAT_RW_MODULE_2_DOMAIN_QUOTAS, rw1, random,
  );
  const mathChoice2 = selectByDomainQuotas(
    mathPool, SAT_MATH_CHOICE_MODULE_2_DOMAIN_QUOTAS, mathChoice1, random,
  );
  const mathNumeric2 = selectByDomainQuotas(
    numericBank, SAT_MATH_NUMERIC_DOMAIN_QUOTAS, mathNumeric1, random,
  );
  return [
    rw1,
    rw2,
    mixMathItems(mathChoice1, mathNumeric1),
    mixMathItems(mathChoice2, mathNumeric2),
  ];
}

/**
 * This is a transparent educational difficulty route, not the College Board
 * scoring or module-routing algorithm.
 */
export function adaptivePracticeRoute(correct: number, total: number): "foundation" | "challenge" {
  return total > 0 && correct / total >= 0.625 ? "challenge" : "foundation";
}

function difficultyRank(value: string | undefined): number {
  return value?.toLowerCase() === "hard" ? 3 : value?.toLowerCase() === "easy" ? 1 : 2;
}

function selectAdaptiveByDomainQuotas<T extends {
  id: string; category: string; difficulty?: string;
}>(
  bank: readonly T[],
  quotas: DomainQuotas,
  alreadyAssigned: readonly string[],
  correct: number,
  total: number,
  random: () => number,
): string[] {
  const excluded = new Set(alreadyAssigned);
  const challenge = adaptivePracticeRoute(correct, total) === "challenge";
  const selected: string[] = [];
  for (const [category, count] of Object.entries(quotas)) {
    const pool = shuffleByRandom(
      bank.filter((item) => item.category === category && !excluded.has(item.id)),
      random,
    );
    pool.sort((a, b) => challenge
      ? difficultyRank(b.difficulty) - difficultyRank(a.difficulty)
      : difficultyRank(a.difficulty) - difficultyRank(b.difficulty));
    if (pool.length < count)
      throw Error(`Not enough unseen ${category} questions for the adaptive SAT module.`);
    selected.push(...pool.slice(0, count).map((item) => item.id));
  }
  if (new Set(selected).size !== selected.length)
    throw Error("An adaptive domain-balanced module contains duplicate questions.");
  return shuffleByRandom(selected, random);
}

/** Route unseen numeric Math items by difficulty, just like choice Math items.
 * Legacy numeric items without difficulty labels are treated as medium.
 * The source question bank remains unmodified; returned IDs are unique.
 */
export function selectAdaptiveNumericMathQuestions(
  numericBank: readonly MathInputQuestion[],
  alreadyAssigned: readonly string[],
  correct: number,
  total: number,
  count = NUMERIC_MATH_PER_MODULE,
  random = Math.random,
): string[] {
  if (count === NUMERIC_MATH_PER_MODULE)
    return selectAdaptiveByDomainQuotas(
      numericBank, SAT_MATH_NUMERIC_DOMAIN_QUOTAS,
      alreadyAssigned, correct, total, random,
    );
  const excluded = new Set(alreadyAssigned);
  const challenge = adaptivePracticeRoute(correct, total) === "challenge";
  const available = numericBank
    .filter(item => !excluded.has(item.id))
    .sort((a, b) =>
      (challenge
        ? difficultyRank(b.difficulty) - difficultyRank(a.difficulty)
        : difficultyRank(a.difficulty) - difficultyRank(b.difficulty)) ||
      a.id.localeCompare(b.id),
    );
  if (available.length < count || new Set(available.map(item => item.id)).size !== available.length)
    throw Error("Not enough distinct numeric Math items for adaptive practice.");
  return available.slice(0, count).map(item => item.id);
}

export function selectAdaptiveMixedMathQuestions(
  bank: Question[], numericBank: readonly MathInputQuestion[],
  assigned: readonly string[], correct: number, total: number,
  random = Math.random,
): string[] {
  const choice = selectAdaptiveQuestions(bank, "math", assigned, correct, total, 16, random);
  const numeric = selectAdaptiveNumericMathQuestions(
    numericBank, assigned, correct, total, NUMERIC_MATH_PER_MODULE, random,
  );
  return mixMathItems(choice, numeric);
}

/** Select fresh second-module questions based on actual first-module accuracy.
 * Educational difficulty routing, NOT the College Board adaptive algorithm.
 */
export function selectAdaptiveQuestions(
  bank: Question[],
  section: "rw" | "math",
  alreadyAssigned: readonly string[],
  correct: number,
  total: number,
  count = 8,
  random = Math.random,
): string[] {
  if (section === "rw" && count === 27)
    return selectAdaptiveByDomainQuotas(
      bank.filter((question) => question.section === "rw"),
      SAT_RW_MODULE_2_DOMAIN_QUOTAS,
      alreadyAssigned, correct, total, random,
    );
  if (section === "math" && count === CHOICE_MATH_PER_MODULE)
    return selectAdaptiveByDomainQuotas(
      bank.filter((question) => question.section === "math"),
      SAT_MATH_CHOICE_MODULE_2_DOMAIN_QUOTAS,
      alreadyAssigned, correct, total, random,
    );
  const excluded = new Set(alreadyAssigned);
  const advanced = adaptivePracticeRoute(correct, total) === "challenge";
  const pool = bank
    .filter(q => q.section === section && !excluded.has(q.id))
    .sort((a,b) => (advanced ? difficultyRank(b.difficulty) - difficultyRank(a.difficulty) : difficultyRank(a.difficulty) - difficultyRank(b.difficulty)) || a.id.localeCompare(b.id));
  if (pool.length < count) throw Error("Not enough available questions for adaptive practice.");
  return pool.slice(0, count).map(q => q.id);
}

export function validateExamAnswers(
  assigned: readonly (Question | MathInputQuestion)[],
  input: unknown,
): Record<string, number | string> {
  if (!Array.isArray(input) || input.length > assigned.length)
    throw Error("Invalid exam answers.");
  const result: Record<string, number | string> = {};
  for (const answer of input) {
    if (!answer || typeof answer !== "object")
      throw Error("Invalid exam answers.");
    const q = assigned.find((q) => q.id === answer.id);
    if (!q || Object.hasOwn(result, q.id))
      throw Error("Invalid or unassigned exam answer.");
    if ("options" in q) {
      if (!Number.isInteger(answer.answer) || answer.answer < -1 ||
          answer.answer >= q.options.length)
        throw Error("Invalid multiple-choice exam answer.");
      result[q.id] = answer.answer;
    } else {
      if (typeof answer.answer !== "string" || answer.answer.length > 40 ||
          !/^[0-9+\-./\s]*$/.test(answer.answer))
        throw Error("Invalid numeric exam answer.");
      result[q.id] = answer.answer;
    }
  }
  return result;
}

export function gradeExamModule(
  bank: Question[],
  ids: string[],
  answers: Record<string, number | string>,
  index: number,
  seconds: number,
  timedOut: boolean,
  format: ExamFormat = "compact",
  numericBank: readonly MathInputQuestion[] = [],
  standaloneModule?: number,
  section?:"rw"|"math",
): MockExamModuleResult {
  const module = examModules(format,standaloneModule,section)[index];
  if (!module) throw Error("Invalid exam module.");
  const review: ReviewItem[] = ids.map((id) => {
    const numeric = numericBank.find(q => q.id === id);
    if (numeric) {
      const response = typeof answers[id] === "string" ? answers[id] as string : "";
      const parsed = parseMathResponse(response);
      return {
        id: numeric.id, section: "math", category: numeric.category, ...(numeric.skill?{skill:numeric.skill}:{}),
        passage: "", prompt: numeric.prompt, options: [],
        selected: -1, correct: -1, answerType: "numeric",
        numericResponse: response, numericAnswer: String(numeric.answer),
        explanation: numeric.explanation,
        isCorrect: parsed !== null &&
          Math.abs(parsed - numeric.answer) <= (numeric.tolerance ?? 1e-8),
      };
    }
    const q = bank.find((q) => q.id === id);
    if (!q) throw Error("Exam question is unavailable.");
    const selected = typeof answers[id] === "number" ? answers[id] as number : -1;
    return {
      id: q.id,
      section: q.section,
      category: q.category,
      ...(q.skill ? {skill:q.skill} : {}),
      passage: q.passage,
      prompt: q.prompt,
      options: q.options,
      selected,
      correct: q.correct,
      explanation: q.explanation,
      isCorrect: selected === q.correct,
    };
  });
  return {
    index,
    title: module.title,
    section: module.section,
    correct: review.filter((q) => q.isCorrect).length,
    total: review.length,
    seconds: Math.max(0, Math.min(module.durationSeconds, seconds)),
    timedOut,
    review,
  };
}

export function completeExam(
  id: string,
  startedAt: string,
  completedAt: string,
  modules: MockExamModuleResult[],
  format: ExamFormat = "compact",
  publishedForm?: PublishedSatAttempt,
): MockExamResult {
  return {
    ...(format !== "compact" ? { format } : {}),
    ...(publishedForm ? { publishedForm } : {}),
    id,
    receiptId: "SAT-"+id,
    startedAt,
    completedAt,
    correct: modules.reduce((n, m) => n + m.correct, 0),
    total: modules.reduce((n, m) => n + m.total, 0),
    seconds: modules.reduce((n, m) => n + m.seconds, 0),
    modules,
  };
}

export const MAX_MOCK_HISTORY_COUNT = 20;
export const MAX_MOCK_HISTORY_BYTES = 800_000;
/** Recent workspace cache only. Callers must archive every omitted result first. */
export function pruneMockExamHistory(
  records: MockExamResult[],
  maxBytes = MAX_MOCK_HISTORY_BYTES,
): MockExamResult[] {
  const result: MockExamResult[] = [];
  const seen = new Set<string>();
  const encoder = new TextEncoder();
  let bytes = 2;
  for (const record of records.slice(0, 100)) {
    if (result.length >= MAX_MOCK_HISTORY_COUNT) break;
    if (seen.has(record.id)) continue;
    seen.add(record.id);
    const size =
      encoder.encode(JSON.stringify(record)).byteLength +
      (result.length ? 1 : 0);
    if (bytes + size > maxBytes) continue;
    result.push(record);
    bytes += size;
  }
  return result;
}

function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
function date(value: unknown) {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}
function normalizeReview(value: unknown): ReviewItem | null {
  const q = object(value);
  if (q?.answerType === "numeric") {
    if (q.section !== "math" || typeof q.id !== "string" ||
        typeof q.prompt !== "string" || typeof q.explanation !== "string" ||
        q.selected !== -1 || q.correct !== -1 ||
        !Array.isArray(q.options) || q.options.length !== 0 ||
        typeof q.numericResponse !== "string" || q.numericResponse.length > 40 ||
        typeof q.numericAnswer !== "string" || q.numericAnswer.length > 40)
      return null;
    const actual = parseMathResponse(q.numericResponse);
    const expected = parseMathResponse(q.numericAnswer);
    if (expected === null) return null;
    return {
      id: q.id.slice(0, 120), section: "math",
      category: String(q.category ?? "").slice(0, 100),
      passage: "", prompt: q.prompt.slice(0, 5000),
      options: [], selected: -1, correct: -1,
      answerType: "numeric", numericResponse: q.numericResponse,
      numericAnswer: q.numericAnswer, explanation: q.explanation.slice(0, 5000),
      ...(reviewSkill(q)?{skill:reviewSkill(q)}:{}),
      ...(q.guessed===true?{guessed:true}:{}),
      ...(date(q.answeredAt)?{answeredAt:String(q.answeredAt)}:{}),
      isCorrect: actual !== null && Math.abs(actual - expected) <= 1e-8,
    };
  }
  if (
    !q ||
    typeof q.id !== "string" ||
    !["rw", "math"].includes(String(q.section)) ||
    typeof q.prompt !== "string" ||
    typeof q.explanation !== "string" ||
    !Array.isArray(q.options) ||
    q.options.length !== 4 ||
    q.options.some((x) => typeof x !== "string") ||
    !Number.isInteger(q.correct) ||
    Number(q.correct) < 0 ||
    Number(q.correct) > 3 ||
    !Number.isInteger(q.selected) ||
    Number(q.selected) < -1 ||
    Number(q.selected) > 3
  )
    return null;
  return {
    id: q.id.slice(0, 120),
    section: q.section as "rw" | "math",
    category: String(q.category ?? "").slice(0, 100),
    passage: String(q.passage ?? "").slice(0, 5000),
    prompt: q.prompt.slice(0, 5000),
    options: q.options.map((x) => String(x).slice(0, 2000)),
    selected: Number(q.selected),
    correct: Number(q.correct),
    explanation: q.explanation.slice(0, 5000),
    ...(reviewSkill(q)?{skill:reviewSkill(q)}:{}),
      ...(q.guessed===true?{guessed:true}:{}),
      ...(date(q.answeredAt)?{answeredAt:String(q.answeredAt)}:{}),
    isCorrect: q.selected === q.correct,
  };
}

/** Validate imported history without silently removing valid completed attempts. */
export function normalizeExamData(input: Record<string, unknown>): {
  mockExams?: MockExamResult[];
  activeExam?: ActiveMockExam;
} {
  const normalized: {
    mockExams?: MockExamResult[];
    activeExam?: ActiveMockExam;
  } = {};
  if (Array.isArray(input.mockExams))
    normalized.mockExams = input.mockExams.flatMap((value) => {
        const record = object(value);
        if (
          !record ||
          typeof record.id !== "string" ||
          !date(record.startedAt) ||
          !date(record.completedAt) ||
          !Array.isArray(record.modules)
        )
          return [];

        const format: ExamFormat = isMiniExam(record.format) || record.format === "sat-practice" || record.format === "adaptive-practice" || record.format === "sat-adaptive" ? record.format : "compact";
        const publishedForm=record.publishedForm===undefined?undefined:normalizePublishedSatAttempt(record.publishedForm);
        if(record.publishedForm!==undefined&&(!publishedForm||format!=="sat-practice"))return [];
        const definitions = examModules(format,publishedForm?.moduleIndex,publishedForm?.section);
        if(record.modules.length!==definitions.length)return [];
        const modules: MockExamModuleResult[] = [];
        for (let index = 0; index < definitions.length; index++) {
          const raw = object(record.modules[index]);
          if (
            !raw ||
            !Array.isArray(raw.review) ||
            raw.review.length !== definitions[index].count
          )
            return [];
          const review = raw.review.map(normalizeReview);
          if (review.some((q) => !q)) return [];
          const valid = review as ReviewItem[];
          if (isMiniExam(format) && (new Set(valid.map(item => item.id)).size !== valid.length ||
              valid.some(item => item.section !== definitions[index].section || item.answerType === "numeric"))) return [];
          modules.push({
            index,
            title: definitions[index].title,
            section: definitions[index].section,
            correct: valid.filter((q) => q.isCorrect).length,
            total: valid.length,
            seconds: Math.min(
              definitions[index].durationSeconds*(raw.extended===true?1.5:1),
              Math.max(0, Number(raw.seconds) || 0),
            ),
            timedOut: raw.timedOut === true,
            ...(raw.extended===true?{extended:true}:{}),
            review: valid,
          });
        }
        return [
          completeExam(
            record.id.slice(0, 120),
            String(record.startedAt),
            String(record.completedAt),
            modules,
            format,
            publishedForm??undefined,
          ),
        ];
      }).filter((record, index, records) => records.findIndex(item => item.id === record.id) === index);
  const active = object(input.activeExam);
  if (
    active &&
    typeof active.id === "string" &&
    /^[a-f0-9-]{36}$/i.test(active.id) &&
    typeof active.accessToken === "string" &&
    /^[a-f0-9]{64}$/i.test(active.accessToken)
  ) {
    const answers: Record<string, number | string> = {};
    const raw = object(active.answers);
    if (raw)
      for (const [id, value] of Object.entries(raw).slice(0, 27))
        if (
          /^[\w-]{1,120}$/.test(id) &&
          !["__proto__", "constructor", "prototype"].includes(id) &&
          (Number.isInteger(value) && Number(value) >= -1 && Number(value) <= 3 ||
           typeof value === "string" && value.length <= 40 && /^[0-9+\-./\s]*$/.test(value))
        )
          answers[id] = typeof value === "string" ? value : Number(value);
    normalized.activeExam = {
      id: active.id,
      accessToken: active.accessToken,
      answers,
      ...(Array.isArray(active.flaggedQuestionIds)
        ? {
            flaggedQuestionIds: [...new Set(
              active.flaggedQuestionIds.slice(0, 27).filter(
                (id): id is string => typeof id === "string" && /^[\w-]{1,120}$/.test(id) && !["__proto__", "constructor", "prototype"].includes(id),
              ),
            )],
          }
        : {}),
      ...(Number.isInteger(active.moduleIndex) &&
      Number(active.moduleIndex) >= 0 &&
      Number(active.moduleIndex) < 4
        ? { moduleIndex: Number(active.moduleIndex) }
        : {}),
      questionIndex: Math.min(
        26,
        Math.max(0, Math.floor(Number(active.questionIndex) || 0)),
      ),
    };
  }
  return normalized;
}

/** Bounded, fail-closed fixed windows for anonymous starts on a local server. */
export function createExamStartLimiter(
  max = 10,
  windowMs = 3_600_000,
  capacity = 1000,
) {
  const windows = new Map<string, { count: number; until: number }>();
  return (key: string, now = Date.now()): boolean => {
    const current = windows.get(key);
    if (current && current.until > now) {
      if (current.count >= max) return true;
      current.count++;
      return false;
    }
    if (!current && windows.size >= capacity) {
      for (const [id, window] of windows)
        if (window.until <= now) windows.delete(id);
      if (windows.size >= capacity) return true;
    }
    windows.set(key, { count: 1, until: now + windowMs });
    return false;
  };
}

/** Reapply a transition to fresh data after a competing server wins the CAS. */
export async function mutateExamSnapshot<T, R>(
  read: () => Promise<T>,
  change: (snapshot: T) => { replacement?: T; value: R },
  replace: (expected: T, value: T) => Promise<boolean>,
  retries = 5,
): Promise<R> {
  for (let attempt = 0; attempt < retries; attempt++) {
    const previous = await read();
    const transition = change(structuredClone(previous));
    if (transition.replacement === undefined) return transition.value;
    if (await replace(previous, transition.replacement))
      return transition.value;
  }
  throw Error("This exam changed too often to save safely. Please retry.");
}
