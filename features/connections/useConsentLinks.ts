"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { request } from "@/lib/client/api";
import type { ConsentKind } from "@/lib/domain/consent-links";
import type { ConsentLink, ConsentResponse } from "./types";

type Toast = (message: string, error?: boolean) => void;
export function useConsentLinks(kind: ConsentKind, onToast: Toast, accountId?: string) {
  const [links, setLinks] = useState<ConsentLink[]>([]);
  const [view, setView] = useState<ConsentResponse["view"]>("outgoing");
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const mutationPending = useRef(false);
  const loadedKind = useRef<ConsentKind | null>(null);
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  useEffect(() => {
    const onFocus = () => refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 30_000);
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh]);
  useEffect(() => {
    let mounted = true;
    // Background permission checks must not unmount open forms and discard drafts.
    setLoading(loadedKind.current !== kind);
    setError("");
    void request<ConsentResponse>("/api/consent-links?kind=" + kind, "GET", undefined, { timeoutMs: 15_000, accountId })
      .then((result) => {
        if (mounted) {
          loadedKind.current = kind;
          setLoadFailed(false);
          setLinks(result.links);
          setView(result.view);
        }
      })
      .catch((err) => {
        if (mounted) {
          loadedKind.current = null;
          setLoadFailed(true);
          setLinks([]);
          setError(
            err instanceof Error && err.name !== "TimeoutError" ? err.message : "Connections took too long to load. Try again.",
          );
        }
      })
      .finally(() => {
        if (mounted) {
          setLoading(false);
        }
      });
    return () => {
      mounted = false;
    };
  }, [accountId, kind, version]);
  async function mutate(action: string, payload: Record<string, unknown>) {
    if (mutationPending.current) return false;
    mutationPending.current = true;
    setBusy(true);
    setError("");
    try {
      const reply = await request<{
        message?: string;
        status?: string;
        emailSent?: boolean;
      }>("/api/consent-links", "POST", { kind, action, ...payload }, { accountId });
      onToast(
        reply.message ?? "Connection updated.",
        reply.emailSent === false,
      );
      refresh();
      return true;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not update connection.";
      setError(message);
      onToast(message, true);
      refresh();
      return false;
    } finally {
      mutationPending.current = false;
      setBusy(false);
    }
  }
  return { links, view, loading, loadFailed, error, busy, refresh, mutate };
}
