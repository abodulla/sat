/** Rounded module quotas based on College Board's published SAT content-domain proportions. */
export const SAT_RW_MODULE_1_DOMAIN_QUOTAS = {
  "Craft & Structure": 8,
  "Information & Ideas": 7,
  "Expression of Ideas": 5,
  "Standard English Conventions": 7,
} as const;
export const SAT_RW_MODULE_2_DOMAIN_QUOTAS = {
  "Craft & Structure": 7,
  "Information & Ideas": 7,
  "Expression of Ideas": 6,
  "Standard English Conventions": 7,
} as const;
export const SAT_MATH_CHOICE_MODULE_1_DOMAIN_QUOTAS = {
  "Algebra": 6,
  "Advanced Math": 6,
  "Problem Solving & Data Analysis": 2,
  "Geometry & Trigonometry": 2,
} as const;
export const SAT_MATH_CHOICE_MODULE_2_DOMAIN_QUOTAS = {
  "Algebra": 6,
  "Advanced Math": 5,
  "Problem Solving & Data Analysis": 3,
  "Geometry & Trigonometry": 2,
} as const;
export const SAT_MATH_NUMERIC_DOMAIN_QUOTAS = {
  "Algebra": 2,
  "Advanced Math": 2,
  "Problem Solving & Data Analysis": 1,
  "Geometry & Trigonometry": 1,
} as const;

export const SAT_FULL_EXAM_DOMAIN_TARGETS = [
  {
    section: "rw",
    title: "Reading & Writing",
    sourceUrl: "https://satsuite.collegeboard.org/k12-educators/about/alignment/reading",
    domains: [
      { category: "Craft & Structure", questions: 15, percentage: 28 },
      { category: "Information & Ideas", questions: 14, percentage: 26 },
      { category: "Standard English Conventions", questions: 14, percentage: 26 },
      { category: "Expression of Ideas", questions: 11, percentage: 20 },
    ],
  },
  {
    section: "math",
    title: "Math",
    sourceUrl: "https://satsuite.collegeboard.org/k12-educators/about/alignment/math",
    domains: [
      { category: "Algebra", questions: 16, percentage: 35 },
      { category: "Advanced Math", questions: 15, percentage: 35 },
      { category: "Problem Solving & Data Analysis", questions: 7, percentage: 15 },
      { category: "Geometry & Trigonometry", questions: 6, percentage: 15 },
    ],
  },
] as const;
