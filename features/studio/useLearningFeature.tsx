"use client";

import { useEffect, useState } from "react";
import { BookOpen, RefreshCw, Ticket } from "lucide-react";
import { request } from "@/lib/client/api";
import type { academicProgress } from "@/lib/domain/academic-progress";
import type { studentAnalytics } from "@/lib/domain/student-analytics";
import type { masteryRecoveryCycles } from "@/lib/domain/mastery-cycle";
import type { VocabularyCard } from "@/lib/domain/vocabulary";

type LearningResults = {
  "analytics.advanced": { analytics: ReturnType<typeof studentAnalytics>; progress: ReturnType<typeof academicProgress> };
  "mastery.recovery": { cycles: ReturnType<typeof masteryRecoveryCycles> };
  "study.vocabulary": { cards: VocabularyCard[]; due: VocabularyCard[] };
};

const headings = {
  "analytics.advanced": "Performance analytics",
  "mastery.recovery": "Mistake-to-Mastery",
  "study.vocabulary": "SAT Vocabulary",
} satisfies Record<keyof LearningResults, string>;

export function useLearningFeature<K extends keyof LearningResults>(
  accountId: string | null,
  feature: K,
  filters = "",
) {
  const url = "/api/account/learning-feature?feature=" + feature + filters;
  const [attempt, setAttempt] = useState(0);
  const [saved, setSaved] = useState<{
    accountId: string;
    url: string;
    result?: LearningResults[K];
    error?: string;
  }>();
  const current =
    saved?.accountId === accountId && saved?.url === url ? saved : undefined;
  useEffect(() => {
    if (!accountId) return;
    let active = true;
    const load = async () => {
      try {
        const result = await request<LearningResults[K]>(
          url,
          "GET",
          undefined,
          { accountId, timeoutMs: 12000 },
        );
        if (active) setSaved({ accountId, url, result });
      } catch (error) {
        if (active)
          setSaved({
            accountId,
            url,
            error:
              error instanceof Error ? error.message : "Access unavailable.",
          });
      }
    };
    void load();
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [accountId, url, attempt]);
  const status = current?.error ? (
    <section className="card student-access-state">
      <BookOpen aria-hidden />
      <h2>{headings[feature]}</h2>
      <p role="alert">{current.error}</p>
      <button
        className="btn secondary"
        onClick={() => setAttempt((n) => n + 1)}
      >
        <RefreshCw size={16} aria-hidden /> Retry
      </button>{" "}
      <a className="btn primary" href="/?view=billing">
        <Ticket size={16} aria-hidden /> My Plan
      </a>
    </section>
  ) : (
    <section className="card student-access-state" aria-busy="true">
      <BookOpen aria-hidden />
      <h2>{headings[feature]}</h2>
      <p role="status">Loading saved study data…</p>
    </section>
  );
  return { result: current?.result, status };
}
