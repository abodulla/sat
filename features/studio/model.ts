import { RW_CATEGORIES } from "@/lib/core";
import type { PublicQuestion } from "@/lib/questions";
export type Mode = "loading" | "auth" | "local" | "demo" | "cloud";
export type Page =
  | "dashboard"
  | "admin-users"
  | "admin-approvals"
  | "admin-activity"
  | "admin-security"
  | "instructor-students"
  | "instructor-assignments"
  | "instructor-question-bank"
  | "instructor-gradebook"
  | "instructor-analytics"
  | "instructor-calendar"
  | "student-assignments"
  | "student-parent-access"
  | "parent-children"
  | "parent-progress"
  | "parent-calendar"
  | "center-instructors"
  | "center-classrooms"
  | "center-performance"
  | "center-calendar"
  | "instructor-centers"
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
  | "calculator"
  | "calendar"
  | "bookmarks"
  | "vocabulary"
  | "concepts"
  | "exams"
  | "methodology";
export type SectionChoice = "rw" | "math" | "all";
export type PracticeSetup = {
  section: SectionChoice;
  category: string;
  difficulty: "all" | "easy" | "medium" | "hard";
  count: number;
  freshOnly?: boolean;
  timerMinutes: number;
  questions: PublicQuestion[] | null;
  answers: Record<string, number>;
  index: number;
  start: number;
};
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
export const isRW = (s: string) => RW_CATEGORIES.some((c) => c === s);
