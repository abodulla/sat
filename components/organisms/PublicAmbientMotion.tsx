"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { Pause, Play } from "lucide-react";
import { useEffect, useState } from "react";

const STORAGE_KEY = "sat-studio-public-motion-paused";

/** Decorative layers only: motion never changes content, focus or navigation. */
export function PublicAmbientMotion() {
  const { t: ui } = useInterfaceLanguage();
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    try {
      setPaused(window.localStorage.getItem(STORAGE_KEY) === "true");
    } catch {
      // The control still works when browser storage is unavailable.
    }
  }, []);

  function toggleMotion() {
    const next = !paused;
    setPaused(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, String(next));
    } catch {
      // Keep the preference for this page even without storage.
    }
  }

  return (
    <>
      <div className="public-ambient" data-paused={paused} aria-hidden="true">
        <div className="public-ambient__glow" />
        <svg className="public-ambient__wave public-ambient__wave--back" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" focusable="false">
          <g fill="none" stroke="currentColor" strokeWidth="1.25">
            {Array.from({ length: 12 }, (_, index) => (
              <path key={index} d={`M-200 ${470 + index * 22} C90 ${100 + index * 22} 320 ${140 + index * 22} 590 ${440 + index * 22} S1110 ${570 + index * 22} 1640 ${110 + index * 22}`} opacity={0.56 - index * 0.027} />
            ))}
          </g>
        </svg>
        <svg className="public-ambient__wave public-ambient__wave--front" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" focusable="false">
          <g fill="none" stroke="currentColor" strokeWidth="1">
            {Array.from({ length: 8 }, (_, index) => (
              <path key={index} d={`M-150 ${910 + index * 19} C150 ${530 + index * 19} 435 ${590 + index * 19} 720 ${730 + index * 19} S1230 ${790 + index * 19} 1600 ${490 + index * 19}`} opacity={0.45 - index * 0.037} />
            ))}
          </g>
        </svg>
        <div className="public-ambient__sphere public-ambient__sphere--large" />
        <div className="public-ambient__sphere public-ambient__sphere--medium" />
        <div className="public-ambient__sphere public-ambient__sphere--small" />
        <div className="public-ambient__dots" />
      </div>
      <button type="button" className="public-motion-toggle" aria-label={paused ? ui("Resume background motion") : ui("Pause background motion")} onClick={toggleMotion}>
        {paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
        {paused ? ui("Resume motion") : ui("Pause motion")}
      </button>
    </>
  );
}
