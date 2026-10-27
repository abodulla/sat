import type { Data } from "./types.ts";
/** Verified recovery requires new, different practice questions after the latest error.
 * This is internal formative feedback, never an official exam score prediction.
 */
export type MasteryRecovery = {
  section: "rw" | "math";
  category: string;
  lastMistakeAt: string;
  mistakenQuestionId: string;
  newCorrect: number;
  required: number;
  status: "needs-retry" | "building" | "verified";
};
export function masteryRecoveryCycles(
  data: Pick<Data, "practices">,
  required = 5,
): MasteryRecovery[] {
  const results = new Map<string, MasteryRecovery & {seen: Set<string>}>();
  const ordered = [...data.practices]
    .filter(p=> Number.isFinite(Date.parse(p.date)))
    .sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
  for (const practice of ordered) {
    for (const review of practice.review ?? []) {
      if (!review || !["rw","math"].includes(review.section) ||
          !review.category || typeof review.isCorrect !== "boolean" ||
          typeof review.id !== "string") continue;
      const key = JSON.stringify([review.section,review.category]);
      if (!review.isCorrect) {
        results.set(key,{
          section:review.section,category:review.category,
          lastMistakeAt:practice.date,mistakenQuestionId:review.id,
          newCorrect:0,required,status:"needs-retry",seen:new Set(),
        });
      } else {
        const cycle = results.get(key);
        if (!cycle || cycle.mistakenQuestionId===review.id || cycle.seen.has(review.id)) continue;
        cycle.seen.add(review.id);
        cycle.newCorrect += 1;
        cycle.status = cycle.newCorrect >= required ? "verified" : "building";
      }
    }
  }
  return [...results.values()].map(({seen:_seen,...rest})=>rest)
    .sort((a,b)=>Number(a.status==="verified")-Number(b.status==="verified")
      || a.newCorrect-b.newCorrect || a.category.localeCompare(b.category));
}
