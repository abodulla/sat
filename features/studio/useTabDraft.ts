"use client";
import { createContext, useContext, useMemo } from "react";

export const DraftOwner = createContext("");
// A tab owns its unfinished edits. Two sessions must never replace each
// other's private drafts. Persist only explicit fields, never entire records.
export function useTabDraft<T>(subject: string) {
  const owner = useContext(DraftOwner);
  return useMemo(() => {
    const key = "sat:draft:1:" + owner + ":" + subject;
    const unavailable = () => queueMicrotask(() => window.dispatchEvent(new Event("sat-draft-error")));
    return {
      read(): T | undefined {
        if (!owner || !subject || typeof window === "undefined") return;
        try {
          const raw = sessionStorage.getItem(key);
          if (!raw) return;
          const saved = JSON.parse(raw);
          if (saved.until > Date.now()) return saved.value;
          sessionStorage.removeItem(key);
        } catch { unavailable(); }
      },
      write(value?: T) {
        if (!owner || !subject || typeof window === "undefined") return;
        try {
          if (value === undefined) sessionStorage.removeItem(key);
          else sessionStorage.setItem(key, JSON.stringify({value, until:Date.now()+86400000}));
        } catch { unavailable(); }
      }
    };
  }, [owner,subject]);
}
