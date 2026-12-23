import type { ReviewItem, Section } from "./types.ts";


export const MINI_SIZE = 5;
export type MiniExamFormat = "mini-rw" | "mini-math";
export type ExamFormat = MiniExamFormat | "compact" | "sat-practice" | "adaptive-practice" | "sat-adaptive";

export interface PublishedSatForm {
  id: string;
  title: string;
  examDate: string;
  region: "International" | "US";
  formCode: string;
  /** Temporary original-content test form, not an official SAT release. */
  demo?: true;
}
export interface PublishedSatAttempt {
  form: PublishedSatForm;
  section?: "math" | "rw";
  /** Original module index (0–3). Omitted for a full exam. */
  moduleIndex?: number;
}


export interface ActiveMockExam {
  id: string;
  accessToken: string;
  answers: Record<string, number | string>;
  questionIndex: number;
  moduleIndex?: number;
  /** Module-local flags are saved in the learner workspace, not on the exam server. */
  flaggedQuestionIds?: string[];
}
export interface MockExamModuleResult {
  index: number;
  title: string;
  section: Section;
  correct: number;
  total: number;
  seconds: number;
  timedOut: boolean;
  extended?: boolean;
  review: ReviewItem[];
}
export interface MockExamResult {
  receiptId?: string;
  format?: ExamFormat;
  publishedForm?: PublishedSatAttempt;
  id: string;
  startedAt: string;
  completedAt: string;
  correct: number;
  total: number;
  seconds: number;
  modules: MockExamModuleResult[];
}
export interface ExamPublicQuestion {
  id: string;
  section: Section;
  category: string;
  difficulty: string;
  passage: string;
  prompt: string;
  options: string[];
  answerType?: "numeric";
}
export interface MockExamView {
  format?: ExamFormat;
  publishedForm?: PublishedSatAttempt;
  id: string;
  startedAt: string;
  serverNow: string;
  canExtend?:boolean;
  /** Present only between R&W and Math on newly started SAT-length attempts. */
  breakUntil?: string;
  moduleIndex: number;
  totalModules: number;
  /** Module accuracy is hidden until the entire practice exam is complete. */
  completedModules: { title: string; correct: number | null; total: number }[];
  module: {
    title: string;
    section: Section;
    deadline: string;
    durationSeconds: number;
    extended?: boolean;
    guessedIds?: string[];
    answeredAt?: Record<string, string>;
    questions: ExamPublicQuestion[];
    answers: Record<string, number | string>;
  } | null;
  result: MockExamResult | null;
}
