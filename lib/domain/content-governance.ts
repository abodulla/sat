import type { MathInputQuestion } from "./math-response.ts";
import type { Question } from "./types.ts";

export type ContentGovernanceSummary = {
  totalQuestions: number;
  sections: { readingWriting: number; math: number };
  integrity: {
    duplicateIds: number;
    duplicateContent: number;
    missingPrompts: number;
    invalidOptionSets: number;
    invalidAnswerKeys: number;
    missingExplanations: number;
  };
  rights: {
    documented: number;
    reviewRequired: number;
  };
  status: "healthy" | "review-required";
  checks: string[];
};

/** Aggregate-only audit: never returns question text, answer keys, or explanations. */
export function summarizeContentGovernance(
  items: readonly (Question | MathInputQuestion)[],
): ContentGovernanceSummary {
  const ids = new Set<string>();
  const stems = new Set<string>();
  let duplicateContent=0;
  let duplicateIds = 0;
  let missingPrompts = 0;
  let invalidOptionSets = 0;
  let invalidAnswerKeys = 0;
  let missingExplanations = 0;
  let readingWriting = 0;
  let math = 0;
  let documented = 0;

  for (const item of items) {
    if (ids.has(item.id)) duplicateIds += 1;
    ids.add(item.id);
    if (!item.prompt?.trim()) missingPrompts += 1;
    const stem = (("passage" in item ? item.passage : "")+" "+item.prompt)
      .normalize("NFKC").toLowerCase().replace(/\s+/g," ").trim();
    if (stems.has(stem)) duplicateContent++;
    stems.add(stem);
    if ("section" in item) {
      if (!Array.isArray(item.options) || item.options.length !== 4 ||
          item.options.some(option=>typeof option!=="string"||!option.trim()) ||
          new Set(item.options.map(option=>option.trim().toLowerCase())).size!==4)
        invalidOptionSets++;
      if (!Number.isInteger(item.correct) || item.correct < 0 || item.correct >= (item.options?.length ?? 0))
        invalidAnswerKeys++;
    } else if (!Number.isFinite(item.answer)) invalidAnswerKeys++;
    if (!item.explanation?.trim()) missingExplanations += 1;
    if ("section" in item && item.section === "rw") readingWriting += 1;
    if (!("section" in item) || item.section === "math") math += 1;
    if ((item as Question & { rights?: unknown }).rights === "original" ||
        (item as Question & { rights?: unknown }).rights === "authorized")
      documented += 1;
  }

  const reviewRequired = items.length - documented;
  const integrityIssues = duplicateContent + duplicateIds + missingPrompts + invalidOptionSets +
    invalidAnswerKeys + missingExplanations;
  const checks = [
    integrityIssues === 0
      ? "Question structure and answer-key references passed the automated checks."
      : "Some questions need structural review before publication.",
    reviewRequired === 0
      ? "Every item has a rights declaration; source evidence still requires human verification."
      : "Rights declarations are missing for some items. Verify authorship or permission before reuse or redistribution.",
    "This report contains aggregate counts only and does not expose question text, correct answers, or explanations.",
  ];

  return {
    totalQuestions: items.length,
    sections: { readingWriting, math },
    integrity: {
      duplicateIds,duplicateContent,
      missingPrompts,
      invalidOptionSets,
      invalidAnswerKeys,
      missingExplanations,
    },
    rights: { documented, reviewRequired },
    status: integrityIssues === 0 && reviewRequired === 0
      ? "healthy"
      : "review-required",
    checks,
  };
}
