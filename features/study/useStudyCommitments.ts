"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { dashboardJson } from "@/features/dashboard/hooks/useDashboardResource";
import type { RoomDetail, RoomSummary } from "@/features/classrooms/types";
import {
  classroomStudyCommitments,
  type StudyCommitment,
} from "@/lib/domain/study-commitments";

export function useStudyCommitments(enabled: boolean, accountId?: string | null) {
  const [items, setItems] = useState<StudyCommitment[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState("");
  const [loadedAt, setLoadedAt] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const reload = useCallback(async (): Promise<StudyCommitment[]> => {
    request.current?.abort();
    const abort = new AbortController();
    request.current = abort;
    if (!enabled) {
      setItems([]);
      setLoading(false);
      setError("");
      setLoadedAt(null);
      return [];
    }
    setLoading(true);
    setError("");
    try {
      const result = await dashboardJson<{ classrooms: RoomSummary[] }>(
        "/api/classrooms",
        abort.signal, accountId,
      );
      const rooms = (result.classrooms ?? []).filter(
        (room) => room.role === "student" && room.status === "approved",
      );
      const details = await Promise.allSettled(
        rooms.map(async (room) => {
          const response = await dashboardJson<{ room: RoomDetail }>(
            `/api/classrooms/${encodeURIComponent(room.id)}`,
            abort.signal, accountId,
          );
          if (response.room.role !== "student")
            throw new Error("Student classroom access is required.");
          return response.room;
        }),
      );
      if (abort.signal.aborted)
        throw new DOMException("Request cancelled.", "AbortError");
      const now = new Date().toISOString();
      const completed = details.flatMap((result) =>
        result.status === "fulfilled" ? [result.value] : [],
      );
      const next = classroomStudyCommitments(completed, now);
      setItems(next);
      if (details.some((result) => result.status === "rejected"))
        throw new Error(
          "Some classroom commitments could not be loaded. Refresh before applying a study plan.",
        );
      setLoadedAt(now);
      return next;
    } catch (cause) {
      if (!abort.signal.aborted)
        setError(
          cause instanceof Error
            ? cause.message
            : "Classroom commitments are unavailable.",
        );
      throw cause;
    } finally {
      if (!abort.signal.aborted) setLoading(false);
    }
  }, [enabled,accountId]);
  useEffect(() => {
    void reload().catch(() => {});
    return () => request.current?.abort();
  }, [reload]);
  return {
    items,
    loading,
    error,
    loadedAt,
    reload,
    refresh: () => {
      void reload().catch(() => {});
    },
  };
}
