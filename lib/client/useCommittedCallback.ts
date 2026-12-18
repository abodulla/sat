"use client";
import { useCallback, useLayoutEffect, useRef } from "react";

/** For timers, listeners and one-shot focus requests. Refresh their handler on
 * commit without restarting a countdown or overwriting an in-progress edit. */
export function useCommittedCallback<Args extends unknown[], Result>(
  handler: (...args: Args) => Result,
) {
  const latest = useRef(handler);
  useLayoutEffect(() => {
    latest.current = handler;
  }, [handler]);
  return useCallback((...args: Args) => latest.current(...args), []);
}
