import type { CuratedSatForm } from "./published-sat-forms.ts";

/** Independent practice form using SAT Studio’s protected original question bank.
 *  The stored ID and demo flag preserve existing attempts and identify studio content.
 *  Fixed IDs ensure standalone modules match the full exam.
 */
export const DEMO_SAT_FORM:CuratedSatForm={
  id:"studio-demo-form-a",
  title:"SAT Studio Practice · Form A",
  examDate:"2026-12-08",
  region:"International",
  formCode:"A",
  demo:true,
  rightsReview:"SAT Studio original exam-only questions; independent practice form A.",
  questionSets:[
    ["exam-read-025","exam-read-005","exam-read-013","exam-read-033","exam-read-039","exam-read-026","exam-read-052","exam-read-057","exam-read-048","exam-read-022","exam-read-029","exam-read-015","exam-read-020","exam-read-009","exam-read-019","exam-read-037","exam-read-055","exam-read-042","exam-read-017","exam-read-050","exam-read-060","exam-read-056","exam-read-011","exam-read-002","exam-read-065","exam-read-064","exam-read-031"],
    ["exam-read-045","exam-read-059","exam-read-058","exam-read-027","exam-read-010","exam-read-038","exam-read-030","exam-read-061","exam-read-007","exam-read-006","exam-read-036","exam-read-054","exam-read-003","exam-read-047","exam-read-012","exam-read-068","exam-read-034","exam-read-051","exam-read-035","exam-read-049","exam-read-040","exam-read-024","exam-read-008","exam-read-023","exam-read-062","exam-read-043","exam-read-016"],
    ["exam-math-030","exam-math-013","exam-math-018","exam-numeric-013","exam-math-012","exam-math-043","exam-math-016","exam-numeric-011","exam-math-031","exam-math-015","exam-math-009","exam-numeric-020","exam-math-020","exam-math-017","exam-math-003","exam-numeric-001","exam-math-014","exam-math-023","exam-math-039","exam-numeric-003","exam-math-038","exam-numeric-008"],
    ["exam-math-021","exam-math-027","exam-math-007","exam-numeric-019","exam-math-028","exam-math-019","exam-math-037","exam-numeric-004","exam-math-006","exam-math-010","exam-math-044","exam-numeric-007","exam-math-002","exam-math-026","exam-math-036","exam-numeric-006","exam-math-045","exam-math-032","exam-math-011","exam-numeric-012","exam-math-005","exam-numeric-014"],
  ],
};
