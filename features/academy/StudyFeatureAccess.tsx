"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useEffect, useState } from "react";
import { LockKeyhole } from "lucide-react";
import { request } from "@/lib/client/api";
import {
  studentFeatureNames,
  type StudentFeature,
  type StudentPlanAccess,
} from "@/lib/domain/student-entitlements";

export function useStudyPlanAccess(accountId: string | null) {
  const [result, setResult] = useState<{
    accountId: string;
    access?: StudentPlanAccess;
    error?: string;
  }>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!accountId) return;
    const refresh = () => setAttempt((previous) => previous + 1);
    window.addEventListener("sat:study-usage", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("sat:study-usage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [accountId]);

  useEffect(() => {
    if (!accountId) return;
    let active = true;
    request<StudentPlanAccess>("/api/account/study-access", "GET", undefined, {
      accountId,
      timeoutMs: 12000,
    })
      .then((access) => {
        if (active) setResult({ accountId, access });
      })
      .catch((error) => {
        if (active)
          setResult({
            accountId,
            error:
              error instanceof Error
                ? error.message
                : "Study access is unavailable.",
          });
      });
    return () => {
      active = false;
    };
  }, [accountId, attempt]);

  return {
    access: result?.accountId === accountId ? result?.access : undefined,
    error: result?.accountId === accountId ? result?.error : undefined,
    retry() {
      setResult(undefined);
      setAttempt((value) => value + 1);
    },
  };
}

export function StudyFeatureAccess({
  feature,
  limit,
  usage,
  onOpenPlans,
}: {
  feature: StudentFeature;
  limit: number;
  usage?: import("@/lib/domain/entitlements").EntitlementUsage;
  onOpenPlans: () => void;
}) {
  const { t: ui } = useInterfaceLanguage();
  const name = studentFeatureNames[feature];
  if (limit > 0)
    return (
      <p className="muted">
        {name} {ui("· Up to")} {limit} {ui("requests per hour")}
        {usage && (
          <>
            {" "}
            · {usage.remaining} {ui("of")} {usage.limit} {ui("remaining on this plan")}
          </>
        )}
      </p>
    );
  return (
    <aside className="study-feature-lock" aria-label={name + " plan access"}>
      <LockKeyhole size={18} aria-hidden="true" />
      <div>
        <strong>{name}</strong>
        <p className="muted">
          {usage?.remaining === 0
            ? "Plan allowance used." +
              (usage.resetsAt
                ? " Resets " + new Date(usage.resetsAt).toLocaleString() + "."
                : "")
            : ui("Requires a pass that includes this feature.")}
        </p>
      </div>
      <button
        type="button"
        className="btn secondary small"
        onClick={onOpenPlans}
      >
        {ui("View plans & billing")}
      </button>
    </aside>
  );
}
