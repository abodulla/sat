"use client";
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { useCommittedCallback } from "@/lib/client/useCommittedCallback";
import {
  offlineKey,
  readSets,
  replaceSet,
  type LocalSet,
} from "@/lib/client/offline-practice";
import type { PracticeSetup } from "./model";
import type { Data, PracticeRecord } from "@/lib/core";

type Options = {
  studentId: string | null;
  data: Data | null;
  practice: PracticeSetup;
  opened: MutableRefObject<number>;
  start: (session: PracticeSetup) => void;
  reset: () => void;
  showToast: (message: string, error?: boolean) => void;
  syncBlocked: boolean;
  saving: boolean;
  isPracticeSaved: (id: string) => boolean;
  grade: (set: LocalSet) => Promise<PracticeRecord | undefined>;
};

export function useOfflinePractice({
  studentId,
  data,
  practice,
  opened,
  start,
  reset,
  showToast,
  syncBlocked,
  saving,
  isPracticeSaved,
  grade,
}: Options) {
  const [sets, setSets] = useState<LocalSet[]>([]);
  const [online, setOnline] = useState(true);
  const [error, setError] = useState("");
  const [syncing, setSyncing] = useState(false);
  const inFlight = useRef(new Set<string>());
  const owner = useRef(studentId);
  owner.current = studentId;
  const active = useRef<LocalSet | null>(null);

  const refresh = useCommittedCallback(() => {
    if (!studentId) return;
    try {
      const next = readSets(studentId);
      setSets(next);
      if (
        active.current &&
        !next.some(
          (set) => JSON.stringify(set) === JSON.stringify(active.current),
        )
      ) {
        active.current = null;
        if (practice.offline) reset();
      }
    } catch {
      setSets([]);
      setError(
        "Could not read downloaded sets. Check storage permissions for this browser.",
      );
    }
  });
  useEffect(() => {
    active.current = null;
    setSets([]);
    setError("");
    setSyncing(false);
    if (!studentId) return;
    refresh();
    const storage = (event: StorageEvent) => {
      if (!event.key || event.key === offlineKey(studentId)) refresh();
    };
    const connection = () => setOnline(navigator.onLine);
    connection();
    window.addEventListener("online", connection);
    window.addEventListener("offline", connection);
    window.addEventListener("storage", storage);
    return () => {
      window.removeEventListener("online", connection);
      window.removeEventListener("offline", connection);
      window.removeEventListener("storage", storage);
    };
  }, [studentId, refresh]);

  function save(before: LocalSet | null, after: LocalSet | null) {
    if (!studentId || owner.current !== studentId) return false;
    try {
      const next = replaceSet(studentId, before, after);
      if (before && active.current === before)
        active.current =
          next.find((item) => item.session.id === before.session.id) ?? null;
      setSets(next);
      setError("");
      return true;
    } catch {
      setError(
        "Changes could not be saved on this device. Check browser storage and other open tabs before leaving.",
      );
      return false;
    }
  }
  function open(set: LocalSet) {
    if (set.submittedAt || !studentId) return;
    const startTime = set.session.start || Date.now();
    const session = { ...set.session, start: startTime };
    const current = { session, openedAt: set.openedAt || startTime };
    if (!save(set, current)) return;
    active.current = current;
    opened.current = current.openedAt;
    start(session);
  }

  // Store the start of the current question as well as accumulated times.
  // Switching layouts or returning to the set cannot restart the timer.
  const checkpoint = useCommittedCallback((submitAt?: number) => {
    if (
      !practice.id ||
      !practice.questions ||
      !practice.offline ||
      active.current?.session.id !== practice.id
    )
      return false;
    const session = {
      ...practice,
      id: practice.id,
      questions: practice.questions,
    };
    return save(active.current, {
      session,
      openedAt: opened.current,
      submittedAt: submitAt,
    });
  });
  useEffect(() => {
    if (!practice.offline) active.current = null;
    else checkpoint();
  }, [practice, checkpoint]);

  function submit(session: PracticeSetup, submittedAt: number) {
    if (
      !session.id ||
      !session.questions ||
      active.current?.session.id !== session.id
    )
      return;
    if (
      save(active.current, {
        session: { ...session, id: session.id, questions: session.questions },
        openedAt: opened.current,
        submittedAt,
      })
    ) {
      reset();
      showToast(
        online
          ? "Submission queued for grading."
          : "Saved on this device. Reconnect to grade this set.",
      );
    }
  }

  const retry = useCommittedCallback(async () => {
    if (!studentId || !data || syncBlocked || !navigator.onLine) return;
    for (const row of sets) {
      const id = row.session.id;
      if (!row.submittedAt || inFlight.current.has(id)) continue;
      if (data.practices.some((p) => p.id === id)) {
        // Keep the frozen submission until the revisioned workspace write succeeds.
        if (isPracticeSaved(id)) save(row, null);
        continue;
      }
      inFlight.current.add(id);
      setSyncing(true);
      try {
        if (
          !readSets(studentId).some(
            (item) => item.session.id === id && item.submittedAt,
          )
        )
          continue;
        const record = await grade(row);
        if (owner.current !== studentId || !record) return;
        setError("");
        showToast(
          "Offline practice graded. Review it in Score Progress after saving.",
        );
      } catch (err) {
        if (owner.current === studentId)
          setError("Set kept for retry. " + (err as Error).message);
      } finally {
        inFlight.current.delete(id);
        if (owner.current === studentId) setSyncing(inFlight.current.size > 0);
      }
    }
  });
  const queued = sets
    .filter((row) => row.submittedAt)
    .map((row) => row.session.id)
    .join(",");
  useEffect(() => {
    if (queued && online && !syncBlocked && !saving) void retry();
  }, [queued, online, syncBlocked, saving, retry, data?.practices]);

  const remove = (set: LocalSet) => {
    if (
      confirm(
        "Remove this downloaded set and its unsynced work from this device?",
      ) &&
      save(set, null) &&
      practice.offline &&
      practice.id === set.session.id
    )
      reset();
  };
  return {
    sets,
    online,
    error,
    syncing,
    open,
    remove,
    submit,
    retry,
    add: (set: LocalSet) => save(null, set),
  };
}
