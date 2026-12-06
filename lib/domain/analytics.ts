import { RW_CATEGORIES, MATH_CATEGORIES, type Data } from "./types.ts";
import { completedLearningSessions } from "./learning-evidence.ts";
export function totalsByCategory(data: Data) {
  const totals: Record<string, { wrong: number; seen: number; right: number }> =
    Object.create(null);
  for (const c of [...RW_CATEGORIES, ...MATH_CATEGORIES])
    totals[c] = { wrong: 0, seen: 0, right: 0 };
  for (const t of data.tests)
    for (const c of RW_CATEGORIES)
      totals[c].wrong += Math.max(0, Number(t.mistakes?.[c]) || 0);
  for (const session of completedLearningSessions(data))
    for (const [cat, stat] of Object.entries(session.categoryStats)) {
      if (!totals[cat]) totals[cat] = { wrong: 0, seen: 0, right: 0 };
      totals[cat].seen += stat.total;
      totals[cat].right += stat.correct;
      totals[cat].wrong += stat.total - stat.correct;
    }
  return totals;
}
export function weakestArea(data: Data): string | null {
  const totals = totalsByCategory(data);
  return (
    Object.entries(totals)
      .filter(([, t]) => t.wrong > 0)
      .sort(
        (a, b) => b[1].wrong - a[1].wrong || a[0].localeCompare(b[0]),
      )[0]?.[0] || null
  );
}
export function accuracy(data: Data) {
  const all = data.practices.reduce(
    (a, p) => ({ c: a.c + p.correct, t: a.t + p.total }),
    { c: 0, t: 0 },
  );
  return all.t ? Math.round((100 * all.c) / all.t) : null;
}
export function nextRecommendation(data: Data) {
  const weakest = weakestArea(data);
  if (weakest)
    return {
      title: `Focus on ${weakest}`,
      detail: `This topic has the most recorded mistakes. Practice 5–10 targeted questions, then review every explanation.`,
      category: weakest,
    };
  if (!data.tests.length)
    return {
      title: "Set your baseline",
      detail:
        "Record your latest Bluebook SAT practice scores to unlock goal tracking and personalized insights.",
      category: "Full test",
    };
  return {
    title: "Keep building momentum",
    detail:
      "Complete a 10-question mixed practice set and record your mistakes to reveal your next focus area.",
    category: "Mixed practice",
  };
}
