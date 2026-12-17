"use client";
import { useEffect, useState } from "react";
import { eventData } from "@/lib/domain/event-data";

/**
 * Subscribe before reading a projection. Every change or lost connection
 * invalidates the old read synchronously, including requests still in flight.
 * A subsequent projection must be fetched with the current signed-in cookie.
 */
export function useFamilyUpdates(
  accountId: string | undefined,
  clear: () => void,
) {
  const [watch, setWatch] = useState<{ account: string; version: number }>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!accountId) return;
    let disposed = false;
    let active: AbortController | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    let version = 0;
    const reset = () => {
      clearTimeout(retry);
      active?.abort();
      active = undefined;
      clear();
      setWatch(undefined);
    };
    const start = async () => {
      if (disposed || active || document.hidden || !navigator.onLine) return;
      const connection = new AbortController();
      active = connection;
      let ready = false;
      let timeout: ReturnType<typeof setTimeout>;
      const arm = () => {
        clearTimeout(timeout);
        timeout = setTimeout(() => connection.abort(), 12000);
      };
      arm();
      try {
        const response = await fetch("/api/consent-links/updates", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: {
            "X-SAT-Request": "1",
            "X-SAT-Account": accountId,
            Accept: "text/event-stream",
          },
          signal: connection.signal,
        });
        if (response.status === 401 && connection === active)
          window.dispatchEvent(new Event("sat-session-expired"));
        if (
          !response.ok ||
          !response.body ||
          !response.headers.get("content-type")?.startsWith("text/event-stream")
        )
          throw new Error("No permission stream.");
        for await (const event of eventData(response.body)) {
          if (disposed || active !== connection || connection.signal.aborted)
            return;
          arm();
          if (event === "ready" && !ready) {
            ready = true;
            failures = 0;
            setFailed(false);
          } else if (ready && event === "changed") {
            clear();
          } else if (ready && event === "pulse") continue;
          else throw new Error("Unexpected permission event.");
          setWatch({ account: accountId, version: ++version });
        }
      } catch {
        // Loss of the event source must hide protected data even if HTTP reads
        // are still succeeding. Reconnect before requesting fresh content.
      } finally {
        clearTimeout(timeout!);
        if (!disposed && connection === active) {
          reset();
          if (!ready) failures++;
          setFailed(true);
          retry = setTimeout(
            start,
            Math.min(10000, 250 * 2 ** Math.min(failures, 6)),
          );
        }
      }
    };
    const stop = () => {
      reset();
      setFailed(true);
    };
    const resume = () => {
      if (document.hidden) stop();
      else void start();
    };
    window.addEventListener("offline", stop);
    window.addEventListener("online", resume);
    window.addEventListener("pagehide", stop);
    window.addEventListener("pageshow", resume);
    document.addEventListener("visibilitychange", resume);
    void start();
    return () => {
      disposed = true;
      clearTimeout(retry);
      active?.abort();
      window.removeEventListener("offline", stop);
      window.removeEventListener("online", resume);
      window.removeEventListener("pagehide", stop);
      window.removeEventListener("pageshow", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [accountId, clear]);
  return {
    version: watch && watch.account === accountId ? watch.version : 0,
    failed,
  };
}
