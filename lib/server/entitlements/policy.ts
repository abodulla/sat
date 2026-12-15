import {
  APPEARANCE_CHOICES,
  FEATURES,
  FEATURE_ROLES,
  PREFERENCE_FEATURES,
  isFeatureId,
  isWithinAccessPeriod,
  type EntitlementDecision,
  type EntitlementErrorCode,
  type FeatureId,
  type FeatureLimit,
  type PlanAssignment,
  type PlanBenefits,
  type PlanRole,
  type PlanVersion,
  type WorkspacePreferences,
  type WorkspacePreferencePatch,
} from "../../domain/entitlements.ts";
import type { AccountRole } from "../../roles.ts";
import { ApplicationError } from "../errors.ts";

export const DAY_MS = 86_400_000;
export const STANDARD_FEATURES: readonly FeatureId[] = [
  "workspace.ai",
  "workspace.dynamic",
  "exams.full",
  "practice.sets",
  "questions.bank",
  "ai.tutoring",
  "ai.explanations",
  "study.adaptive",
  "analytics.advanced",
  "mastery.recovery",
  "study.vocabulary",
  "personalization.colors",
  "personalization.shapes",
  "personalization.animations",
  "personalization.dashboard",
  "reports.detailed",
];
export const METERED_FEATURES: readonly FeatureId[] = [
  "exams.full",
  "practice.sets",
  "questions.bank",
  "ai.tutoring",
  "ai.explanations",
  "study.adaptive",
  "reports.detailed",
];

export class EntitlementFailure extends ApplicationError {
  readonly code: EntitlementErrorCode;
  readonly feature?: FeatureId;
  readonly usage?: NonNullable<EntitlementDecision["usage"]>;

  constructor(
    code: EntitlementErrorCode,
    message: string,
    status: number,
    feature?: FeatureId,
    usage?: NonNullable<EntitlementDecision["usage"]>,
  ) {
    super(message, status);
    this.code = code;
    this.feature = feature;
    this.usage = usage;
  }
}
export const invalid = (message: string): never => {
  throw new EntitlementFailure("invalid_request", message, 400);
};
export const conflict = (message: string): never => {
  throw new EntitlementFailure("conflict", message, 409);
};

export function forbid(
  decision: EntitlementDecision,
  feature: FeatureId,
): never {
  if (decision.reason === "usage_limit")
    throw new EntitlementFailure(
      "usage_limit",
      `${FEATURES[feature]} has reached its usage limit.`,
      429,
      feature,
      decision.usage ?? undefined,
    );
  const code =
    decision.reason === "allowed" ? "feature_unavailable" : decision.reason;
  throw new EntitlementFailure(
    code,
    `${FEATURES[feature]} is unavailable for this account.`,
    403,
    feature,
  );
}

export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return invalid("Enter a valid configuration.");
  return value as Record<string, unknown>;
}

export function text(value: unknown, label: string, max: number): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max)
    return invalid(`Enter ${label} using 1–${max} characters.`);
  return value.trim();
}

export function count(
  value: unknown,
  label: string,
  min: number,
  max: number,
): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < min ||
    value > max
  )
    return invalid(`Enter ${label} between ${min} and ${max}.`);
  return value;
}

export function boolean(value: unknown): boolean {
  if (typeof value !== "boolean")
    return invalid("Choose an enabled or disabled state.");
  return value;
}

export function planId(value: unknown): string {
  if (typeof value !== "string" || !/^[a-z0-9][a-z0-9-]{2,63}$/.test(value))
    return invalid(
      "Use 3–64 lowercase letters, numbers or hyphens for the plan ID.",
    );
  return value;
}

export function benefits(
  input: unknown,
  roles: readonly PlanRole[],
  assignmentAllowed: boolean,
): PlanBenefits {
  const result: PlanBenefits = {};
  for (const [feature, value] of Object.entries(object(input))) {
    if (
      !isFeatureId(feature) ||
      !roles.some((role) => FEATURE_ROLES[feature].includes(role))
    )
      return invalid("A selected feature is unavailable for the plan roles.");
    const benefit = object(value);
    const enabled = boolean(benefit.enabled);
    if (benefit.limit === undefined) {
      result[feature] = { enabled };
      continue;
    }
    if (!enabled || !METERED_FEATURES.includes(feature))
      return invalid(
        "This feature does not support a usage limit in this configuration.",
      );
    const limit = object(benefit.limit);
    const window = limit.window;
    if (!(
      window === "day" ||
      window === "month" ||
      (assignmentAllowed && window === "assignment")
    ))
      return invalid("Choose a valid usage window.");
    result[feature] = {
      enabled,
      limit: { count: count(limit.count, "a usage limit", 1, 100_000), window },
    };
  }
  return result;
}

