import { SAT_SKILLS, type SatSkill } from "./sat-skills.ts";
import { reject } from "../server/errors.ts";
import type { ReviewItem } from "./types.ts";
import type { PublicQuestion } from "../questions.ts";

export type CourseActivity = {
  id: string;
  kind: "lesson" | "practice" | "quiz";
  skill: SatSkill;
  count: number;
  prerequisites: string[];
};
export type CourseTemplate = {
  title: string;
  description: string;
  activities: CourseActivity[];
};
export type CourseSource = { roomId: string; templateId: string };
export type PortfolioItem = CourseTemplate & {
  id: string;
  collection: string;
  version: number;
  source?: CourseSource;
};
export type CourseResult = {
  completedAt: string;
  correct?: number;
  review?: ReviewItem[];
};
export type LearnerActivity = CourseActivity & {
  opens: string;
  locked?: string;
  result?: CourseResult;
  lesson?: { title: string; rule: string; example: string; summary: string };
  questions?: PublicQuestion[];
};
export type CourseView = {
  revision: number;
  portfolio: PortfolioItem[];
  rooms: {
    id: string;
    name: string;
    templates: { id: string; title: string }[];
  }[];
  assigned: {
    id: string;
    roomId: string;
    title: string;
    description: string;
    version: number;
    activities: LearnerActivity[];
  }[];
};

export const activityLabels = {
  lesson: "Lesson",
  practice: "Practice set",
  quiz: "Quiz",
};
export const activityLabel = (a: CourseActivity) =>
  activityLabels[a.kind] +
  " · " +
  SAT_SKILLS.find((s) => s.id === a.skill)?.label;

export function courseText(value: unknown, max: number, min = 0) {
  if (
    typeof value !== "string" ||
    value.trim().length < min ||
    value.trim().length > max
  )
    reject("Check the course title, description and collection lengths.");
  return value.trim();
}

/** The only export format. IDs are local step numbers, never account,
 * classroom, lesson history, submission or private question identifiers. */
export function cleanTemplate(value: unknown): CourseTemplate {
  if (!value || typeof value !== "object") reject("Enter a course sequence.");
  const { title, description, activities } = value as CourseTemplate;
  if (
    !Array.isArray(activities) ||
    !activities.length ||
    activities.length > 16
  )
    reject("Include between 1 and 16 activities.");
  const seen = new Map<string, string>();
  const normalized = activities.map((a, index) => {
    if (
      !a ||
      typeof a.id !== "string" ||
      !/^[\w-]{1,48}$/.test(a.id) ||
      seen.has(a.id) ||
      typeof a.kind !== "string" ||
      !Object.hasOwn(activityLabels, a.kind) ||
      !SAT_SKILLS.some((s) => s.id === a.skill)
    )
      reject("Choose a valid activity type and SAT skill for each step.");
    if (
      !Number.isInteger(a.count) ||
      (a.kind === "lesson" ? a.count !== 0 : a.count < 1 || a.count > 8)
    )
      reject("Use 1 to 8 questions per practice set or quiz.");
    if (
      !Array.isArray(a.prerequisites) ||
      a.prerequisites.length > index ||
      a.prerequisites.some((p) => !seen.has(p)) ||
      new Set(a.prerequisites).size !== a.prerequisites.length
    )
      reject("Prerequisites must be distinct earlier activities.");
    const id = "a" + (index + 1);
    const prerequisites = a.prerequisites.map((p) => seen.get(p)!);
    seen.set(a.id, id);
    return { id, kind: a.kind, skill: a.skill, count: a.count, prerequisites };
  });
  return {
    title: courseText(title, 100, 3),
    description: courseText(description, 480),
    activities: normalized,
  };
}

export function openingDates(
  template: CourseTemplate,
  input: unknown,
  today: string,
) {
  if (!Array.isArray(input) || input.length !== template.activities.length)
    reject("Set the opening dates for this classroom.");
  return input.map((date): string => {
    if (date === "") return today;
    if (
      typeof date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date ||
      date < today
    )
      reject("Use a valid date from today onwards.");
    return date;
  });
}

export function courseLock(
  activity: CourseActivity,
  opens: string,
  done: Record<string, CourseResult>,
  today: string,
) {
  if (opens > today) return "Scheduled";
  const missing = activity.prerequisites.filter((id) => !done[id]);
  if (missing.length)
    return (
      "Complete first · " +
      missing.map((id) => "step " + id.slice(1)).join(", ")
    );
}

/** Institutional approval covers the text and activity specifications.
 * Only the recipient's dependency choices and release dates are local. */
export function configureInstitutional(
  original: CourseTemplate,
  updated: CourseTemplate,
) {
  if (
    updated.title !== original.title ||
    updated.description !== original.description ||
    updated.activities.length !== original.activities.length ||
    updated.activities.some((a, i) => {
      const step = original.activities[i];
      return (
        step.skill !== a.skill || step.kind !== a.kind || step.count !== a.count
      );
    })
  )
    reject("Only prerequisites can be changed on an approved course.", 403);
  return updated;
}
