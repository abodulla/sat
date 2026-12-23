import type { Data, ReviewItem } from "./types.ts";
import { completedLearningSessions } from "./learning-evidence.ts";

/** Completed-only SAT mistake feed; no active exam state or hidden question
 * answers are consulted. The source and date are stable for UI review and
 * contextual coaching, even if practice and exam histories are interleaved.
 */
export type CompletedMistake = {
  review: ReviewItem;
  session: {
    id: string;
    date: string;
    source: "practice" | "sat-exam";
  };
};

export function completedMistakes(
  data: Pick<Data, "practices" | "mockExams">,
  includeAssisted = false,
): CompletedMistake[] {
  const result: CompletedMistake[] = [];
  for (const session of completedLearningSessions(data)) {
    for (const review of session.review) {
      if (!review.isCorrect || review.guessed===true || review.reviewRequested===true || (includeAssisted && review.assisted))
        result.push({
          review,
          session: {id:session.id,date:session.date,source:session.source},
        });
    }
  }
  return result.sort((a,b)=>
    Date.parse(b.session.date)-Date.parse(a.session.date) ||
    a.session.id.localeCompare(b.session.id) ||
    a.review.id.localeCompare(b.review.id));
}


/** Filters only the already-completed, learner-visible mistake feed. */
export type MistakeSourceFilter = "all" | CompletedMistake["session"]["source"];
export type MistakeSectionFilter = "all" | "rw" | "math";
export type ReviewFilter = "all" | "incorrect" | "guessed" | "requested" | "assisted";
export type MistakeNotebookFilters = {
  kind?: ReviewFilter;
  category: string;
  section: MistakeSectionFilter;
  source: MistakeSourceFilter;
  query: string;
};

export function filterCompletedMistakes(
  entries: readonly CompletedMistake[],
  filters: MistakeNotebookFilters,
): CompletedMistake[] {
  const search = filters.query.trim().toLocaleLowerCase("en-US");
  return entries.filter(({ review, session }) =>
    (!filters.kind || filters.kind === "all" ||
      (filters.kind === "incorrect" && !review.isCorrect) ||
      (filters.kind === "guessed" && review.guessed) ||
      (filters.kind === "requested" && review.reviewRequested) ||
      (filters.kind === "assisted" && review.assisted)) &&
    (filters.category === "all" || review.category === filters.category) &&
    (filters.section === "all" || review.section === filters.section) &&
    (filters.source === "all" || session.source === filters.source) &&
    (!search || review.prompt.toLocaleLowerCase("en-US").includes(search))
  );
}

export function summarizeCompletedMistakes(entries: readonly CompletedMistake[]) {
  return {
    totalQuestions: entries.length,
    sessions: new Set(entries.map(({ session }) => session.source + ":" + session.id)).size,
    examMistakes: entries.filter(({ session }) => session.source === "sat-exam").length,
    practiceMistakes: entries.filter(({ session }) => session.source === "practice").length,
  };
}

/** Clamps stale page indices after filters or incoming workspace data change. */
export function paginateCompletedMistakes<T>(
  entries: readonly T[],
  requestedPage: number,
  pageSize = 10,
): { entries: T[]; page: number; pageCount: number } {
  const size = Number.isFinite(pageSize) ? Math.max(1, Math.floor(pageSize)) : 10;
  const pageCount = Math.max(1, Math.ceil(entries.length / size));
  const page = Number.isFinite(requestedPage)
    ? Math.min(pageCount, Math.max(1, Math.floor(requestedPage)))
    : 1;
  return {
    entries: entries.slice((page - 1) * size, page * size),
    page,
    pageCount,
  };
}
