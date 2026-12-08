"use client";
import { useEffect, useMemo, useState } from "react";
import type { MockExamResult } from "@/lib/domain/exam-types";
import {
  mergeExamHistory,
  type ExamHistoryPage,
} from "@/lib/domain/exam-history";

/** Historical reviews are read separately and never inflate workspace autosaves. */
export function useExamHistory(
  accountId: string | null,
  enabled: boolean,
  recent: readonly MockExamResult[] = [],
  archiveRevision = 0,
) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<{
    accountId: string | null;
    records: MockExamResult[];
    loading: boolean;
    error: string;
  }>({ accountId: null, records: [], loading: false, error: "" });
  const recentIds = recent.map((record) => record.id).join("|");
  useEffect(() => {
    if (!enabled || !accountId) {
      setState({ accountId: null, records: [], loading: false, error: "" });
      return;
    }
    const abort = new AbortController();
    setState((previous) => ({
      accountId,
      records: previous.accountId === accountId ? previous.records : [],
      loading: true,
      error: "",
    }));
    void (async () => {
      const records: MockExamResult[] = [];
      const visited = new Set<string>();
      let cursor: string | null = null;
      do {
        const timer = setTimeout(() => abort.abort("timeout"), 20000);
        let page: ExamHistoryPage;
        try {
          const response = await fetch(
            "/api/exams/history?limit=20" +
              (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""),
            {
              cache: "no-store",
              signal: abort.signal,
              headers: { "X-SAT-Account": accountId },
            },
          );
          const payload = await response.json();
          if (!response.ok)
            throw new Error(
              payload.error || "Saved exam history could not be loaded.",
            );
          page = payload as ExamHistoryPage;
        } finally {
          clearTimeout(timer);
        }
        if (abort.signal.aborted) return;
        records.push(...page.records);
        cursor = page.nextCursor;
        if (cursor && visited.has(cursor))
          throw new Error("Saved history changed. Retry loading your exams.");
        if (cursor) visited.add(cursor);
        setState({
          accountId,
          records: [...records],
          loading: cursor !== null,
          error: "",
        });
      } while (cursor);
    })().catch((error) => {
      if (abort.signal.aborted && abort.signal.reason !== "timeout") return;
      setState((previous) =>
        previous.accountId === accountId
          ? {
              ...previous,
              loading: false,
              error:
                abort.signal.reason === "timeout"
                  ? "Loading your saved history took too long. Retry to include older attempts."
                  : error instanceof Error
                    ? error.message
                    : "Saved exam history could not be loaded. Retry to include older attempts.",
            }
          : previous,
      );
    });
    return () => abort.abort();
  }, [accountId, enabled, recentIds, revision, archiveRevision]);
  const records = useMemo(
    () =>
      mergeExamHistory(
        state.accountId === accountId ? state.records : [],
        recent,
      ),
    [state.accountId, state.records, accountId, recent],
  );
  return {
    records,
    loading: enabled && (state.accountId !== accountId || state.loading),
    error: state.accountId === accountId ? state.error : "",
    retry: () => setRevision((value) => value + 1),
  };
}
