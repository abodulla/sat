/**
 * Skill-level mastery analytics for completed practice and exam reviews.
 * Never treats raw accuracy as an official scaled SAT score.
 */
import { reviewSkill } from "./review-skill.ts";
export type MasteryReview = {
  skill?:string; guessed?:boolean; reviewRequested?:boolean; assisted?:boolean;
  id: string;
  section: "rw" | "math";
  category: string;
  isCorrect: boolean;
};
export type SkillMastery = {
  skill?:string;
  section: "rw" | "math";
  category: string;
  attempted: number;
  correct: number;
  accuracy: number;
  mastery: "needs-practice" | "developing" | "proficient";
  nextAction: string;
};
export function analyzeSkillMastery(reviews: readonly MasteryReview[]): SkillMastery[] {
  const groups = new Map<string, { section: "rw" | "math"; category: string; skill?:string; attempted: number; correct: number }>();
  // A repeated solution cannot turn a missed or assisted question into
  // independent evidence, regardless of the order in which records arrive.
  const distinct = new Map<string,boolean>();
  for (const review of reviews) {
    if (!review || (review.section !== "rw" && review.section !== "math") ||
      typeof review.category !== "string" || !review.category.trim() ||
      typeof review.isCorrect !== "boolean") continue;
    const category = review.category.trim();
    const skill=reviewSkill(review);
    const key = JSON.stringify([review.section, category,skill]);
    const group = groups.get(key) ?? { section: review.section, category, ...(skill?{skill}:{}), attempted: 0, correct: 0 };
    if (typeof review.id !== "string" || !review.id.trim()) continue;
    const id = JSON.stringify([key, review.id]);
    const independent = review.isCorrect && !review.guessed && !review.reviewRequested && !review.assisted;
    const prior = distinct.get(id);
    if (prior === undefined) {
      group.attempted++;
      if (independent) group.correct++;
    } else if (prior && !independent) group.correct--;
    distinct.set(id, prior !== false && independent);
    groups.set(key, group);
  }
  return [...groups.values()].map(group => {
    const accuracy = Math.round((100 * group.correct) / group.attempted);
    const mastery: SkillMastery["mastery"] = group.attempted >= 8 && accuracy >= 85 ? "proficient"
      : group.attempted >= 5 && accuracy >= 65 ? "developing" : "needs-practice";
    return {
      ...group, accuracy, mastery,
      nextAction: mastery === "proficient"
        ? "Maintain with a short mixed review."
        : mastery === "developing"
          ? "Review missed rules, then complete five new questions."
          : "Study the underlying concept, then try five guided questions."
    };
  }).sort((a, b) => {
    const rank = { "needs-practice": 0, developing: 1, proficient: 2 };
    return rank[a.mastery] - rank[b.mastery] ||
      a.accuracy - b.accuracy || a.attempted - b.attempted ||
      a.category.localeCompare(b.category);
  });
}
export function nextPracticeSkill(reviews: readonly MasteryReview[]): SkillMastery | null {
  return analyzeSkillMastery(reviews)[0] ?? null;
}
