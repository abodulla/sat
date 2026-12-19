import { parseMathResponse } from "./math-response.ts";
import type { Bookmark, ReviewItem } from "./types.ts";

export type SavedOutcome = "correct" | "incorrect" | "skipped";
export type SavedSort = "recent" | "oldest" | "mistakes";
export type SavedQuestionFilters = {
  list: string | null;
  section: "rw" | "math" | null;
  category: string | null;
  outcome: SavedOutcome | null;
  query: string;
  sort: SavedSort;
};

export function savedOutcome(question: ReviewItem): SavedOutcome {
  if (question.answerType === "numeric" ? !question.numericResponse?.trim() : question.selected === -1) return "skipped";
  return question.isCorrect ? "correct" : "incorrect";
}

export function filterSavedQuestions(bookmarks: readonly Bookmark[], filters: SavedQuestionFilters): Bookmark[] {
  const query = filters.query.trim().toLocaleLowerCase("en-US");
  const priority: Record<SavedOutcome, number> = { incorrect: 0, skipped: 1, correct: 2 };
  return bookmarks.filter(bookmark => {
    const question = bookmark.question;
    return (filters.list === null || bookmark.list === filters.list)
      && (filters.section === null || question.section === filters.section)
      && (filters.category === null || question.category === filters.category)
      && (filters.outcome === null || savedOutcome(question) === filters.outcome)
      && (!query || [question.prompt, question.passage, question.category, bookmark.list]
        .some(text => text.toLocaleLowerCase("en-US").includes(query)));
  }).sort((a, b) => {
    if (filters.sort === "mistakes") {
      const difference = priority[savedOutcome(a.question)] - priority[savedOutcome(b.question)];
      if (difference) return difference;
    }
    return (filters.sort === "oldest" ? a.savedAt.localeCompare(b.savedAt) : b.savedAt.localeCompare(a.savedAt))
      || a.id.localeCompare(b.id);
  });
}

/** Only grade already revealed, saved snapshots. No practice or score records are written. */
export function gradeSavedRetry(question: ReviewItem, response: number | string | null): boolean | null {
  if (question.answerType === "numeric") {
    const actual = parseMathResponse(response);
    const expected = parseMathResponse(question.numericAnswer);
    return actual === null || expected === null ? null : Math.abs(actual - expected) <= 1e-8;
  }
  if (typeof response !== "number" || !Number.isInteger(response) || response < 0 || response >= question.options.length) return null;
  return response === question.correct;
}
