import type { Bookmark, Data, ReviewItem, StudyTask, StudyPreferences } from "./types.ts";
import { CONCEPT_LESSONS } from "./concepts.ts";
import { SAT_SKILLS } from "./sat-skills.ts";
import { parseMathResponse } from "./math-response.ts";

export const DEFAULT_STUDY_GOAL = 30;
export const MAX_BOOKMARKS = 200;
export const MAX_BOOKMARK_BYTES = 512 * 1024;

export function isDateKey(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const [year, month, day] = value.split("-").map(Number);
  if (year < 1900 || year > 2200) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function localDateKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function validStudyGoal(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 5 &&
    value <= 240
  );
}

export function studyGoal(data: Pick<Data, "studyGoalMinutes">): number {
  return validStudyGoal(data.studyGoalMinutes)
    ? data.studyGoalMinutes
    : DEFAULT_STUDY_GOAL;
}

export function normalizeStudyPreferences(value: unknown): StudyPreferences | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>;
  if (!Array.isArray(raw.weekdayMinutes) || raw.weekdayMinutes.length !== 7 ||
      raw.weekdayMinutes.some(minutes => typeof minutes !== "number" ||
        !Number.isInteger(minutes) || minutes < 0 || minutes > 240)) return undefined;
  if (raw.targetDate !== undefined && raw.targetDate !== "" && !isDateKey(raw.targetDate)) return undefined;
  return { weekdayMinutes: [...raw.weekdayMinutes] as number[],
    ...(isDateKey(raw.targetDate) ? { targetDate: raw.targetDate } : {}) };
}

export function studyPreferences(data: Pick<Data, "studyPreferences" | "studyGoalMinutes">): StudyPreferences {
  return normalizeStudyPreferences(data.studyPreferences) ?? {
    weekdayMinutes: Array.from({ length: 7 }, () => studyGoal(data)),
  };
}

/** Build a Sunday-first calendar with stable date-only keys, independent of DST. */
export function calendarDays(month: string): (string | null)[] {
  if (!/^\d{4}-\d{2}$/.test(month) || !isDateKey(`${month}-01`)) return [];
  const [year, monthNumber] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, monthNumber - 1, 1));
  const count = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const days: (string | null)[] = Array.from(
    { length: first.getUTCDay() },
    () => null,
  );
  for (let day = 1; day <= count; day++)
    days.push(`${month}-${String(day).padStart(2, "0")}`);
  while (days.length % 7 !== 0) days.push(null);
  return days;
}

