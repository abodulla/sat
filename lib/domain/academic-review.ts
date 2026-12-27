import type { ReviewItem } from "./types.ts";

export type Source = "practice" | "exam" | "classroom";
export type Answer = {
  source: Source;
  attempt: string;
  assignment?: string;
  date: string;
  version: string;
  item: ReviewItem;
  score: number;
  total: number;
};
export type Impact = Answer & { updated: ReviewItem; after: number };
export type Decision =
  "submitted" | "assigned" | "accepted" | "rejected" | "applied" | "reversed";
export type ReviewEvent = {
  state: Decision;
  at: string;
  reason: string;
  by: string;
};
export type Dispute = {
  id: string;
  student: string;
  answer: Answer;
  evidence: string;
  history: ReviewEvent[];
  reviewer?: string;
};
export type Correction = {
  id: string;
  dispute: string;
  revision: number;
  by: string;
  at: string;
  reason: string;
  reverseOf?: string;
  impacts: Impact[];
};
export type Ledger = {
  cases: Dispute[];
  corrections: Correction[];
  // Retain proof only for submitted cases after the short-lived receipt expires.
  receipts?: Record<string, { fingerprint: string; submittedAt: number }>;
};
export type Board = {
  unavailable?: boolean;
  scopes: { id: string; name: string }[];
  scope: string;
  reviewer: boolean;
  isolated: boolean;
  choices: Answer[];
  cases: (Omit<Dispute, "student" | "reviewer"> & {
    mine: boolean;
    awaitingLearner: boolean;
  })[];
  revisions: {
    id: string;
    dispute: string;
    revision: number;
    reason: string;
    at: string;
  }[];
};
export type Preview = {
  version: string;
  originalKey: string;
  effects: {
    practice: number;
    exam: number;
    classroom: number;
    unaffected: number;
    unchanged: number;
    mistakesBefore: number;
    mistakesAfter: number;
    masteryRecords: number;
    lessons: number;
    checks: number;
    baselineBefore: number;
    baselineAfter: number;
    students: number;
    center: boolean;
    renewals: number | null;
  };
  token: string;
  changes: Pick<
    Impact,
    "source" | "attempt" | "score" | "after" | "total" | "date"
  >[];
  key: string;
  reason: string;
  revision: number;
  dispute: string;
  reverseOf?: string;
};
