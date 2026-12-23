import type { ActiveMockExam, MockExamResult } from "./exam-types.ts";
import type { VocabularyCard } from "./vocabulary.ts";
import type { ConceptProgress } from "./concepts.ts";
import type { SatSkill } from "./sat-skills.ts";
export const RW_CATEGORIES = [
  "Craft & Structure",
  "Information & Ideas",
  "Standard English Conventions",
  "Expression of Ideas",
] as const;
export const MATH_CATEGORIES = [
  "Algebra",
  "Advanced Math",
  "Problem Solving & Data Analysis",
  "Geometry & Trigonometry",
] as const;
export type Section = "rw" | "math";
export type Category =
  (typeof RW_CATEGORIES)[number] | (typeof MATH_CATEGORIES)[number];
export interface Question {
  /** Retired items remain available to grade and review previously assigned work. */
  retired?: boolean;
  id: string;
  section: Section;
  category: Category;
  skill?: SatSkill;
  rights?: "original" | "authorized";
  source?: string;
  difficulty: string;
  passage: string;
  prompt: string;
  options: string[];
  correct: number;
  explanation: string;
}
export interface TestRecord {
  id: string;
  date: string;
  rw: number;
  math: number;
  mistakes: Record<string, number>;
  source: string;
  notes: string;
}
export interface ReviewItem {
  answeredAt?: string;
  skill?: SatSkill;
  assisted?: boolean;
  guessed?: boolean;
  reviewRequested?: boolean;
  id: string;
  section: Section;
  category: string;
  passage: string;
  prompt: string;
  options: string[];
  selected: number;
  correct: number;
  explanation: string;
  isCorrect: boolean;
  answerType?: "numeric";
  numericResponse?: string;
  numericAnswer?: string;
}
export interface PracticeRecord {
  reflections?: import("./practice-reflection.ts").Reflections;
  review?: ReviewItem[];
  kind?: "diagnostic";
  id: string;
  date: string;
  section: Section | "all";
  category: string;
  correct: number;
  total: number;
  seconds: number;
  categoryStats: Record<string, { correct: number; total: number }>;
  answers: Record<string, number>;
  questionIds: string[];
}
export interface StudyTask {
  studyLink?: { kind: "lesson" | "revision"; id: string };
  userScheduled?: true;
  id: string;
  title: string;
  category: string;
  done: boolean;
  createdAt: string;
  scheduledFor?: string;
  estimatedMinutes?: number;
  completedAt?: string;
  generatedPlan?: {
    key: string;
    sourceRevision: string;
    kind: "practice" | "assignment";
    userScheduled?: true;
    roomId?: string;
    assignmentId?: string;
  };
}
export interface StudyPreferences {
  /** Sunday through Saturday; zero leaves the day free of generated study. */
  weekdayMinutes: number[];
  targetDate?: string;
}
export interface Bookmark {
  id: string;
  savedAt: string;
  list: string;
  question: ReviewItem;
}
export interface Data {
  studyOptions?: import("./study-options.ts").StudyOptions;
  geometry?: import("./geometry.ts").GeometryState;
  mistakeReasons?: Record<string, import("./mistakes.ts").MistakeReason>;
  name: string;
  studentProfile?: import("./account-profile.ts").StudentProfile;
  target: number;
  tests: TestRecord[];
  practices: PracticeRecord[];
  tasks: StudyTask[];
  studyGoalMinutes?: number;
  studyPreferences?: StudyPreferences;
  bookmarks?: Bookmark[];
  vocabulary?: VocabularyCard[];
  conceptProgress?: ConceptProgress[];
  lessonResume?: import("./concepts.ts").LessonResume;
  videoResume?: import("./concepts.ts").VideoResume;
  mockExams?: MockExamResult[];
  activeExam?: ActiveMockExam;
  activePractice?: import("./practice-draft.ts").PracticeDraft;
}
