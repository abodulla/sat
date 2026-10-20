import raw from "./questions.json";
import type { Question } from "./core";

export const questions = raw as Question[];
export type PublicQuestion = Omit<Question, "correct" | "explanation">;
export function publicQuestion(q: Question): PublicQuestion {
  const { correct: _correct, explanation: _explanation, ...publicData } = q;
  return publicData;
}
export function selectQuestions(
  section: string,
  category: string,
  count: number,
  difficulty = "all",
) {
  const pool = questions.filter(
    (q) =>
      (section === "all" || q.section === section) &&
      (category === "all" || q.category === category) &&
      (difficulty === "all" || q.difficulty.toLowerCase() === difficulty),
  );
  // Fisher–Yates: every available question can be selected.
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled
    .slice(0, Math.min(Math.max(1, count), 27))
    .map(publicQuestion);
}
