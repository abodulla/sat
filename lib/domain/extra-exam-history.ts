import type { ExtraAttempt, ExtraReview } from "./extra-exam-practice.ts";

/** A graded review belongs to a completed attempt, not to the public question feed. */
export type SavedExtraAttempt = ExtraAttempt & {
  review?: ExtraReview[];
};
export type ExtraAttemptSummary = ExtraAttempt & {
  reviewAvailable: boolean;
};

/** Historical submissions pre-dating review storage remain readable as summaries. */
export function summarizeExtraAttempt(record: SavedExtraAttempt): ExtraAttemptSummary {
  const { review, ...summary } = record;
  return { ...summary, reviewAvailable: Array.isArray(review) };
}
export function validExtraAttemptId(input: unknown): input is string {
  return typeof input === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input);
}
