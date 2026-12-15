import "server-only";
import { billing } from "./billing";
import { hashToken } from "./auth/credentials";
import { rateLimited } from "./storage";
import {
  instructorStudyEntitlements,
  studentFeatureNames,
  type StudentFeature,
  type StudentPlanAccess,
} from "../domain/student-entitlements";
import { ApplicationError } from "./errors";

export async function studyAccess(account: {
  id: string;
  role?: string;
}): Promise<StudentPlanAccess> {
  if (account.role === "instructor")
    return { planNames: [], features: instructorStudyEntitlements };
  if (account.role !== "student")
    throw new ApplicationError(
      "Student or instructor workspace required.",
      403,
    );
  return billing.studentPlanAccess(account.id);
}

const usageKeys: Record<StudentFeature, string> = {
  tutor: "live-tutor",
  agent: "study-agent",
  coach: "coach",
};

/** The same account counter and active-pass lookup apply to both workspace designs. */
export async function authorizeStudyFeature(
  account: { id: string; role?: string },
  feature: StudentFeature,
) {
  const { features } = await studyAccess(account);
  const limit = features[feature];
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
