"use client";
import { StudyFeatureAccess, useStudyPlanAccess } from "@/features/academy/StudyFeatureAccess";
import { TutorPanel } from "@/features/academy/TutorPanel";

import type { StudioViewProps } from "../useStudioController";
export function TutorView({
  data,
  tutorQuestion,
  tutorContext,
  accountId,
  onOpenPlans,
}: Pick<StudioViewProps, "data" | "tutorQuestion" | "tutorContext" | "accountId"> & { onOpenPlans: () => void }) {
  const { access } = useStudyPlanAccess(accountId);
  return (
    <TutorPanel
      accountId={accountId}
      accessNotice={access && <StudyFeatureAccess feature="tutor" usage={access.usage?.tutor} limit={access.features.tutor} onOpenPlans={onOpenPlans} />}
      data={data}
      initialQuestion={tutorQuestion}
      initialContext={tutorContext}
    />
  );
}
