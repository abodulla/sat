import { RW_CATEGORIES } from "@/lib/core";
import type { PublicQuestion } from "@/lib/questions";
export type Mode = "loading" | "auth" | "local" | "demo" | "cloud";
export type Page =
  | "dashboard"
  | "help"
  | "admin-users"
  | "admin-roles"
  | "admin-approvals"
  | "admin-admin-approvals"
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
  | "parent-requests"
  | "center-instructors"
  | "center-students"
  | "center-classrooms"
  | "center-performance"
  | "center-calendar"
  | "center-sessions"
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
