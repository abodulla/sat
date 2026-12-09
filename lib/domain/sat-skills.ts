import {
  MATH_CATEGORIES,
  RW_CATEGORIES,
  type Category,
  type Section,
} from "./types.ts";

/** SAT Studio labels for the skills in College Board's published content domains. */
export const SAT_SKILLS_BY_DOMAIN = {
  "Craft & Structure": {
    "words-context": "Words in context",
    "text-structure-purpose": "Text structure and purpose",
    "cross-text": "Cross-text connections",
  },
  "Information & Ideas": {
    "central-ideas": "Central ideas and details",
    inferences: "Inferences",
    "textual-evidence": "Textual evidence",
    "quantitative-evidence": "Quantitative evidence",
  },
  "Expression of Ideas": {
    "rhetorical-synthesis": "Rhetorical synthesis",
    transitions: "Transitions",
  },
  "Standard English Conventions": {
    boundaries: "Sentence boundaries",
    "form-structure-sense": "Form, structure, and sense",
  },
  Algebra: {
    "linear-one": "Linear equations in one variable",
    "linear-two": "Linear equations in two variables",
    "linear-functions": "Linear functions",
    "linear-systems": "Systems of linear equations",
    "linear-inequalities": "Linear inequalities",
  },
  "Advanced Math": {
    "equivalent-expressions": "Equivalent expressions",
    "nonlinear-equations": "Nonlinear equations and systems",
    "nonlinear-functions": "Nonlinear functions",
  },
  "Problem Solving & Data Analysis": {
    "ratios-rates": "Ratios, rates, and units",
    percentages: "Percentages",
    "one-variable-data": "One-variable data",
    "two-variable-data": "Two-variable data",
    probability: "Probability and conditional probability",
    "inference-margin": "Inference and margin of error",
    "statistical-claims": "Observational studies and experiments",
  },
  "Geometry & Trigonometry": {
    "area-volume": "Area and volume",
    "lines-angles-triangles": "Lines, angles, and triangles",
    "right-triangles-trig": "Right triangles and trigonometry",
    circles: "Circles",
  },
} as const satisfies Record<Category, Record<string, string>>;

type SkillsByDomain = typeof SAT_SKILLS_BY_DOMAIN;
export type SatSkill = {
  [Domain in Category]: keyof SkillsByDomain[Domain];
}[Category];

export const SAT_SKILLS = [...RW_CATEGORIES, ...MATH_CATEGORIES].flatMap(
  (domain) =>
    Object.entries(SAT_SKILLS_BY_DOMAIN[domain]).map(([id, label]) => ({
      id: id as SatSkill,
      label,
      domain,
      section: (RW_CATEGORIES.some((category) => category === domain)
        ? "rw"
        : "math") as Section,
    })),
);

export function satSkills(section = "all", domain = "all") {
  return SAT_SKILLS.filter(
    (skill) =>
      (section === "all" || skill.section === section) &&
      (domain === "all" || skill.domain === domain),
  );
}
