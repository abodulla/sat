import type { Data, ReviewItem } from "./types.ts";

export type LearningCategoryStats = Record<
  string,
  { correct: number; total: number }
>;

export type CompletedLearningSession = {
  id: string;
  date: string;
  source: "practice" | "sat-exam";
  review: ReviewItem[];
  categoryStats: LearningCategoryStats;
};

function reviewedStats(review: readonly ReviewItem[]): LearningCategoryStats {
  const stats = new Map<string, { correct: number; total: number }>();
  for (const answer of review) {
    const current = stats.get(answer.category) ?? { correct: 0, total: 0 };
    stats.set(answer.category, {
      correct: current.correct + Number(answer.isCorrect),
      total: current.total + 1,
    });
  }
  return Object.fromEntries(stats);
}

function completedReviews(value: unknown): ReviewItem[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (review): review is ReviewItem =>
      review &&
      typeof review.id === "string" &&
      review.id.length > 0 &&
      (review.section === "rw" || review.section === "math") &&
      typeof review.category === "string" &&
      review.category.trim().length > 0 &&
      typeof review.isCorrect === "boolean",
  );
}

/**
 * Shared evidence for overall learning views. Active attempts never enter this
 * projection. Legacy practice aggregates remain usable without answer reviews.
 * If an imported exam also exists as a practice record, its graded exam reviews
 * represent that sitting once; a repeated question in a different sitting is
 * still a separate observed attempt.
 */
export function completedLearningSessions(
  data: Pick<Data, "practices" | "mockExams">,
): CompletedLearningSession[] {
  const sessions: CompletedLearningSession[] = [];
  const completedExamIds = new Set<string>();
  const reviewedExamIds = new Set<string>();
  for (const exam of data.mockExams ?? []) {
    if (
      !Number.isFinite(Date.parse(exam.completedAt)) ||
      !Array.isArray(exam.modules) ||
      completedExamIds.has(exam.id)
    )
      continue;
    completedExamIds.add(exam.id);
    const review = exam.modules.flatMap((module) =>
      completedReviews(module.review),
    );
    if (review.length) reviewedExamIds.add(exam.id);
    sessions.push({
      id: exam.id,
      date: exam.completedAt,
      source: "sat-exam",
      review,
      categoryStats: reviewedStats(review),
    });
  }

  const practiceIds = new Set<string>();
  for (const practice of data.practices) {
    if (
      !Number.isFinite(Date.parse(practice.date)) ||
      reviewedExamIds.has(practice.id) ||
      practiceIds.has(practice.id)
    )
      continue;
    practiceIds.add(practice.id);
    const review = completedReviews(practice.review);
    const categoryStats = new Map(Object.entries(reviewedStats(review)));
    // These aggregates include answers from older sessions without full review
    // snapshots. Use them instead of adding them to the same reviewed answers.
    for (const [category, stats] of Object.entries(
      practice.categoryStats ?? {},
    )) {
      if (
        !category.trim() ||
        !stats ||
        !Number.isInteger(stats.correct) ||
        !Number.isInteger(stats.total) ||
        stats.total <= 0 ||
        stats.correct < 0 ||
        stats.correct > stats.total
      )
        continue;
      categoryStats.set(category, {
        correct: stats.correct,
        total: stats.total,
      });
    }
    const { category, correct, total } = practice;
    if (!categoryStats.size && category && category !== "Mixed" &&
        Number.isInteger(correct) && Number.isInteger(total) && total > 0 &&
        correct >= 0 && correct <= total) {
      categoryStats.set(category, { correct, total });
    }
    sessions.push({
      id: practice.id,
      date: practice.date,
      source: "practice",
      review,
      categoryStats: Object.fromEntries(categoryStats),
    });
  }
  return sessions;
}
