import { geometryState } from "./geometry.ts";
import { studyOptions } from "./study-options.ts";
import { readReflections } from "./practice-reflection.ts";
import { practiceDraft } from "./practice-draft.ts";
import { normalizeStudentProfile } from "./account-profile.ts";
import { normalizeStudyData, normalizeTaskSchedule } from "./study.ts";
import { normalizeMistakeReasons } from "./mistakes.ts";
import { normalizeVocabularyData } from "./vocabulary.ts";
import { normalizeConceptData } from "./concepts.ts";
import { normalizeExamData } from "./mock-exams.ts";
import { RW_CATEGORIES, type Data, type TestRecord } from "./types.ts";
import { sumScore, validScore, validTarget } from "./scores.ts";
export function csvExport(tests: TestRecord[]) {
  const quote = (v: unknown) =>
    '"' +
    String(v ?? "")
      .replace(/^[=+@-]/, (m) => "'" + m)
      .replace(/"/g, '""') +
    '"';
  const cols = [
    "date",
    "reading_writing",
    "math",
    "total",
    "source",
    "notes",
    ...RW_CATEGORIES,
  ];
  return [
    cols.map(quote).join(","),
    ...tests.map((t) =>
      [
        t.date,
        t.rw,
        t.math,
        sumScore(t),
        t.source,
        t.notes,
        ...RW_CATEGORIES.map((c) => t.mistakes[c] ?? 0),
      ]
        .map(quote)
        .join(","),
    ),
  ].join("\r\n");
}
export function parseImport(input: unknown): Data {
  if (typeof input !== "object" || !input)
    throw new Error("Invalid backup file.");
  const x = input as Partial<Data>;
  if (
    !Array.isArray(x.tests) ||
    !Array.isArray(x.practices) ||
    !Array.isArray(x.tasks)
  )
    throw new Error("Backup is missing required data.");
  if (
    x.tests.length > 2000 ||
    x.practices.length > 5000 ||
    x.tasks.length > 5000
  )
    throw new Error("Backup contains too many records.");
  const tests = x.tests.map((t) => {
    if (
      !validScore(t.rw) ||
      !validScore(t.math) ||
      !/^\d{4}-\d\d-\d\d$/.test(t.date)
    )
      throw new Error("Invalid test scores in backup.");
    return {
      id: String(t.id).slice(0, 100),
      date: t.date,
      rw: t.rw,
      math: t.math,
      source: String(t.source ?? "Imported").slice(0, 80),
      notes: String(t.notes ?? "").slice(0, 500),
      mistakes: Object.fromEntries(
        RW_CATEGORIES.map((c) => [
          c,
          Math.min(100, Math.max(0, Math.floor(Number(t.mistakes?.[c]) || 0))),
        ]),
      ),
    };
  });
  const practices = x.practices
    .filter(
      (p) =>
        p &&
        ["rw", "math", "all"].includes(p.section) &&
        Number.isInteger(p.correct) &&
        Number.isInteger(p.total) &&
        p.total > 0 &&
        p.total <= 100 &&
        p.correct >= 0 &&
        p.correct <= p.total,
    )
    .map(({ kind, reflections, ...p }) => ({
      ...p,
      ...(reflections!==undefined ? {reflections:readReflections(reflections,p.questionIds)} : {}),
      ...(kind === "diagnostic" ? { kind } : {}),
      id: String(p.id).slice(0, 100),
      category: String(p.category).slice(0, 100),
      date: String(p.date).slice(0, 30),
      seconds: Math.max(0, Number(p.seconds) || 0),
      categoryStats: p.categoryStats || {},
      answers: p.answers || {},
      questionIds: p.questionIds || [],
    }));
  const activePractice = practiceDraft(x.activePractice);
  const tasks = x.tasks
    .filter((t) => t && typeof t.title === "string")
    .map((t) => ({
      id: String(t.id).slice(0, 100),
      title: t.title.slice(0, 140),
      category: String(t.category ?? "General").slice(0, 80),
      done: !!t.done,
      createdAt: String(t.createdAt ?? new Date().toISOString()),
      ...normalizeTaskSchedule(t as unknown as Record<string, unknown>),
    }));
  return {
    name: String(x.name || "Student").slice(0, 60),
    target: validTarget(Number(x.target)) ? Number(x.target) : 1500,
    tests,
    practices,
    ...(activePractice && !practices.some(p=>p.id===activePractice.id) ? {activePractice} : {}),
    tasks,
    ...normalizeStudentProfile(x.studentProfile),
    ...(x.studyOptions ? {studyOptions:studyOptions(x.studyOptions)} : {}),
    ...normalizeStudyData(input as Record<string, unknown>),
    ...normalizeVocabularyData(input as Record<string, unknown>),
    ...(geometryState(x.geometry) ? {geometry:geometryState(x.geometry)} : {}),
    ...normalizeConceptData(input as Record<string, unknown>),
    ...normalizeExamData(input as Record<string, unknown>),
    ...normalizeMistakeReasons(input as Record<string, unknown>),
  };
}
