/** Public exam metadata only. No question text, answer keys or grading rules.
 * Safe for browser components and shared study-plan utilities.
 */
export type ExtraExam="est-i"|"act";
export type ExtraSection="literacy"|"math"|"english"|"reading"|"science";
export const EXTRA_SECTIONS:Record<ExtraExam,readonly ExtraSection[]>={
  "est-i":["literacy","math"],
  act:["english","math","reading","science"],
};
export const EXTRA_LABELS:Record<ExtraSection,string>={
  literacy:"Literacy",math:"Math",english:"English",
  reading:"Reading",science:"Science (optional)",
};

/** Presentation labels are shared by all independent exam workspaces. */
export const EXTRA_EXAM_LABELS: Record<ExtraExam, string> = {
  "est-i": "EST I",
  act: "Enhanced ACT",
};
