import type { Question, ReviewItem } from "./types.ts";
import type {
  ActiveMockExam,
  MockExamResult,
  MockExamModuleResult,
  ExamFormat,
} from "./exam-types.ts";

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

/** SAT-length, original multiple-choice practice only: no calibrated score or official adaptivity. */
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

export function examModules(format: ExamFormat = "compact") {
  return format === "sat-practice" || format === "sat-adaptive" ? SAT_PRACTICE_MODULES : MOCK_EXAM_MODULES;
}

/** Select once on the server; modules never repeat a question within an attempt. */
export function createExamQuestionSets(
  bank: Question[],
  random = Math.random,
  format: ExamFormat = "compact",
): string[][] {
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
): string[] {
  const excluded = new Set(alreadyAssigned);
  const score = total ? correct / total : 0;
  const advanced = score >= 0.625;
  const rank = (difficulty: string): number => {
    const level = difficulty.toLowerCase();
    return level === "hard" ? 3 : level === "medium" ? 2 : 1;
  };
  const pool = bank
    .filter(q => q.section === section && !excluded.has(q.id))
    .sort((a,b) => (advanced ? rank(b.difficulty) - rank(a.difficulty) : rank(a.difficulty) - rank(b.difficulty)) || a.id.localeCompare(b.id));
  if (pool.length < count) throw Error("Not enough original questions for adaptive practice.");
  return pool.slice(0, count).map(q => q.id);
}

export function validateExamAnswers(
  assigned: Question[],
  input: unknown,
): Record<string, number> {
  if (!Array.isArray(input) || input.length > assigned.length)
    throw Error("Invalid exam answers.");
  const result: Record<string, number> = {};
  for (const answer of input) {
    if (!answer || typeof answer !== "object")
      throw Error("Invalid exam answers.");
    const q = assigned.find((q) => q.id === answer.id);
    if (
      !q ||
      Object.hasOwn(result, q.id) ||
      !Number.isInteger(answer.answer) ||
      answer.answer < -1 ||
      answer.answer >= q.options.length
    )
      throw Error("Invalid or unassigned exam answer.");
    result[q.id] = answer.answer;
  }
  return result;
}

export function gradeExamModule(
  bank: Question[],
  ids: string[],
  answers: Record<string, number>,
  index: number,
  seconds: number,
  timedOut: boolean,
  format: ExamFormat = "compact",
): MockExamModuleResult {
  const module = examModules(format)[index];
  if (!module) throw Error("Invalid exam module.");
  const review: ReviewItem[] = ids.map((id) => {
    const q = bank.find((q) => q.id === id);
    if (!q) throw Error("Exam question is unavailable.");
    const selected = answers[id] ?? -1;
    return {
      id: q.id,
      section: q.section,
      category: q.category,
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
): MockExamResult {
  return {
    ...(format !== "compact" ? { format } : {}),
    id,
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
/** Most recent reviews first, with a serialized budget to keep workspace saves bounded. */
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
    isCorrect: q.selected === q.correct,
  };
}

/** Accept old workspaces while bounding imported histories and rejecting forged structure. */
export function normalizeExamData(input: Record<string, unknown>): {
  mockExams?: MockExamResult[];
  activeExam?: ActiveMockExam;
} {
  const normalized: {
    mockExams?: MockExamResult[];
    activeExam?: ActiveMockExam;
  } = {};
  if (Array.isArray(input.mockExams))
    normalized.mockExams = pruneMockExamHistory(
      input.mockExams.slice(0, 100).flatMap((value) => {
        const record = object(value);
        if (
          !record ||
          typeof record.id !== "string" ||
          !date(record.startedAt) ||
          !date(record.completedAt) ||
          !Array.isArray(record.modules) ||
          record.modules.length !== 4
        )
          return [];

        const format: ExamFormat = record.format === "sat-practice" || record.format === "adaptive-practice" || record.format === "sat-adaptive" ? record.format : "compact";
        const definitions = examModules(format);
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
          modules.push({
            index,
            title: definitions[index].title,
            section: definitions[index].section,
            correct: valid.filter((q) => q.isCorrect).length,
            total: valid.length,
            seconds: Math.min(
              definitions[index].durationSeconds,
              Math.max(0, Number(raw.seconds) || 0),
            ),
            timedOut: raw.timedOut === true,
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
          ),
        ];
      }),
    );
  const active = object(input.activeExam);
  if (
    active &&
    typeof active.id === "string" &&
    /^[a-f0-9-]{36}$/i.test(active.id) &&
    typeof active.accessToken === "string" &&
    /^[a-f0-9]{64}$/i.test(active.accessToken)
  ) {
    const answers: Record<string, number> = {};
    const raw = object(active.answers);
    if (raw)
      for (const [id, value] of Object.entries(raw).slice(0, 27))
        if (
          /^[\w-]{1,120}$/.test(id) &&
          Number.isInteger(value) &&
          Number(value) >= -1 &&
          Number(value) <= 3
        )
          answers[id] = Number(value);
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