export function shiftMonth(month: string, offset: number): string {
  if (!isDateKey(`${month}-01`) || !Number.isInteger(offset))
    return localDateKey().slice(0, 7);
  const [year, number] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, number - 1 + offset, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function practiceMinutesOnDate(
  data: Pick<Data, "practices" | "mockExams">,
  day: string,
): number {
  if (!isDateKey(day)) return 0;
  return practiceMinutesByDate(data, day).get(day) ?? 0;
}

export function practiceMinutesByDate(
  data: Pick<Data, "practices" | "mockExams">,
  onlyDate?: string,
): ReadonlyMap<string, number> {
  const secondsByDate = new Map<string, number>();
  const countedIds = new Set<string>();

  function addSession(when: string, seconds: number) {
    const date = new Date(when);
    if (!Number.isFinite(date.getTime()) || !Number.isFinite(seconds) || seconds <= 0) return;
    const key = localDateKey(date);
    if (onlyDate !== undefined && key !== onlyDate) return;
    secondsByDate.set(key, (secondsByDate.get(key) ?? 0) + seconds);
  }

  for (const practice of data.practices) {
    countedIds.add(practice.id);
    addSession(practice.date, practice.seconds);
  }
  for (const exam of data.mockExams ?? []) {
    if (countedIds.has(exam.id)) continue;
    countedIds.add(exam.id);
    addSession(exam.completedAt, exam.seconds);
  }
  return new Map(Array.from(secondsByDate, ([date, seconds]) => [date, Math.floor(seconds / 60)]));
}

export function setTaskCompletion(
  task: StudyTask,
  done: boolean,
  now = new Date(),
): StudyTask {
  const { completedAt: _previous, ...rest } = task;
  return done
    ? { ...rest, done: true, completedAt: now.toISOString() }
    : { ...rest, done: false };
}

export function normalizeTaskSchedule(
  raw: Record<string, unknown>,
): Pick<StudyTask, "scheduledFor" | "estimatedMinutes" | "completedAt" | "generatedPlan" | "studyLink" | "userScheduled"> {
  const result: Pick<
    StudyTask,
    "scheduledFor" | "estimatedMinutes" | "completedAt" | "generatedPlan" | "studyLink" | "userScheduled"
  > = {};
  if (isDateKey(raw.scheduledFor)) result.scheduledFor = raw.scheduledFor;
  if (
    typeof raw.estimatedMinutes === "number" &&
    Number.isInteger(raw.estimatedMinutes) &&
    raw.estimatedMinutes >= 1 &&
    raw.estimatedMinutes <= 240
  )
    result.estimatedMinutes = raw.estimatedMinutes;
  if (raw.done === true && typeof raw.completedAt === "string") {
    const date = new Date(raw.completedAt);
    if (Number.isFinite(date.getTime()))
      result.completedAt = date.toISOString();
  }
  if (raw.userScheduled === true) result.userScheduled = true;
  const link = raw.studyLink;
  if (link && typeof link === "object" && !Array.isArray(link)) {
    const { kind, id } = link as Record<string, unknown>;
    if (typeof id === "string" && (
      (kind === "lesson" && CONCEPT_LESSONS.some(item => item.id === id)) ||
      (kind === "revision" && SAT_SKILLS.some(item => item.id === id))
    )) result.studyLink = { kind, id };
  }
  const generated = raw.generatedPlan;
  if (generated && typeof generated === "object" && !Array.isArray(generated)) {
    const plan = generated as Record<string, unknown>;
    if (typeof plan.key === "string" && /^[a-zA-Z0-9:_-]{1,160}$/.test(plan.key) &&
        typeof plan.sourceRevision === "string" && /^plan-v1-[a-f0-9]{16}$/.test(plan.sourceRevision) &&
        (plan.kind === "practice" || plan.kind === "assignment")) {
      const validRoom = typeof plan.roomId === "string" && /^[a-f0-9-]{36}$/i.test(plan.roomId);
      const validAssignment = typeof plan.assignmentId === "string" && /^[a-f0-9-]{36}$/i.test(plan.assignmentId);
      if (plan.kind === "practice" || (validRoom && validAssignment))
        result.generatedPlan = {
          key: plan.key, sourceRevision: plan.sourceRevision, kind: plan.kind,
          ...(plan.userScheduled === true ? { userScheduled: true as const } : {}),
          ...(plan.kind === "assignment" ? { roomId: plan.roomId as string, assignmentId: plan.assignmentId as string } : {}),
        };
    }
  }
  if (result.generatedPlan) delete result.studyLink;
  return result;
}

import {reviewSkill} from "./review-skill.ts";
function normalizeReviewedQuestion(value: unknown): ReviewItem | null {
  if (typeof value !== "object" || value === null) return null;
  const q = value as Record<string, unknown>;
  if (q.answerType === "numeric") {
    if (q.section !== "math" || typeof q.id !== "string" || !q.id ||
        q.id.length > 100 || typeof q.prompt !== "string" || !q.prompt.trim() ||
        typeof q.explanation !== "string" || !q.explanation.trim() ||
        !Array.isArray(q.options) || q.options.length !== 0 ||
        q.correct !== -1 || q.selected !== -1 ||
        typeof q.numericResponse !== "string" || q.numericResponse.length > 40 ||
        typeof q.numericAnswer !== "string" ||
        parseMathResponse(q.numericAnswer) === null) return null;
    const actual = parseMathResponse(q.numericResponse);
    const expected = parseMathResponse(q.numericAnswer)!;
    return {
      id: q.id, section: "math",
      category: String(q.category ?? "General").slice(0, 100),
      passage: "", prompt: q.prompt.slice(0, 4000),
      options: [], selected: -1, correct: -1,
      answerType: "numeric", numericResponse: q.numericResponse,
      numericAnswer: q.numericAnswer, explanation: q.explanation.slice(0, 4000),
      ...(reviewSkill(q)?{skill:reviewSkill(q)}:{}),
      isCorrect: actual !== null && Math.abs(actual - expected) <= 1e-8,
    };
  }
  if (
    typeof q.id !== "string" ||
    !q.id ||
    q.id.length > 100 ||
    (q.section !== "rw" && q.section !== "math") ||
    typeof q.prompt !== "string" ||
    !q.prompt.trim() ||
    typeof q.explanation !== "string" ||
    !q.explanation.trim() ||
    !Array.isArray(q.options) ||
    q.options.length < 2 ||
    q.options.length > 8 ||
    q.options.some((option) => typeof option !== "string" || !option.trim()) ||
    !Number.isInteger(q.correct) ||
    Number(q.correct) < 0 ||
    Number(q.correct) >= q.options.length ||
    !Number.isInteger(q.selected) ||
    Number(q.selected) < -1 ||
    Number(q.selected) >= q.options.length
  )
    return null;
  const correct = Number(q.correct),
    selected = Number(q.selected);
  return {
    id: q.id,
    section: q.section,
    category: String(q.category ?? "General").slice(0, 100),
    prompt: q.prompt.slice(0, 4000),
    passage: String(q.passage ?? "").slice(0, 6000),
    options: q.options.map((option) => String(option).slice(0, 1500)),
    correct,
    selected,
    explanation: q.explanation.slice(0, 4000),
    ...(reviewSkill(q)?{skill:reviewSkill(q)}:{}),
    isCorrect: correct === selected,
  };
}

export function normalizeStudyData(
  input: Record<string, unknown>,
): Pick<Data, "studyGoalMinutes" | "bookmarks" | "studyPreferences"> {
  const result: Pick<Data, "studyGoalMinutes" | "bookmarks" | "studyPreferences"> = {};
  if (validStudyGoal(input.studyGoalMinutes))
    result.studyGoalMinutes = input.studyGoalMinutes;
  const preferences = normalizeStudyPreferences(input.studyPreferences);
  if (preferences) result.studyPreferences = preferences;
  if (Array.isArray(input.bookmarks)) {
    const seen = new Set<string>();
    let totalBytes = 2;
    result.bookmarks = input.bookmarks
      .slice(0, MAX_BOOKMARKS)
      .flatMap((value): Bookmark[] => {
        if (typeof value !== "object" || value === null) return [];
        const raw = value as Record<string, unknown>;
        const question = normalizeReviewedQuestion(raw.question);
        if (!question || seen.has(question.id)) return [];
        const savedAt =
          typeof raw.savedAt === "string" ? new Date(raw.savedAt) : null;
        if (!savedAt || !Number.isFinite(savedAt.getTime())) return [];
        seen.add(question.id);
        const bookmark: Bookmark = {
          id: question.id,
          savedAt: savedAt.toISOString(),
          list:
            String(raw.list ?? "Saved questions")
              .trim()
              .slice(0, 60) || "Saved questions",
          question,
        };
        totalBytes +=
          new TextEncoder().encode(JSON.stringify(bookmark)).byteLength + 1;
        if (totalBytes > MAX_BOOKMARK_BYTES)
          throw new Error(
            "Saved question snapshots exceed the 512 KiB review storage limit. Remove some long questions before importing.",
          );
        return [bookmark];
      });
  }
  return result;
}

/** Bookmarks contain only snapshots already revealed by a graded review. */
export function toggleBookmark(
  data: Data,
  review: ReviewItem,
  list = "Saved questions",
): Data {
  const current = data.bookmarks ?? [];
  if (current.some((bookmark) => bookmark.question.id === review.id))
    return {
      ...data,
      bookmarks: current.filter(
        (bookmark) => bookmark.question.id !== review.id,
      ),
    };
  const question = normalizeReviewedQuestion(review);
  if (!question)
    throw new Error("Only completed question reviews can be saved.");
  if (current.length >= MAX_BOOKMARKS)
    throw new Error(
      `You can save up to ${MAX_BOOKMARKS} questions. Remove one before saving another.`,
    );
  const bookmarks: Bookmark[] = [
    {
      id: question.id,
      savedAt: new Date().toISOString(),
      list: list.trim().slice(0, 60) || "Saved questions",
      question,
    },
    ...current,
  ];
  if (
    new TextEncoder().encode(JSON.stringify(bookmarks)).byteLength >
    MAX_BOOKMARK_BYTES
  )
    throw new Error(
      "Your saved reviews have reached the 512 KiB storage limit. Remove a long question before saving another.",
    );
  return { ...data, bookmarks };
}
