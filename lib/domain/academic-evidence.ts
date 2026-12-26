import type { ClassAssignment } from "../academy.ts";
import type { ReviewItem } from "./types.ts";

/** Check this again at read and at commit. Missing activities never release. */
export function released(activity?: ClassAssignment, now = Date.now()) {
  return (
    !!activity &&
    (!activity.withholdSolutions ||
      (!!activity.releaseAt && Date.parse(activity.releaseAt) <= now))
  );
}

/** Necessary but not sufficient. Callers also verify provenance, timing and novelty. */
export function independent(item: ReviewItem) {
  return (
    !item.assisted &&
    !item.guessed &&
    !item.reviewRequested &&
    (item.answerType === "numeric"
      ? !!item.numericResponse?.trim()
      : Number.isInteger(item.selected) &&
        item.selected >= 0 &&
        item.selected < item.options.length)
  );
}
