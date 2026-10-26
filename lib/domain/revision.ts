import type { Data, ReviewItem } from "./types.ts";
export interface ReviewReminder {
  section: "rw" | "math";
  category: string;
  lastPracticed: string;
  dueOn: string;
  answers: number;
  consecutiveCorrect: number;
  status: "due" | "upcoming";
}
/** Heuristic spaced review only; not a validated learning or exam-score forecast. */
export function spacedReviewSchedule(
  data: Pick<Data, "practices" | "mockExams">,
  today = new Date()
): ReviewReminder[] {
  const results: {at: string; review: ReviewItem}[] = [];
  for (const practice of data.practices) {
    if (typeof practice.date !== "string" || !Number.isFinite(Date.parse(practice.date))) continue;
    for (const review of practice.review ?? []) results.push({at:practice.date,review});
  }
  for (const exam of data.mockExams ?? []) {
    if (!Number.isFinite(Date.parse(exam.completedAt))) continue;
    for (const mod of exam.modules) for (const review of mod.review)
      results.push({at:exam.completedAt,review});
  }
  const groups = new Map<string, {at: string; correct: boolean}[]>();
  for (const row of results) {
    if (!row.review || !["rw","math"].includes(row.review.section) ||
      !row.review.category || typeof row.review.isCorrect !== "boolean") continue;
    const key = JSON.stringify([row.review.section,row.review.category]);
    const entries = groups.get(key) ?? [];
    entries.push({at:row.at,correct:row.review.isCorrect});
    groups.set(key,entries);
  }
  const isoToday = Number.isFinite(today.getTime()) ? today.toISOString().slice(0,10) : new Date().toISOString().slice(0,10);
  return [...groups.entries()].map(([key, attempts]) => {
    const [section,category] = JSON.parse(key) as ["rw"|"math",string];
    const ordered = attempts.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
    let consecutiveCorrect=0;
    for (const record of ordered) {
      if (!record.correct) break;
      consecutiveCorrect++;
    }
    const interval = consecutiveCorrect >= 3 ? 7 : consecutiveCorrect >= 2 ? 3 : 1;
    const last = ordered[0].at.slice(0,10);
    const due = new Date(last+"T00:00:00Z");
    due.setUTCDate(due.getUTCDate()+interval);
    const dueOn = due.toISOString().slice(0,10);
    return {
      section,category,lastPracticed:last,dueOn,answers:ordered.length,
      consecutiveCorrect,status:dueOn<=isoToday?"due" as const:"upcoming" as const
    };
  }).sort((a,b)=>a.dueOn.localeCompare(b.dueOn) || a.category.localeCompare(b.category));
}
