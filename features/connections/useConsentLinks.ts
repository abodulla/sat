"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useFamilyUpdates } from "./useFamilyUpdates";
import { request } from "@/lib/client/api";
import { guardianScopes, type ConsentKind } from "@/lib/domain/consent-links";
import type { ConsentLink, ConsentResponse } from "./types";

const noConnections: ConsentLink[] = [];

export async function familyViewCurrent(
  approved: ConsentLink[],
  accountId?: string,
) {
  const links = approved.map(({ id, requestedAt, updatedAt, permissions }) => ({
    id,
    requestedAt,
    updatedAt,
    permissions,
  }));
  const result = await request<{ current: boolean }>(
    "/api/consent-links",
    "POST",
    { kind: "parent", action: "recheck", links },
    { accountId, timeoutMs: 3000 },
  );
  return result.current === true;
}

type Toast = (message: string, error?: boolean) => void;
export function useConsentLinks(
  kind: ConsentKind,
  onToast: Toast,
  accountId?: string,
  guardian = false,
) {
  const [snapshot, setSnapshot] = useState<{
    accountId?: string;
    kind: ConsentKind;
    links: ConsentLink[];
    refreshAt?:number;
  }>();
  const links =
    snapshot?.accountId === accountId && snapshot?.kind === kind
      ? snapshot.links
      : noConnections;
  const generation = useRef(0);
  const advanceGeneration = useCallback(() => ++generation.current, []);
  const clear = useCallback(() => {
    advanceGeneration();
    setSnapshot(undefined);
  }, [advanceGeneration]);
  const watch = useFamilyUpdates(guardian ? accountId : undefined, clear);
  const [view, setView] = useState<ConsentResponse["view"]>("outgoing");
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const mutationPending = useRef(false);
  const loadedKind = useRef<ConsentKind | null>(null);
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  useEffect(()=>{
    if(snapshot?.refreshAt===undefined)return;
    const timer=setTimeout(()=>{clear();refresh();},Math.min(2147483647,Math.max(0,snapshot.refreshAt-performance.now())));
    return ()=>clearTimeout(timer);
  },[snapshot,clear,refresh]);
  useEffect(() => {
    const invalidate = () => {
      clear();
      refresh();
    };
    const onFocus = () => refresh();
    const onVisibility = () => {
      if (document.hidden) clear();
      else invalidate();
    };
    const channel =
      typeof BroadcastChannel === "undefined"
        ? null
        : new BroadcastChannel("sat-consent-changed");
    if (channel) channel.onmessage = invalidate;
    window.addEventListener("offline", clear);
    window.addEventListener("online", invalidate);
    window.addEventListener("pageshow", invalidate);
    window.addEventListener("pagehide", clear);
    document.addEventListener("visibilitychange", onVisibility);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 30_000);
    window.addEventListener("focus", onFocus);
    return () => {
      channel?.close();
      window.removeEventListener("offline", clear);
      window.removeEventListener("online", invalidate);
      window.removeEventListener("pageshow", invalidate);
      window.removeEventListener("pagehide", clear);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh, clear]);
  useEffect(() => {
    if (guardian && !watch.version) return;
    let mounted = true;
    const epoch = advanceGeneration();
    const started=performance.now();
    // Background permission checks must not unmount open forms and discard drafts.
    setLoading(loadedKind.current !== kind);
    setError("");
    void request<ConsentResponse>(
      "/api/consent-links?kind=" + kind,
      "GET",
      undefined,
      { timeoutMs: 15_000, accountId },
    )
      .then((result) => {
        if (mounted && epoch === generation.current) {
          loadedKind.current = kind;
          setLoadFailed(false);
          // Use server time and the start of the request to avoid trusting
          // the local clock or displaying a response already past its grant.
          const deadlines=result.links.flatMap(item=>guardianScopes.flatMap(scope=>{
            const until=item.expires?.[scope];
            return item.permissions?.[scope] && until!==undefined?[until]:[];
          }));
          for (const link of result.links) {
            for (const room of link.classrooms ?? []) {
              if (room.expiresAt !== undefined) deadlines.push(room.expiresAt);
              if (room.nextOfferExpiry !== undefined) deadlines.push(room.nextOfferExpiry);
            }
          }
          const cutoff=started+Math.min(...deadlines)-result.serverTime;
          if(cutoff<=performance.now()){clear();refresh();return;}
          const reminders=result.links.flatMap(link=>link.scoreReminder && link.scoreReminder>result.serverTime?[link.scoreReminder]:[]);
          const due=performance.now()+Math.min(...reminders)-result.serverTime;
          const refreshAt=Math.min(cutoff,due);
          setSnapshot({ accountId, kind, links: result.links,refreshAt:Number.isFinite(refreshAt)?refreshAt:undefined });
          setView(result.view);
        }
      })
      .catch((err) => {
        if (mounted && epoch === generation.current) {
          loadedKind.current = null;
          setLoadFailed(true);
          setSnapshot(undefined);
          setError(
            err instanceof Error && err.name !== "TimeoutError"
              ? err.message
              : "Connections took too long to load. Try again.",
          );
        }
      })
      .finally(() => {
        if (mounted && epoch === generation.current) {
          setLoading(false);
        }
      });
    return () => {
      mounted = false;
      advanceGeneration();
    };
  }, [accountId, kind, version, guardian, watch.version, advanceGeneration]);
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
      }>(
        "/api/consent-links",
        "POST",
        { kind, action, ...payload },
        { accountId },
      );
      advanceGeneration();
      if (
        action === "withdraw" ||
        action === "revoke" ||
        action === "sharing" ||
        action === "assignment-sharing"
      )
        setSnapshot(undefined);
      if (typeof BroadcastChannel !== "undefined") {
        const channel = new BroadcastChannel("sat-consent-changed");
        channel.postMessage(null);
        channel.close();
      }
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
  const reconnecting = guardian && !watch.version;
  return {
    links: reconnecting ? noConnections : links,
    view,
    // Do not render an empty household while a withdrawn snapshot is reloading.
    loading: reconnecting ? !watch.failed : loading || (guardian && !snapshot && !loadFailed),
    loadFailed: reconnecting || loadFailed,
    error:
      reconnecting && watch.failed
        ? "Reconnecting to confirm sharing permissions…"
        : error,
    busy,
    refresh,
    mutate,
    generation,
  };
}
