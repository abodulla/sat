import { SAT_SKILLS, type SatSkill } from "./sat-skills.ts";

// Only metadata for the pre-skill history format. Never import a keyed bank in a client component.
const legacyIds: Partial<Record<SatSkill, string[]>> = {
  "words-context": ["studio-rw-001", "studio-rw-002", "studio-rw-003", "studio-rw-004", "studio-rw-005", "studio-rw-006", "studio-rw-064", "exam-read-001", "exam-read-002", "exam-read-003", "exam-read-004", "exam-read-005", "exam-read-006", "exam-read-007", "exam-read-008"],
  "text-structure-purpose": ["studio-rw-007", "studio-rw-008", "studio-rw-009", "studio-rw-010", "studio-rw-011", "studio-rw-062", "exam-read-009", "exam-read-010", "exam-read-011", "exam-read-012", "exam-read-013", "exam-read-014"],
  "cross-text": ["studio-rw-012", "studio-rw-013", "studio-rw-014", "studio-rw-015", "studio-rw-016", "studio-rw-063", "exam-read-015", "exam-read-016", "exam-read-017", "exam-read-018", "exam-read-019"],
  "central-ideas": ["studio-rw-017", "studio-rw-018", "studio-rw-019", "studio-rw-030", "studio-rw-066", "exam-read-020", "exam-read-021", "exam-read-022", "exam-read-023"],
  "inferences": ["studio-rw-020", "studio-rw-021", "studio-rw-022", "studio-rw-029", "exam-read-024", "exam-read-025", "exam-read-026", "exam-read-027", "exam-read-028"],
  "textual-evidence": ["studio-rw-023", "studio-rw-024", "studio-rw-025", "studio-rw-065", "exam-read-029", "exam-read-030", "exam-read-031", "exam-read-032"],
  "quantitative-evidence": ["studio-rw-026", "studio-rw-027", "studio-rw-028", "studio-rw-031", "exam-read-033", "exam-read-034", "exam-read-035", "exam-read-036"],
  "transitions": ["studio-rw-032", "studio-rw-033", "studio-rw-034", "studio-rw-035", "studio-rw-036", "studio-rw-037", "studio-rw-045", "studio-rw-068", "exam-read-037", "exam-read-038", "exam-read-039", "exam-read-040", "exam-read-041", "exam-read-042", "exam-read-043", "exam-read-044"],
  "rhetorical-synthesis": ["studio-rw-038", "studio-rw-039", "studio-rw-040", "studio-rw-041", "studio-rw-042", "studio-rw-043", "studio-rw-044", "studio-rw-067", "exam-read-045", "exam-read-046", "exam-read-047", "exam-read-048", "exam-read-049", "exam-read-050"],
  "boundaries": ["studio-rw-046", "studio-rw-047", "studio-rw-048", "studio-rw-049", "studio-rw-050", "studio-rw-051", "studio-rw-058", "studio-rw-061", "exam-read-051", "exam-read-052", "exam-read-053", "exam-read-054", "exam-read-055", "exam-read-056", "exam-read-057", "exam-read-058", "exam-read-059"],
  "form-structure-sense": ["studio-rw-052", "studio-rw-053", "studio-rw-054", "studio-rw-055", "studio-rw-056", "studio-rw-057", "studio-rw-059", "studio-rw-060", "exam-read-060", "exam-read-061", "exam-read-062", "exam-read-063", "exam-read-064", "exam-read-065", "exam-read-066", "exam-read-067", "exam-read-068"],
  "linear-one": ["studio-math-001", "studio-math-002", "studio-math-003", "studio-numeric-002", "exam-math-001", "exam-math-002", "exam-math-003", "exam-numeric-001", "exam-numeric-002"],
  "linear-two": ["studio-math-004", "studio-math-005", "studio-math-006", "studio-numeric-003", "studio-numeric-007", "exam-math-004", "exam-math-005", "exam-math-006", "exam-numeric-003"],
  "linear-functions": ["studio-math-007", "studio-math-008", "studio-math-009", "studio-numeric-001", "exam-math-007", "exam-math-008", "exam-math-009", "exam-numeric-005"],
  "linear-systems": ["studio-math-010", "studio-math-011", "studio-math-012", "studio-numeric-004", "studio-numeric-006", "exam-math-010", "exam-math-011", "exam-math-012", "exam-numeric-004"],
  "linear-inequalities": ["studio-math-013", "studio-math-014", "studio-math-015", "studio-numeric-005", "exam-math-013", "exam-math-014", "exam-math-015", "exam-numeric-006"],
  "equivalent-expressions": ["studio-math-016", "studio-math-017", "studio-math-018", "studio-math-026", "studio-numeric-010", "studio-numeric-014", "exam-math-016", "exam-math-017", "exam-math-018", "exam-math-019", "exam-math-020", "exam-numeric-011"],
  "nonlinear-equations": ["studio-math-019", "studio-math-020", "studio-math-021", "studio-math-022", "studio-math-028", "studio-numeric-009", "studio-numeric-012", "exam-math-021", "exam-math-022", "exam-math-023", "exam-math-024", "exam-math-025", "exam-numeric-007", "exam-numeric-008", "exam-numeric-012"],
  "nonlinear-functions": ["studio-math-023", "studio-math-024", "studio-math-025", "studio-math-027", "studio-math-029", "studio-numeric-008", "studio-numeric-011", "studio-numeric-013", "exam-math-026", "exam-math-027", "exam-math-028", "exam-math-029", "exam-math-030", "exam-numeric-009", "exam-numeric-010"],
  "ratios-rates": ["studio-math-030", "studio-math-031", "studio-math-060", "studio-numeric-016", "exam-math-031", "exam-math-038", "exam-numeric-014"],
  "percentages": ["studio-math-032", "studio-math-033", "studio-math-059", "studio-numeric-017", "exam-math-032", "exam-numeric-013"],
  "one-variable-data": ["studio-math-034", "studio-math-035", "studio-math-058", "studio-numeric-015", "exam-math-033", "exam-numeric-016"],
  "two-variable-data": ["studio-math-036", "studio-math-037", "studio-math-062", "studio-numeric-019", "exam-math-034"],
  "probability": ["studio-math-038", "studio-math-055", "studio-math-056", "studio-numeric-018", "exam-math-035", "exam-numeric-015"],
  "inference-margin": ["studio-math-039", "studio-math-041", "studio-math-057", "exam-math-036"],
  "statistical-claims": ["studio-math-040", "studio-math-042", "studio-math-061", "exam-math-037"],
  "area-volume": ["studio-math-043", "studio-math-044", "studio-math-054", "studio-numeric-020", "exam-math-039", "exam-math-040", "exam-numeric-017"],
  "lines-angles-triangles": ["studio-math-045", "studio-math-046", "studio-math-047", "studio-numeric-021", "exam-math-041", "exam-math-042", "exam-numeric-018"],
  "right-triangles-trig": ["studio-math-048", "studio-math-049", "studio-math-050", "studio-numeric-022", "studio-numeric-024", "exam-math-043", "exam-math-044", "exam-numeric-020"],
  "circles": ["studio-math-051", "studio-math-052", "studio-math-053", "studio-numeric-023", "exam-math-045", "exam-math-046", "exam-numeric-019"],
};
const byId = new Map<string, SatSkill>();
for (const {id} of SAT_SKILLS)
  for (const item of legacyIds[id] ?? []) byId.set(item, id);

export function reviewSkill(q:{id?:unknown;category?:unknown;section?:unknown;skill?:unknown}) {
  const key = typeof q.id === "string" ? q.id : "";
  const id = byId.get(key) ?? /^(?:mastery|diagnostic|practice)-([a-z-]+)-\d+$/.exec(key)?.[1] ?? q.skill;
  return SAT_SKILLS.find(s=>s.id===id && s.domain===q.category && s.section===q.section)?.id;
}
export function skillLabel(skill?:string) {
  return SAT_SKILLS.find(s=>s.id===skill)?.label;
}
