import { MATH_CATEGORIES, RW_CATEGORIES } from "../../lib/domain/types.ts";
import type { PublicQuestion } from "@/lib/questions";
export type Mode = "loading" | "unavailable" | "auth" | "cloud";
export type Page =
  | "dashboard"
  | "help"
  | "admin-users"
  | "admin-roles"
  | "admin-approvals"
  | "admin-centers"
  | "admin-classrooms"
  | "admin-content"
  | "admin-security"
  | "admin-activity"
  | "admin-database"
  | "admin-backups"
  | "admin-analytics"
  | "admin-integrations"
  | "admin-billing"
  | "billing"
  | "instructor-students"
  | "instructor-assignments"
  | "instructor-question-bank"
  | "instructor-gradebook"
  | "instructor-feedback"
  | "instructor-analytics"
  | "instructor-lessons"
  | "instructor-calendar"
  | "instructor-messages"
  | "instructor-centers"
  | "student-assignments"
  | "student-teachers"
  | "student-messages"
  | "student-notifications"
  | "student-parent-access"
  | "parent-children"
  | "parent-progress"
  | "parent-calendar"
  | "parent-assignments"
  | "parent-notifications"
  | "center-instructors"
  | "center-students"
  | "center-classrooms"
  | "center-performance"
  | "center-calendar"
  | "center-reports"
  | "center-notifications"
  | "question-bank"
  | "practice"
  | "history"
  | "plan"
  | "settings"
  | "add-test"
  | "classrooms"
  | "mistakes"
  | "insights"
  | "daily"
  | "tutor"
  | "agent"
  | "calendar"
  | "bookmarks"
  | "vocabulary"
  | "concepts"
  | "exams"
  | "methodology";
export type SectionChoice = "rw" | "math" | "all";
export type PracticeSetup = {
  offline?: boolean;
  reflections?: import("@/lib/domain/practice-reflection").Reflections;
  id?: string;
  guesses?: string[];
  assisted?: string[];
  kind?: "diagnostic";
  section: SectionChoice;
  category: string;
  skill?: string;
  difficulty: "all" | "easy" | "medium" | "hard";
  count: number;
  freshOnly?: boolean;
  /** Known size of the matching pool, valid only until filters change. */
  practiceTotal?: number;
  timerMinutes: number;
  questions: PublicQuestion[] | null;
  answers: Record<string, number>;
  index: number;
  start: number;
};
/** Timed practice measures work until the original deadline, excluding reconnect and grading time. */
export function practiceEnd(setup: Pick<PracticeSetup,"timerMinutes"|"start">, at:number) {
  return setup.timerMinutes > 0 ? Math.min(at,setup.start+setup.timerMinutes*60000) : at;
}

export const startSetup = (): PracticeSetup => ({
  section: "rw",
  category: "all",
  difficulty: "all",
  count: 8,
  freshOnly: false,
  timerMinutes: 0,
  questions: null,
  answers: {},
  index: 0,
  start: 0,
});
export const STUDY_TOPICS = [
  "General",
  "Mixed practice",
  "Reading & Writing",
  ...RW_CATEGORIES,
  "Math",
  ...MATH_CATEGORIES,
] as const;

export function practiceSetupFor(
  topic: string,
  count = 8,
  freshOnly = false,
  filters?: Pick<PracticeSetup, "section" | "difficulty" | "skill" | "practiceTotal">,
): PracticeSetup {
  // A whole-section task has no domain filter. General and custom tasks stay mixed.
  const reading = RW_CATEGORIES.find((category) => category === topic);
  const math = MATH_CATEGORIES.find((category) => category === topic);
  const section = reading || topic === "Reading & Writing" ? "rw"
    : math || topic === "Math" ? "math" : "all";
  return {
    ...startSetup(),
    section: filters?.section ?? section,
    category: reading ?? math ?? "all",
    difficulty: filters?.difficulty ?? "all",
    skill: filters?.skill,
    practiceTotal: filters?.practiceTotal,
    count: count === 5 ? 5 : 8,
    freshOnly,
  };
}
