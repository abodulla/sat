"use client";
import {
  StudyFeatureAccess,
  useStudyPlanAccess,
} from "@/features/academy/StudyFeatureAccess";
import { TutorPanel } from "@/features/academy/TutorPanel";

import type { StudioViewProps } from "../useStudioController";
export function TutorView({
  data,
  tutorQuestion,
  tutorDraft,
  tutorContext,
  accountId,
  accountRole,
  onOpenPlans,
}: Pick<
  StudioViewProps,
  | "data"
  | "tutorQuestion"
  | "tutorDraft"
  | "tutorContext"
  | "accountId"
  | "accountRole"
> & { onOpenPlans: () => void }) {
  const { access, error, retry } = useStudyPlanAccess(accountId);
  return (
    <TutorPanel
      key={accountId}
      student={accountRole === "student"}
      accountId={accountId}
      accessNotice={
        error ? (
          <p role="alert">
            {error}{" "}
            <button
              className="btn secondary small"
              type="button"
              onClick={retry}
            >
              Retry study access
            </button>
          </p>
        ) : !access && accountId ? (
          <p role="status">Checking tutor access…</p>
        ) : (
          access && (
            <StudyFeatureAccess
              feature="tutor"
              usage={access.usage?.tutor}
              limit={access.features.tutor}
              onOpenPlans={onOpenPlans}
            />
          )
        )
      }
      data={data}
      initialDraft={tutorDraft}
      initialQuestion={tutorQuestion}
      initialContext={tutorContext}
    />
  );
}
