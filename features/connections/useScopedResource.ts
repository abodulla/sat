"use client";
import { useEffect, useCallback, useRef, useState } from "react";
import { request } from "@/lib/client/api";

/** Never carry a private panel across a change of account, room or learner. */
export function useScopedResource<T>(accountId: string, url: string) {
  const key = JSON.stringify([accountId, url]);
  const seq = useRef(0),
    saving = useRef(false);
  const [result, set] = useState<{ key: string; value?: T; error?: string; requestedAt?: number }>({
    key: "",
  });
  const [busy, pending] = useState(false);
  const update = useCallback(
    async (input?: object) => {
      if (!navigator.onLine) {
        set({key,error:"Offline. Reconnect to check permissions and reload."});
        return false;
      }
      if (saving.current || document.hidden) return false;
      const token = ++seq.current;
      const requestedAt = performance.now();
      if (input) {
        saving.current = true;
        pending(true);
      }
      try {
        const data = await request<T>(url, input ? "POST" : "GET", input, {
          accountId,
          timeoutMs: 12000,
        });
        if (token !== seq.current) return false;
        set({ key, value: data, requestedAt });
        return true;
      } catch (error) {
        if (token === seq.current)
          set({ key, error: (error as Error).message });
        return false;
      } finally {
        if (input && token === seq.current) {
          saving.current = false;
          pending(false);
        }
      }
    },
    [accountId, url, key],
  );
  useEffect(() => {
    const invalidate = () => { seq.current++; };
    const reset = () => {
      invalidate();
      saving.current = false;
      pending(false);
      set({ key: "" });
    };
    const changed = () => {
      reset();
      void update();
    };
    changed();
    const tick = setInterval(() => void update(), 20000);
    document.addEventListener("visibilitychange", changed);
    window.addEventListener("offline", changed);
    window.addEventListener("online", changed);
    return () => {
      invalidate();
      clearInterval(tick);
      document.removeEventListener("visibilitychange", changed);
      window.removeEventListener("offline", changed);
      window.removeEventListener("online", changed);
    };
  }, [update]);
  return {
    value: result.key === key ? result.value : undefined,
    requestedAt: result.key === key ? result.requestedAt : undefined,
    error: result.key === key ? result.error : undefined,
    busy,
    update,
  };
}
