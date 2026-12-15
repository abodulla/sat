"use client";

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
  onOpenPlans,
}: {
  feature: StudentFeature;
  limit: number;
  onOpenPlans: () => void;
}) {
  const name = studentFeatureNames[feature];
  if (limit > 0)
    return (
      <p className="muted">
        {name} · Up to {limit} requests per hour
      </p>
    );
  return (
    <aside className="study-feature-lock" aria-label={name + " plan access"}>
      <LockKeyhole size={18} aria-hidden="true" />
      <div>
        <strong>{name}</strong>
        <p className="muted">Requires a pass that includes this feature.</p>
      </div>
      <button
        type="button"
        className="btn secondary small"
        onClick={onOpenPlans}
      >
        View plans &amp; billing
      </button>
    </aside>
  );
}
