import type { CuratedSatForm } from "./published-sat-forms.ts";

/** Temporary testing form using only SAT Studio's original authored question bank.
 *  The date is the demo's creation date, not an official SAT administration.
 *  Fixed IDs ensure standalone modules match the full exam.
 */
export const DEMO_SAT_FORM:CuratedSatForm={
  id:"studio-demo-form-a",
  title:"SAT Studio Demo · Form A",
  examDate:"2026-12-08",
  region:"International",
  formCode:"A",
  demo:true,
  rightsReview:"SAT Studio original authored phase3 questions; temporary demo for student testing.",
  questionSets:[
    ["studio-rw-024","studio-rw-061","studio-rw-004","studio-rw-038","studio-rw-014","studio-rw-009","studio-rw-060","studio-rw-030","studio-rw-020","studio-rw-049","studio-rw-047","studio-rw-042","studio-rw-046","studio-rw-053","studio-rw-010","studio-rw-052","studio-rw-032","studio-rw-018","studio-rw-022","studio-rw-002","studio-rw-035","studio-rw-008","studio-rw-012","studio-rw-027","studio-rw-045","studio-rw-006","studio-rw-019"],
    ["studio-rw-016","studio-rw-036","studio-rw-057","studio-rw-039","studio-rw-068","studio-rw-025","studio-rw-065","studio-rw-063","studio-rw-023","studio-rw-021","studio-rw-017","studio-rw-034","studio-rw-003","studio-rw-056","studio-rw-048","studio-rw-059","studio-rw-031","studio-rw-005","studio-rw-054","studio-rw-051","studio-rw-011","studio-rw-037","studio-rw-013","studio-rw-041","studio-rw-050","studio-rw-001","studio-rw-029"],
    ["studio-math-017","studio-math-015","studio-math-012","studio-numeric-002","studio-math-005","studio-math-053","studio-math-023","studio-numeric-021","studio-math-007","studio-math-021","studio-math-001","studio-numeric-010","studio-math-018","studio-math-029","studio-math-038","studio-numeric-016","studio-math-016","studio-math-045","studio-math-009","studio-numeric-013","studio-math-040","studio-numeric-001"],
    ["studio-math-052","studio-math-013","studio-math-019","studio-numeric-015","studio-math-010","studio-math-031","studio-math-022","studio-numeric-012","studio-math-002","studio-math-027","studio-math-039","studio-numeric-022","studio-math-061","studio-math-024","studio-math-020","studio-numeric-008","studio-math-003","studio-math-011","studio-math-014","studio-numeric-004","studio-math-043","studio-numeric-006"]
  ],
};
