"use client";
import { useEffect, useState } from "react";
import { request } from "@/lib/client/api";

export function useContentExclusions() {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState({
    blocked: new Set<string>(),
    loading: true,
    error: "",
  });
  useEffect(() => {
    let current = true;
    setState((old) => ({ ...old, loading: true, error: "" }));
    request<{ blocked: string[] }>("/api/study-materials")
      .then((data) => {
        if (current)
          setState({
            blocked: new Set(data.blocked),
            loading: false,
            error: "",
          });
      })
      .catch(() => {
        if (current)
          setState((old) => ({
            ...old,
            loading: false,
            error: "Study materials could not be checked. Retry to continue.",
          }));
      });
    return () => {
      current = false;
    };
  }, [revision]);
  return { ...state, reload: () => setRevision((r) => r + 1) };
}
