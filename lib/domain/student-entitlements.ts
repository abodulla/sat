import type { EntitlementUsage } from "./entitlements.ts";
export const studentFeatureNames = {
  tutor: "Live AI Tutor",
  agent: "AI Study Agent",
  coach: "Interactive AI lessons",
} as const;

export type StudentFeature = keyof typeof studentFeatureNames;
export type StudentEntitlements = Record<StudentFeature, number>;
export const studentFeatures = Object.keys(
  studentFeatureNames,
) as StudentFeature[];

export const defaultFreeEntitlements: StudentEntitlements = Object.freeze({
  tutor: 5,
  agent: 3,
  coach: 0,
});

export const instructorStudyEntitlements: StudentEntitlements = Object.freeze({
  tutor: 30,
  agent: 12,
  coach: 24,
});

/** A zero allowance locks the feature. Positive values are requests per hour. */
export function parseStudentEntitlements(value: unknown): StudentEntitlements {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new TypeError("Enter the hourly limits for each study feature.");
  const input = value as Record<string, unknown>;
  if (
    Object.keys(input).length !== studentFeatures.length ||
    studentFeatures.some(
      (key) =>
        typeof input[key] !== "number" ||
        !Number.isInteger(input[key]) ||
        Number(input[key]) < 0 ||
        Number(input[key]) > 120,
    )
  )
    throw new TypeError(
      "Each study feature needs a whole-number limit between 0 and 120.",
    );
  return {
    tutor: Number(input.tutor),
    agent: Number(input.agent),
    coach: Number(input.coach),
  };
}

export type StudyCoverage = {
  source: "personal" | "family" | "sponsorship";
  name: string;
  endsAt: string;
  allowances?: StudentEntitlements;
};
export type StudentPlanAccess = {
  coverage?: StudyCoverage[];
  planNames: string[];
  features: StudentEntitlements;
  usage?: Partial<Record<StudentFeature, EntitlementUsage>>;
};

export function resolveStudentEntitlements(
  plans: readonly { name: string; entitlements?: StudentEntitlements }[],
  free: StudentEntitlements = defaultFreeEntitlements,
): StudentPlanAccess {
  const features = { ...free };
  for (const plan of plans) {
    if (!plan.entitlements) continue;
    for (const feature of studentFeatures)
      features[feature] = Math.max(
        features[feature],
        plan.entitlements[feature],
      );
  }
  return { planNames: [...new Set(plans.map((plan) => plan.name))], features };
}
