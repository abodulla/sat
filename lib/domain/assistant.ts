export const teachingDrafts = [
  "lesson",
  "quiz",
  "rubric",
  "intervention",
  "feedback",
] as const;
export const teachingTopics = [
  "Linear equations",
  "Quadratics",
  "Triangles",
  "Ratios",
  "Probability",
  "Reading evidence",
  "Inference",
  "Transitions",
  "Subject–verb agreement",
  "Punctuation",
] as const;

export const draftTasks = {
  lesson:
    "Create a ten-minute mini-lesson with one original worked example and a check for understanding.",
  quiz: "Write three original, independently solvable short questions. Do not include an answer key.",
  rubric:
    "Draft a three-level rubric with observable criteria for reasoning, accuracy and explanation.",
  intervention:
    "Plan a short diagnostic exercise, two possible interventions and a later transfer check. Do not diagnose a learner.",
  feedback:
    "Draft constructive feedback prompts for a learner to explain their reasoning and self-check. Never claim to have seen a particular submission.",
  family:
    "Summarize only the authorized aggregate fields. Offer a supportive conversation starter and a practical study suggestion. Do not infer withheld information or predict scores.",
  rooms:
    "Compare the available room sizes, step-free access and current reservations. Suggest scheduling checks. Do not assume future availability or make a booking.",
  case: "Summarize the assigned case's workflow and identify its remaining review and escalation steps. Do not speculate about the underlying report or recommend a disciplinary outcome.",
  quality:
    "Review the supplied service counts, identify coverage gaps and suggest ways to reduce redundant requests. No prices or provider costs have been supplied. Do not invent them.",
};
export type DraftKind = keyof typeof draftTasks;
export type AssistantRole = "instructor" | "parent" | "center" | "admin";
export function permitsDraft(role: string, kind: unknown): kind is DraftKind {
  if (typeof kind !== "string" || !Object.hasOwn(draftTasks, kind))
    return false;
  return role === "instructor"
    ? teachingDrafts.some((entry) => entry === kind)
    : role === "parent"
      ? kind === "family"
      : role === "center"
        ? kind === "rooms"
        : role === "admin" && (kind === "quality" || kind === "case");
}
