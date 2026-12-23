import { isAssisted, type Reflections } from "./domain/practice-reflection.ts";
import type { Question, ReviewItem } from "./core";

export type Submission = {
  reviewRequested?: boolean;
  assisted?: boolean;
  guessed?: boolean;
  id: string;
  answer: number;
};
export type GradeResult = {
  correct: number;
  total: number;
  review: ReviewItem[];
  categoryStats: Record<string, { correct: number; total: number }>;
};
export function gradePractice(
  questionBank: Question[],
  answers: Submission[],
  reflections?: Reflections,
): GradeResult {
  if (!Array.isArray(answers) || answers.length < 1 || answers.length > 27)
    throw Error("Submit 1–27 answers.");
  const seen = new Set<string>();
  const review: ReviewItem[] = [];
  for (const submitted of answers) {
    if (
      !submitted ||
      typeof submitted.id !== "string" ||
      !Number.isInteger(submitted.answer)
    )
      throw Error("Invalid answer format.");
    const q = questionBank.find((x) => x.id === submitted.id);
    if (!q || seen.has(q.id)) throw Error("Invalid or duplicate question.");
    seen.add(q.id);
    if (submitted.answer < -1 || submitted.answer >= q.options.length)
      throw Error("Invalid answer choice.");
    const detail = reflections?.[q.id];
    if (detail?.compare?.some((index) => index >= q.options.length))
      throw Error("Invalid comparison choice.");
    const selected = submitted.answer;
    review.push({
      id: q.id,
      section: q.section,
      category: q.category,
      ...(q.skill ? { skill: q.skill } : {}),
      ...(isAssisted(submitted, detail) ? { assisted: true } : {}),
      passage: q.passage,
      prompt: q.prompt,
      options: q.options,
      selected,
      correct: q.correct,
      explanation: q.explanation,
      isCorrect: selected === q.correct,
      ...(submitted.reviewRequested === true || detail?.revisit
        ? { reviewRequested: true }
        : {}),
      ...(submitted.guessed === true ? { guessed: true } : {}),
    });
  }
  const categoryStats: Record<string, { correct: number; total: number }> = {};
  for (const q of review) {
    categoryStats[q.category] ??= { correct: 0, total: 0 };
    categoryStats[q.category].total++;
    if (q.isCorrect) categoryStats[q.category].correct++;
  }
  return {
    correct: review.filter((q) => q.isCorrect).length,
    total: review.length,
    review,
    categoryStats,
  };
}
