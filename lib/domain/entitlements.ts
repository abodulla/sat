import type { StudentEntitlements } from "./student-entitlements.ts";
import type { AccountRole } from "../roles.ts";
import type { WorkspaceExperience } from "./workspace-experience.ts";

/** IDs are persisted. Keep an ID stable even when its display name changes. */
export const FEATURES = {
  "workspace.ai": "AI Workspace",
  "workspace.dynamic": "Dynamic Workspace",
  "exams.full": "Full SAT exams",
  "practice.sets": "Practice sets",
  "questions.bank": "Question Bank",
  "ai.tutoring": "AI tutoring",
  "ai.explanations": "AI explanations",
  "study.adaptive": "Adaptive study planning",
  "analytics.advanced": "Advanced analytics",
  "mastery.recovery": "Mistake-to-Mastery",
  "study.vocabulary": "Vocabulary and resources",
  "personalization.colors": "Custom colors",
  "personalization.shapes": "Component shapes",
  "personalization.animations": "Advanced animations",
  "personalization.dashboard": "Dashboard customization",
  "reports.detailed": "Detailed performance reporting",
} as const;

export type FeatureId = keyof typeof FEATURES;
export type PlanRole = Exclude<AccountRole, "admin">;
export const PLAN_ROLES: readonly PlanRole[] = [
  "student",
  "instructor",
  "parent",
  "center",
];

export const WORKSPACE_FEATURES = {
  ai: "workspace.ai",
  dynamic: "workspace.dynamic",
} as const satisfies Record<WorkspaceExperience, FeatureId>;

// Choice values are shared by the browser adapter and server validation.
// An absent value leaves the corresponding workspace design at its default.
export const APPEARANCE_CHOICES = {
  accent: ["indigo", "forest", "rose", "custom"],
  motion: ["subtle", "off"],
  speed: ["quick", "slow"],
  buttons: ["square", "rounded", "pill"],
  shadows: ["off", "soft", "raised"],
  effects: ["plain", "circles"],
  dashboard: ["study", "progress"],
  sidebar: ["compact", "collapsed"],
  chartPalette: ["high-contrast", "monochrome"],
  chartStyle: ["points"],
} as const;

export type AppearanceChoices = {
  [
    K in keyof typeof APPEARANCE_CHOICES
  ]: (typeof APPEARANCE_CHOICES)[K][number];
};

export type WorkspacePreferences = {
  accentColor: string;
  componentShape: "rounded" | "soft" | "square";
  animationLevel: "reduced" | "standard" | "advanced";
  dashboardLayout: string[];
  radius?: number;
} & Partial<AppearanceChoices>;

export const PREFERENCE_FEATURES = {
  accentColor: "personalization.colors",
  componentShape: "personalization.shapes",
  animationLevel: "personalization.animations",
  dashboardLayout: "personalization.dashboard",
  accent: "personalization.colors",
  motion: "personalization.animations",
  speed: "personalization.animations",
  buttons: "personalization.shapes",
  radius: "personalization.shapes",
  shadows: "personalization.shapes",
  effects: "personalization.animations",
  dashboard: "personalization.dashboard",
  sidebar: "personalization.dashboard",
  chartPalette: "personalization.colors",
  chartStyle: "personalization.dashboard",
} as const satisfies Record<keyof WorkspacePreferences, FeatureId>;

export type WorkspacePreferencePatch = {
  [K in keyof WorkspacePreferences]?: WorkspacePreferences[K] | null;
};

export type FeatureLimit = {
  count: number;
  window: "day" | "month" | "assignment";
};

export type FeatureBenefit = {
  enabled: boolean;
  limit?: FeatureLimit;
};

export type PlanBenefits = Partial<Record<FeatureId, FeatureBenefit>>;

export type PlanTier = "Free" | "Plus" | "Pro";

export type PlanVersion = {
  tier?: PlanTier;
  allowances?: StudentEntitlements;
  planId: string;
  version: number;
  name: string;
  description: string;
  roles: PlanRole[];
  durationDays: number;
  benefits: PlanBenefits;
  createdAt: string;
};

export type PlanDefinition = {
  active: boolean;
  versions: PlanVersion[];
};

export type PlanAssignment = {
  tier?: PlanTier;
  allowances?: StudentEntitlements;
  id: string;
  planId: string;
  planVersion: number;
  source: "manual" | "promotion" | "payment";
  startsAt: string;
  endsAt: string;
  endedAt?: string;
  replacedBy?: string;
};

export type FeatureGrant = {
  id: string;
  feature: FeatureId;
  startsAt: string;
  endsAt: string;
  revokedAt?: string;
};

export type EntitlementUsage = {
  limit: number;
  used: number;
  remaining: number;
  resetsAt: string | null;
};

export type EntitlementDecision = {
  allowed: boolean;
  reason:
    | "allowed"
    | "role_forbidden"
    | "scope_forbidden"
    | "feature_unavailable"
    | "usage_limit";
  source: "baseline" | "plan" | "grant" | null;
  usage: EntitlementUsage | null;
};

export type EntitlementSnapshot = {
  role: AccountRole;
  activePlan: PlanAssignment | null;
  features: Record<FeatureId, EntitlementDecision>;
  workspaces: Record<WorkspaceExperience, boolean>;
  preferences: {
    revision: number;
    values: Partial<WorkspacePreferences>;
  };
};

export type EntitlementErrorCode =
  | "unauthenticated"
  | "role_forbidden"
  | "scope_forbidden"
  | "feature_unavailable"
  | "usage_limit"
  | "invalid_request"
  | "conflict"
  | "unavailable";

export type EntitlementError = {
  error: string;
  code: EntitlementErrorCode;
  feature?: FeatureId;
  usage?: EntitlementUsage;
};

const STUDENT: readonly AccountRole[] = ["student"];
const LEARNER: readonly AccountRole[] = ["student", "instructor"];
export const FEATURE_ROLES: Record<FeatureId, readonly AccountRole[]> = {
  "workspace.ai": STUDENT,
  "workspace.dynamic": STUDENT,
  "exams.full": STUDENT,
  "practice.sets": STUDENT,
  "questions.bank": ["student", "instructor"],
  "ai.tutoring": LEARNER,
  "ai.explanations": LEARNER,
  "study.adaptive": LEARNER,
  "analytics.advanced": ["student", "instructor", "center"],
  "mastery.recovery": STUDENT,
  "study.vocabulary": STUDENT,
  "personalization.colors": STUDENT,
  "personalization.shapes": STUDENT,
  "personalization.animations": STUDENT,
  "personalization.dashboard": STUDENT,
  "reports.detailed": ["student", "instructor", "parent", "center"],
};

export const FEATURE_IDS = Object.keys(FEATURES) as FeatureId[];

export function isFeatureId(value: unknown): value is FeatureId {
  return typeof value === "string" && Object.hasOwn(FEATURES, value);
}

export function isWithinAccessPeriod(
  startsAt: string,
  endsAt: string,
  now: number,
): boolean {
  return Date.parse(startsAt) <= now && now < Date.parse(endsAt);
}
