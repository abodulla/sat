import type { ReviewItem, Section } from "./types.ts";


export type ExamFormat = "compact" | "sat-practice" | "adaptive-practice" | "sat-adaptive";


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
  review: ReviewItem[];
}
export interface MockExamResult {
  format?: ExamFormat;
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
  id: string;
  startedAt: string;
  serverNow: string;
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
    questions: ExamPublicQuestion[];
    answers: Record<string, number | string>;
  } | null;
  result: MockExamResult | null;
}
