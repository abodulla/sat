import { reject } from "../server/errors.ts";
export const suggestions = [
  "More examples",
  "More practice",
  "More discussion",
] as const;
export type Survey = {
  id: string;
  from: string;
  to: string;
  closed: boolean;
  // Opaque per-survey enrollment keys, with no response values or ordering.
  eligibility: Record<string, boolean>;
  // Only aggregate counters. No raw ballots, timestamps or free text.
  totals: { clarity: number; pacing: number; suggestions: number[] };
};
export function respond(
  s: Survey,
  token: string,
  data: Record<string, unknown>,
) {
  if (s.closed || !Object.hasOwn(s.eligibility, token))
    reject("Feedback is unavailable.", 403);
  if (s.eligibility[token]) reject("Your feedback was already recorded.", 409);
  function rating(v: unknown) {
    if (typeof v !== "string" || !/^([1-5])$/.test(v))
      reject("Choose a rating from 1 to 5.");
    return Number(v);
  }
  const clarity = rating(data.clarity),
    pacing = rating(data.pacing);
  const i = suggestions.findIndex((v) => v === data.suggestion);
  if (data.suggestion && i < 0) reject("Choose a listed suggestion.");
  s.totals.clarity += clarity;
  s.totals.pacing += pacing;
  if (i >= 0) s.totals.suggestions[i]++;
  s.eligibility[token] = true;
}
// Publish exactly once after final closure. No live counts or subgroup filters.
export function summary(s: Survey) {
  const count = Object.values(s.eligibility).filter(Boolean).length;
  return {
    id: s.id,
    from: s.from,
    to: s.to,
    closed: s.closed,
    results:
      s.closed && count >= 3
        ? {
            count,
            clarity: (s.totals.clarity / count).toFixed(1),
            pacing: (s.totals.pacing / count).toFixed(1),
            suggestions: suggestions.filter(
              (_, i) => s.totals.suggestions[i] >= 3,
            ),
          }
        : null,
  };
}
