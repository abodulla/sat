import { MATH_CATEGORIES, RW_CATEGORIES, type PracticeRecord } from "./types.ts";

export const DIAGNOSTIC_SECTIONS = [
  { section: "rw", label: "Reading & Writing", categories: RW_CATEGORIES },
  { section: "math", label: "Math", categories: MATH_CATEGORIES },
] as const;
export const DIAGNOSTIC_DIFFICULTIES = ["easy", "medium"] as const;
export const DIAGNOSTIC_QUESTION_COUNT =
  (RW_CATEGORIES.length + MATH_CATEGORIES.length) * DIAGNOSTIC_DIFFICULTIES.length;

export function diagnosticBreakdown(record: PracticeRecord) {
  return DIAGNOSTIC_SECTIONS.map(({ section, label, categories }) => {
    const domains = categories.flatMap((category) => {
      const stat = record.categoryStats?.[category];
      if (!stat || !Number.isInteger(stat.correct) || !Number.isInteger(stat.total) ||
          stat.total <= 0 || stat.correct < 0 || stat.correct > stat.total) return [];
      return [{ category, correct: stat.correct, total: stat.total }];
    });
    const correct = domains.reduce((sum, domain) => sum + domain.correct, 0);
    const total = domains.reduce((sum, domain) => sum + domain.total, 0);
    return { section, label, correct, total, domains };
  });
}

export function latestDiagnostic(practices: readonly PracticeRecord[]) {
  return practices
    .filter((practice) => practice.kind === "diagnostic" && Number.isFinite(Date.parse(practice.date)))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0];
}

// Keep the short sample separate from long-term mastery and scaled SAT scores.
export function diagnosticHighlights(record: PracticeRecord) {
  const domains = record.kind === "diagnostic"
    ? diagnosticBreakdown(record).flatMap(section => section.domains)
    : [];
  const fullMarks = domains.filter(domain => domain.correct === domain.total);
  const review = domains
    .filter(domain => domain.correct < domain.total)
    .sort((a, b) => a.correct / a.total - b.correct / b.total)[0];
  return { fullMarks, review };
}
