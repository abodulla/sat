import { validScore } from "./scores.ts";
import { isDateKey } from "./study.ts";
import { RW_CATEGORIES, type TestRecord } from "./types.ts";

export const REPORTED_SAT_SOURCES = [
  "Official SAT", "Bluebook practice", "Teacher trial", "Other practice test",
] as const;
export type ReportedSatSource = (typeof REPORTED_SAT_SOURCES)[number];
export type ReportedSatBaseline = {
  date: string;
  rw: number;
  math: number;
  source: ReportedSatSource;
};

export function isReportedSatSource(value: unknown): value is ReportedSatSource {
  return REPORTED_SAT_SOURCES.some(source => source === value);
}

/** Account creation accepts only a single explicitly reported result, not arbitrary history. */
export function parseReportedSatBaseline(
  value: unknown,
  // The server accepts the latest possible local calendar date worldwide.
  // The browser separately constrains input to the student's actual local date.
  latestDate = new Date(Date.now() + 14 * 3600_000).toISOString().slice(0, 10),
): ReportedSatBaseline | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => !["date", "rw", "math", "source"].includes(key))) return null;
  const { date, rw, math, source } = input;
  if (!isDateKey(date) || date > latestDate || date < "2000-01-01") return null;
  if (typeof rw !== "number" || !validScore(rw) || typeof math !== "number" || !validScore(math)) return null;
  if (!isReportedSatSource(source)) return null;
  return { date, rw, math, source };
}

export function reportedBaselineRecord(baseline: ReportedSatBaseline): TestRecord {
  return {
    id: "onboarding-baseline",
    date: baseline.date,
    rw: baseline.rw,
    math: baseline.math,
    source: "Self-reported: " + baseline.source,
    notes: "Reported during account setup; not independently verified. No domain-level mistake counts supplied.",
    // Match the existing TestRecord normalization. These contribute no recorded mistakes
    // or attempted questions to the skill analytics.
    mistakes: Object.fromEntries(RW_CATEGORIES.map(category => [category, 0])),
  };
}