export function activeAssignment(
  assignments: PlanAssignment[],
  versions: Record<string, { versions: PlanVersion[] }>,
  role: AccountRole,
  now: number,
) {
  for (let index = assignments.length - 1; index >= 0; index--) {
    const assignment = assignments[index];
    if (
      assignment.endedAt ||
      !isWithinAccessPeriod(assignment.startsAt, assignment.endsAt, now)
    )
      continue;
    const version =
      versions[assignment.planId]?.versions[assignment.planVersion - 1];
    if (version?.roles.some((eligible) => eligible === role))
      return { assignment, version };
  }
  return null;
}

export function usageWindow(
  limit: FeatureLimit,
  now: number,
  assignment: PlanAssignment | null,
) {
  if (limit.window === "assignment")
    return assignment && { start: assignment.startsAt, end: assignment.endsAt };
  const date = new Date(now);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = limit.window === "day" ? date.getUTCDate() : 1;
  const end =
    limit.window === "day"
      ? Date.UTC(year, month, day + 1)
      : Date.UTC(year, month + 1, 1);
  return {
    start: new Date(Date.UTC(year, month, day)).toISOString(),
    end: new Date(
      Math.min(end, assignment ? Date.parse(assignment.endsAt) : end),
    ).toISOString(),
  };
}

export function parsePreferences(input: unknown): WorkspacePreferencePatch {
  const patch: WorkspacePreferencePatch = {};
  const values = object(input);
  for (const key of Object.keys(values)) {
    if (!Object.hasOwn(PREFERENCE_FEATURES, key))
      return invalid("Choose a registered preference.");
  }
  for (const [key, choices] of Object.entries(APPEARANCE_CHOICES)) {
    const value = values[key];
    if (value === undefined) continue;
    if (
      value !== null &&
      (typeof value !== "string" ||
        !(choices as readonly string[]).includes(value))
    )
      return invalid("Choose a supported appearance setting.");
    Object.assign(patch, { [key]: value });
  }
  if (values.radius !== undefined) {
    patch.radius =
      values.radius === null
        ? null
        : count(values.radius, "the corner radius", 0, 32);
  }
  const { accentColor, componentShape, animationLevel, dashboardLayout } =
    values;
  if (accentColor !== undefined) {
    if (
      accentColor !== null &&
      (typeof accentColor !== "string" || !/^#[0-9a-f]{6}$/i.test(accentColor))
    )
      return invalid("Enter a six-digit hex color.");
    patch.accentColor = accentColor?.toLowerCase() ?? null;
  }
  if (componentShape !== undefined) {
    if (
      componentShape !== null &&
      componentShape !== "rounded" &&
      componentShape !== "soft" &&
      componentShape !== "square"
    )
      return invalid("Choose a supported component shape.");
    patch.componentShape = componentShape;
  }
  if (animationLevel !== undefined) {
    if (
      animationLevel !== null &&
      animationLevel !== "reduced" &&
      animationLevel !== "standard" &&
      animationLevel !== "advanced"
    )
      return invalid("Choose a supported animation level.");
    patch.animationLevel = animationLevel;
  }
  if (dashboardLayout !== undefined) {
    if (
      dashboardLayout !== null &&
      (!Array.isArray(dashboardLayout) ||
        dashboardLayout.length > 32 ||
        dashboardLayout.some(
          (item) =>
            typeof item !== "string" || !/^[a-z][a-z0-9-]{0,47}$/.test(item),
        ) ||
        new Set(dashboardLayout).size !== dashboardLayout.length)
    )
      return invalid("Enter up to 32 distinct dashboard sections.");
    patch.dashboardLayout = dashboardLayout;
  }
  if (!Object.keys(patch).length)
    return invalid("Choose a preference to update.");
  return patch;
}

export const PREFERENCE_KEYS = Object.keys(
  PREFERENCE_FEATURES,
) as (keyof WorkspacePreferences)[];
