"use client";

import { useEffect, useRef, useState } from "react";

/** Match the SVG plot to the available card width so its axis labels stay
 * readable on a phone and when the assistant takes part of the viewport. */
export function useStudentTrendWidth(ai: boolean, originalWidth: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(originalWidth);
  useEffect(() => {
    if (!ai || !ref.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const next = Math.round(entry.contentRect.width);
      if (next > 0) setWidth(Math.max(240, Math.min(originalWidth, next)));
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ai, originalWidth]);
  return { ref, width: ai ? width : originalWidth };
}
