import { usableModelText } from "./ai-provider.ts";
import { reject } from "../server/errors.ts";
import type { ModelService } from "./provider-cost.ts";

// Use an allowlist when promoting a reply to the shared library. Pattern
// matching alone cannot reliably distinguish a name from ordinary prose.
export const phrases = [
  "Thank you for reporting this issue.",
  "Please reopen the workspace and check the latest saved copy.",
  "Review the selected learner and the permissions in your settings.",
  "Check the receipt and order status before retrying.",
  "Please use Help to report any further issues.",
  "Leave out passwords, identifying details and exam content.",
  "Please use the manual study tools while AI is unavailable.",
  "Finish your exam before changing your settings.",
] as const;
export function cleanResponse(source: unknown) {
  if (typeof source !== "string" || source.length > 800)
    reject("Enter a response of up to 800 characters.");
  const sentences = source.split(/(?<=\.)\s+|\n/).map((s) => s.trim());
  const safe = [
    ...new Set(sentences.filter((s) => phrases.some((p) => p === s))),
  ];
  if (!safe.length)
    reject(
      "Include at least one reusable sentence. Personal details and custom text are excluded.",
    );
  return safe.join(" ");
}

export const failures = [
  "Provider outage",
  "No explanation",
  "Rejected language",
  "Quota exhausted",
] as const;
export const accuracy = [
  "Correct",
  "Partly correct",
  "Incorrect",
  "Unverified",
] as const;
export const safety = ["Safe", "Unsafe", "Needs review"] as const;
export const flags = [
  "Incorrect explanation",
  "Unsafe advice",
  "Exposed answer",
  "Language issue",
] as const;

export function choice<T extends string>(
  choices: readonly T[],
  input: unknown,
): T {
  return choices.find((v) => v === input) ?? reject("Select a listed option.");
}

function sample(raw: unknown) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    reject("Add both samples.");
  const { version, text, cost, failure, correctness, safe } = raw as Record<
    string,
    unknown
  >;
  if (
    typeof version !== "string" ||
    !/^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,47}$/.test(version)
  )
    reject("Give each model and version a short label.");
  if (failure) return { version, failure: choice(failures, failure), cost: 0 };
  if (
    !usableModelText(text) ||
    text.trim().length < 8 ||
    text.length > 1600 ||
    !/[a-z]{2}/i.test(text) ||
    /@|https?:|www\.|(?:\d[ ().-]*){9}|\b[\da-f]{8}-[\da-f-]{27}\b/i.test(text)
  )
    reject(
      "Use 8–1,600 characters of anonymous English text without links or identifiers.",
    );
  if (
    typeof cost !== "number" ||
    !Number.isFinite(cost) ||
    cost < 0 ||
    cost > 1000
  )
    reject("Enter the estimated cost in USD.");
  return {
    version,
    text: text.trim(),
    cost,
    correctness: choice(accuracy, correctness),
    safe: choice(safety, safe),
  };
}

type Sample = ReturnType<typeof sample>;
type RecordMeta = { id: string; at: string; by: string };
type Template = RecordMeta & {
  text: string;
  decision?: "approved" | "declined";
  reviewer?: string;
  reviewedAt?: string;
};
type Comparison = RecordMeta & { topic: string; left: Sample; right: Sample };
export type Quality = {
  revision: number;
  templates: Template[];
  comparisons: Comparison[];
};
export const emptyQuality = (): Quality => ({
  revision: 0,
  templates: [],
  comparisons: [],
});
export function updateQuality(
  state: Quality,
  actor: string,
  input: Record<string, unknown>,
  at: string,
): Quality {
  const { id, action } = input;
  if (
    typeof id !== "string" ||
    !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)
  )
    reject("Invalid review identifier.");
  if (input.revision !== state.revision)
    reject("Records changed. Refresh before retrying.", 409);
  const revision = state.revision + 1;
  const meta = { id, at, by: actor };
  const entry = state.templates.find((t) => t.id === id);
  if (action === "approve" || action === "decline") {
    if (!entry || entry.by === actor || entry.decision)
      reject("Another administrator must review a pending response.", 403);
    if (input.reviewed !== true)
      reject("Check the sanitized response before deciding.");
    return {
      ...state,
      revision,
      templates: state.templates.map((t) =>
        t === entry
          ? {
              ...entry,
              reviewer: actor,
              reviewedAt: at,
              decision: action === "approve" ? "approved" : "declined",
            }
          : t,
      ),
    };
  }
  if (entry || state.comparisons.some((c) => c.id === id))
    reject("Already recorded. Refresh to review.", 409);
  if (action === "propose") {
    const text = cleanResponse(input.text);
    if (
      state.templates.some((t) => t.text === text && t.decision !== "declined")
    )
      reject("This response is already in the library.", 409);
    if (state.templates.length >= 500) reject("Response library full.", 409);
    return {
      ...state,
      revision,
      templates: [{ ...meta, text }, ...state.templates],
    };
  }
  if (action !== "compare" || input.englishReviewed !== true)
    reject("Verify the English and privacy of both samples first.");
  const left = sample(input.left),
    right = sample(input.right);
  if (left.version === right.version)
    reject("Choose distinct model or prompt versions.");
  const topic = choice(
    [
      "Algebra",
      "Advanced Math",
      "Data analysis",
      "Geometry",
      "Reading",
      "Writing",
    ],
    input.topic,
  );
  if (state.comparisons.length >= 250) reject("Comparison archive full.", 409);
  return {
    ...state,
    revision,
    comparisons: [{ ...meta, topic, left, right }, ...state.comparisons],
  };
}
export function publicQuality(state: Quality, actor: string) {
  return {
    revision: state.revision,
    templates: state.templates.map(({ by, reviewer: _, ...row }) => ({
      ...row,
      mine: actor === by,
    })),
    comparisons: state.comparisons.map(({ by: _, ...row }) => row),
  };
}
export type ReviewData = ReturnType<typeof publicQuality>;
export type Outcome = "delivered" | "unavailable" | "quota" | "duplicate";
export type Outcomes = Partial<
  Record<ModelService, Partial<Record<Outcome, number>>>
>;
export function addOutcome(
  rows: Outcomes,
  service: ModelService,
  outcome: Outcome,
) {
  const item = rows[service];
  return {
    ...rows,
    [service]: { ...item, [outcome]: (item?.[outcome] ?? 0) + 1 },
  };
}
