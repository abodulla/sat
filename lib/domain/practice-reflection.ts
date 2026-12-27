import type { SatSkill } from "./sat-skills.ts";
import type { Category, PracticeRecord, ReviewItem } from "./types.ts";

export type Confidence = "low" | "medium" | "high";
export type Reflection = {
  confidence?: Confidence;
  note?: string;
  hint?: 1 | 2;
  /** Elapsed session seconds at each hint, in reveal order. */
  hintAt?: number[];
  selfHelp?: boolean;
  compare?: [number, number];
  /** Clearing the comparison panel does not restore independent credit. */
  compared?: true;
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
      const { note, hint, revisit, seconds, hintAt, selfHelp, compare, compared, confidence } = value;
      if (
        (confidence !== undefined && !["low", "medium", "high"].includes(confidence)) ||
        (note !== undefined &&
          (typeof note !== "string" || note.length > 600)) ||
        (hint !== undefined && hint !== 1 && hint !== 2) ||
        (hintAt !== undefined &&
          (!Array.isArray(hintAt) ||
            hintAt.length !== hint ||
            hintAt.some(
              (at, i) =>
                !Number.isSafeInteger(at) ||
                at < 0 ||
                (i > 0 && hintAt[i - 1] > at),
            ))) ||
        (selfHelp !== undefined && typeof selfHelp !== "boolean") ||
        (compared !== undefined && compared !== true) ||
        (compare !== undefined &&
          (!Array.isArray(compare) ||
            compare.length !== 2 ||
            compare[0] === compare[1] ||
            compare.some(
              (index) => !Number.isInteger(index) || index < 0 || index > 3,
            ))) ||
        (revisit !== undefined && typeof revisit !== "boolean") ||
        (seconds !== undefined &&
          (!Number.isSafeInteger(seconds) || seconds < 0))
      )
        throw TypeError("Invalid practice reflection.");
      return [
        id,
        {
          note,
          hint,
          revisit,
          seconds,
          ...(confidence !== undefined ? { confidence } : {}),
          ...(hintAt !== undefined ? { hintAt } : {}),
          ...(selfHelp !== undefined ? { selfHelp } : {}),
          ...(compare !== undefined ? { compare } : {}),
          ...(compared === true ? { compared } : {}),
        },
      ];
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

// The second prompt narrows the strategy to the skill without reading any key.
const skillPrompts: Record<SatSkill, string> = {
  "words-context":
    "Cover the choices and supply your own word. Which option matches its meaning and tone in this sentence?",
  "text-structure-purpose":
    "Imagine removing the indicated sentence. What would the passage lose: an example, a contrast, or a conclusion?",
  "cross-text":
    "Write one claim per text. Do the authors disagree about the evidence or about what it means?",
  "central-ideas":
    "Check that the choice covers the whole passage. Cross out options that describe only one example.",
  inferences:
    "Identify a claim that follows even if you know nothing else about the topic. Watch for certainty the text does not support.",
  "textual-evidence":
    "Match each part of the claim to a phrase in the evidence. Which choice supports all parts?",
  "quantitative-evidence":
    "Check the labels, time range and units. Which values demonstrate the comparison made in the claim?",
  "rhetorical-synthesis":
    "Underline what the writer wants to accomplish. Which choice uses only relevant notes and achieves that goal?",
  transitions:
    "Decide whether the next sentence gives a contrast, example, consequence or continuation. Test the transition against that relationship.",
  boundaries:
    "Can each side stand alone? Two independent clauses need a stronger boundary than a comma alone.",
  "form-structure-sense":
    "Strip out modifying phrases, then check the subject, verb, pronoun references and time frame.",
  "linear-one":
    "Collect like terms and undo operations on both sides. Substitute your candidate into the original equation.",
  "linear-two":
    "Substitute each candidate pair into the equation, or isolate one variable and compare the slope and intercept.",
  "linear-functions":
    "Separate the initial value from the change per unit. Test the rule at two different inputs.",
  "linear-systems":
    "Eliminate one variable or substitute for it. A solution must satisfy both original equations.",
  "linear-inequalities":
    "Watch the inequality sign when dividing by a negative. Check a value on each side of the boundary.",
  "equivalent-expressions":
    "Expand or factor both forms, then compare corresponding terms. A single matching input does not prove equivalence.",
  "nonlinear-equations":
    "Move terms to one side and look for factors or an isolated power. Test solutions in the original equation.",
  "nonlinear-functions":
    "Compare intercepts, turning points or growth factors with the given information. Check which quantity the question asks for.",
  "ratios-rates":
    "Find the rate for one unit. Label every conversion factor so the unwanted units cancel.",
  percentages:
    "Identify the base for each percent. For consecutive changes, apply the second factor to the updated amount.",
  "one-variable-data":
    "Put the values in order, then check which measure of center or spread the question asks about.",
  "two-variable-data":
    "Read the axes first. Distinguish an observed point from the value predicted by a model.",
  probability:
    "Restrict the sample space to any stated condition before counting favorable outcomes.",
  "inference-margin":
    "Subtract and add the margin of error to the estimate. Check that the sample represents the intended population.",
  "statistical-claims":
    "Random sampling supports generalization. Random assignment supports a causal conclusion. Which was used?",
  "area-volume":
    "List dimensions and write the formula before substituting. A scale factor acts twice on area and three times on volume.",
  "lines-angles-triangles":
    "Mark equal or supplementary angles. Look for a triangle sum or corresponding sides of similar triangles.",
  "right-triangles-trig":
    "Label opposite, adjacent and hypotenuse from the given angle. Choose the ratio linking the known and unknown sides.",
  circles:
    "Identify the center, radius and any fraction of a full turn. Check whether a given length is a radius or a diameter.",
};

export function practiceHints(
  category: Category,
  skill?: SatSkill,
): [string, string] {
  const fallback = Object.hasOwn(prompts, category)
    ? prompts[category]
    : undefined;
  if (!fallback)
    return [
      "Read the question carefully and restate what it asks.",
      "Check each candidate against all of the information provided.",
    ];
  return skill && Object.hasOwn(skillPrompts, skill)
    ? [fallback[0], skillPrompts[skill]]
    : fallback;
}

export function usedPracticeAid(detail?: Reflection) {
  return Boolean(detail?.hint || detail?.compared || detail?.compare);
}

export function isAssisted(
  item: Pick<ReviewItem, "assisted">,
  detail?: Reflection,
) {
  return item.assisted === true || usedPracticeAid(detail) || detail?.selfHelp === true;
}

/** Replay reads only the original snapshot, including retired questions.
 * Legacy imports may lack a complete ordered ID list. Never fabricate rows. */
export function replayRows(record: PracticeRecord) {
  const rows = record.review ?? [];
  const byId = new Map(rows.map((row) => [row.id, row]));
  const ids = record.questionIds;
  if (
    !Array.isArray(ids) ||
    ids.length !== rows.length ||
    byId.size !== rows.length ||
    new Set(ids).size !== rows.length ||
    ids.some((id) => !byId.has(id))
  )
    return rows;
  return ids.map((id) => byId.get(id)!);
}

/** A second tab can resume an older version of the same set. Revealed hints
 * cannot be hidden again, even if that tab submits an otherwise valid grade. */
export function retainsPracticeHints(
  draft: { id: string; reflections?: Reflections } | undefined,
  next: { id: string; reflections?: Reflections } | undefined,
) {
  if (!draft?.reflections || !next || draft.id !== next.id) return true;
  return Object.entries(draft.reflections).every(
    ([id, original]) => {
      const saved = next.reflections?.[id];
      return (saved?.hint ?? 0) >= (original.hint ?? 0) &&
        (!(original.compare || original.compared) || Boolean(saved?.compare || saved?.compared));
    },
  );
}
