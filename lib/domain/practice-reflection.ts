import type { Category } from "./types.ts";

export type Reflection = {
  note?: string;
  hint?: 1 | 2;
  revisit?: boolean;
  seconds?: number;
};
export type Reflections = Record<string, Reflection>;

export function readReflections(
  input: unknown,
  ids: string[],
): Reflections | undefined {
  if (input === undefined) return;
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    !Array.isArray(ids)
  )
    throw TypeError("Invalid practice notes.");
  const entries = Object.entries(input);
  if (entries.length > 27) throw TypeError("Too many practice notes.");
  return Object.fromEntries(
    entries.map(([id, value]) => {
      if (
        !ids.includes(id) ||
        !/^[a-z0-9_-]{1,100}$/i.test(id) ||
        !value ||
        typeof value !== "object" ||
        Array.isArray(value)
      )
        throw TypeError("Unknown practice question.");
      const { note, hint, revisit, seconds } = value;
      if (
        (note !== undefined &&
          (typeof note !== "string" || note.length > 600)) ||
        (hint !== undefined && hint !== 1 && hint !== 2) ||
        (revisit !== undefined && typeof revisit !== "boolean") ||
        (seconds !== undefined &&
          (!Number.isSafeInteger(seconds) || seconds < 0))
      )
        throw TypeError("Invalid practice reflection.");
      return [id, { note, hint, revisit, seconds }];
    }),
  );
}

// These prompts use only the published domain. No answers or protected forms.
const prompts: Record<Category, [string, string]> = {
  "Craft & Structure": [
    "Read the sentence on either side of the highlighted idea. What job does it do?",
    "Replace each choice with a short paraphrase. Which one preserves the author’s tone and purpose?",
  ],
  "Information & Ideas": [
    "State the claim in your own words. Locate a detail that directly supports it.",
    "Compare the two closest options. Discard any extra claim you cannot support with the text or data.",
  ],
  "Expression of Ideas": [
    "Identify the writer’s goal and the relationship between the two ideas.",
    "Try each option in context. Which one achieves that goal without changing the meaning?",
  ],
  "Standard English Conventions": [
    "Find the main subject and verb. Mark where each complete clause ends.",
    "Read each option without extra descriptive phrases. Check agreement and how the clauses connect.",
  ],
  Algebra: [
    "Name the unknown and translate each condition into an equation or inequality.",
    "Isolate the target quantity. Substitute two plausible choices into the original conditions to check them.",
  ],
  "Advanced Math": [
    "Identify the expression you need. Look for a useful factor or substitution.",
    "Compare equivalent forms and test candidate solutions against the original expression and its domain.",
  ],
  "Problem Solving & Data Analysis": [
    "Identify the relevant group and the units. What is the reference quantity?",
    "Estimate the likely range first. Compare choices using the same units and denominator.",
  ],
  "Geometry & Trigonometry": [
    "Sketch the figure and label the given lengths and angles. Mark the target.",
    "Write the relationship that connects those labels. Check whether the requested units are linear, square or cubic.",
  ],
};
export function practiceHints(category: Category) {
  return prompts[category];
}
