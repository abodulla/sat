import { workspaceRevision } from "../domain/workspace-revisions.ts";
import type { ReviewItem } from "../domain/types.ts";

/** Stable for the captured question, regardless of response or learner. */
export function questionVersion(item: ReviewItem) {
  return workspaceRevision([
    item.id,
    item.section,
    item.category,
    item.skill,
    item.passage,
    item.prompt,
    item.options,
    item.answerType,
    item.numericAnswer ?? item.correct,
    item.explanation,
    "diagram" in item ? item.diagram : null,
  ]);
}

/** Match a lesson to its source even after the key has been revised. */
export function originalVersion(
  room: import("../academy.ts").Classroom,
  attempt: string,
  item: ReviewItem,
) {
  const ledger = (
    room as { academic?: import("../domain/academic-review.ts").Ledger }
  ).academic;
  return (
    ledger?.corrections
      .flatMap((c) => c.impacts)
      .find((i) => i.attempt === attempt && i.item.id === item.id)?.version ??
    questionVersion(item)
  );
}
