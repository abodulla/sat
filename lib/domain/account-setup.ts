import { validScore, validTarget } from "./scores.ts";
import type { AccountRole } from "../roles.ts";

export const methods = {
  practice: "Practice sets",
  lessons: "Short lessons",
  mixed: "Lessons and practice",
};
export const explanations = {
  steps: "Step by step",
  concise: "Key steps only",
  example: "A worked example",
};
export type StudentChoices = {
  sectionGoals?: { rw: number; math: number };
  method?: keyof typeof methods;
  explanation?: keyof typeof explanations;
};
export type SetupInput = StudentChoices & {
  organization?: string;
  specialty?: string;
};
export type AccountSetup = SetupInput & {
  role: Exclude<AccountRole, "admin">;
  stage: "welcome" | "personalize" | "complete";
  revision: number;
};

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function validGoals(
  value: unknown,
  target: number,
): value is NonNullable<StudentChoices["sectionGoals"]> {
  return (
    record(value) &&
    Object.keys(value).length === 2 &&
    typeof value.rw === "number" &&
    typeof value.math === "number" &&
    validScore(value.rw) &&
    validScore(value.math) &&
    validTarget(target) &&
    value.rw + value.math === target
  );
}

// Role and completion state always come from the server, never from a draft.
export function parseSetup(
  value: unknown,
  role: AccountSetup["role"],
  target?: number,
): AccountSetup | null {
  if (!record(value)) return null;
  const allowed =
    role === "student"
      ? ["sectionGoals", "method", "explanation"]
      : role === "instructor"
        ? ["organization", "specialty"]
        : role === "center"
          ? ["organization"]
          : [];
  if (Object.keys(value).some((k) => !allowed.includes(k))) return null;
  const setup: AccountSetup = { role, revision: 0, stage: "welcome" };
  if (value.sectionGoals !== undefined) {
    if (!target || !validGoals(value.sectionGoals, target)) return null;
    setup.sectionGoals = value.sectionGoals;
  }
  if (value.method !== undefined) {
    if (
      typeof value.method !== "string" ||
      !Object.hasOwn(methods, value.method)
    )
      return null;
    setup.method = value.method as keyof typeof methods;
  }
  if (value.explanation !== undefined) {
    if (
      typeof value.explanation !== "string" ||
      !Object.hasOwn(explanations, value.explanation)
    )
      return null;
    setup.explanation = value.explanation as keyof typeof explanations;
  }
  for (const key of ["organization", "specialty"] as const) {
    const text = value[key];
    if (text === undefined) continue;
    if (
      typeof text !== "string" ||
      !text.trim() ||
      text.length > 100 ||
      /[\u0000-\u001f\u007f]/.test(text)
    )
      return null;
    setup[key] = text.trim();
  }
  return setup;
}

export function advanceSetup(
  setup: AccountSetup,
  input: Record<string, unknown>,
): AccountSetup | null {
  if (
    Object.keys(input).length !== 2 ||
    input.expectedRevision !== setup.revision ||
    setup.stage === "complete" ||
    (input.stage !== "complete" &&
      !(
        setup.role === "student" &&
        (input.stage === "personalize" || input.stage === "welcome")
      ))
  )
    return null;
  return { ...setup, stage: input.stage, revision: setup.revision + 1 };
}
