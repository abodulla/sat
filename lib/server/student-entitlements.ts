import "server-only";
import { billing } from "./billing";
import { hashToken } from "./auth/credentials";
import type { Account } from "./auth/accounts";
import { rateLimited } from "./storage";
import {
  instructorStudyEntitlements,
  studentFeatureNames,
  type StudentFeature,
  type StudentPlanAccess,
} from "../domain/student-entitlements";
import { entitlements, entitlementActor } from "./entitlements";
import { forbid } from "./entitlements/policy";
import { ApplicationError } from "./errors";

// Preserve verified prepaid terms and account-scoped hourly throttles. Only the
// entitlement engine reserves commercial usage, once, at the provider boundary.
async function studyPolicy(account: Account) {
  if (account.role !== "student" && account.role !== "instructor")
    throw new ApplicationError(
      "Student or instructor workspace required.",
      403,
    );
  const [legacy, snapshot] = await Promise.all([
    account.role === "student"
      ? billing.studentPlanAccess(account.id)
      : { planNames: [], features: instructorStudyEntitlements },
    entitlements.snapshot(entitlementActor(account)),
  ]);
  const tutoring = snapshot.features["ai.tutoring"];
  const explanations = snapshot.features["ai.explanations"];
  const limits = { ...legacy.features };
  // Explicit commercial access follows the existing provider safety ceilings.
  // A legacy pass with a higher hourly allowance keeps its terms.
  if (tutoring.source === "plan" || tutoring.source === "grant") {
    for (const key of ["tutor", "agent", "coach"] as const)
      limits[key] = Math.max(limits[key], instructorStudyEntitlements[key]);
  }
  return { planNames: legacy.planNames, limits, tutoring, explanations };
}

export async function studyAccess(
  account: Account,
): Promise<StudentPlanAccess> {
  const { planNames, limits, tutoring, explanations } =
    await studyPolicy(account);
  return {
    planNames,
    ...(tutoring.usage || explanations.usage
      ? {
          usage: {
            ...(tutoring.usage && {
              tutor: tutoring.usage,
              agent: tutoring.usage,
            }),
            ...(explanations.reason === "usage_limit"
              ? { coach: explanations.usage! }
              : tutoring.usage
                ? { coach: tutoring.usage }
                : {}),
          },
        }
      : {}),
    features: {
      tutor: tutoring.allowed ? limits.tutor : 0,
      agent: tutoring.allowed ? limits.agent : 0,
      coach: tutoring.allowed && explanations.allowed ? limits.coach : 0,
    },
  };
}

const usageKeys: Record<StudentFeature, string> = {
  tutor: "live-tutor",
  agent: "study-agent",
  coach: "coach",
};

export async function authorizeStudyFeature(
  account: Account,
  feature: StudentFeature,
  operation: "ai.tutoring" | "ai.explanations" = "ai.tutoring",
) {
  const { limits, tutoring, explanations } = await studyPolicy(account);
  if (operation === "ai.tutoring" && !tutoring.allowed)
    forbid(tutoring, "ai.tutoring");
  if (
    (feature === "coach" || operation === "ai.explanations") &&
    !explanations.allowed
  )
    forbid(explanations, "ai.explanations");
  const limit = limits[feature];
  if (!limit)
    throw new ApplicationError(
      "Your plan does not include " + studentFeatureNames[feature] + ".",
      403,
    );
  return {
    async consume() {
      if (
        await rateLimited(
          usageKeys[feature] + ":" + hashToken(account.id),
          limit,
          3600,
        )
      )
        throw new ApplicationError(
          "You’ve reached the hourly limit for " +
            studentFeatureNames[feature] +
            ".",
          429,
        );
    },
  };
}
