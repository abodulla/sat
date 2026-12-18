import type { CuratedSatForm } from "./published-sat-forms.ts";

// Each pair provides two independently launchable sections. No full-length
// attempt or adaptive draw may consume the reserved bank.
function pair(index: number): CuratedSatForm {
  const moduleIds = (section: "math" | "rw", module: number) => {
    const size = section === "math" ? 22 : 27;
    return Array.from(
      { length: size },
      (_, i) =>
        "section-" +
        section +
        "-" +
        String((2 * index + module) * size + i + 1).padStart(3, "0"),
    );
  };
  return {
    id: "studio-sections-" + (index + 1),
    title: "SAT Studio · Section set " + (index + 1),
    formCode: "S" + (index + 1),
    region: "International",
    demo: true,
    examDate: "2026-12-18",
    rightsReview:
      "Original SAT Studio section practice. Independent editorial and rights review pending.",
    questionSets: [
      moduleIds("rw", 0),
      moduleIds("rw", 1),
      moduleIds("math", 0),
      moduleIds("math", 1),
    ],
  };
}
export const SECTION_PAIRS = [pair(0), pair(1)];
