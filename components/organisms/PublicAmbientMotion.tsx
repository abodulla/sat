"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useState } from "react";

const STORAGE_KEY = "sat-studio-public-motion-paused";

/** Decorative layers only: motion never changes content, focus or navigation. */
export function PublicAmbientMotion() {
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
          <defs>
            <linearGradient id="public-ambient-ribbon-blue" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#b7d5f6" stopOpacity=".12" />
              <stop offset="52%" stopColor="#9fc5f1" stopOpacity=".32" />
              <stop offset="100%" stopColor="#80b4ef" stopOpacity=".28" />
            </linearGradient>
          </defs>
          <path d="M-120 440 C180 230 345 270 620 426 S1070 510 1560 160 L1560 340 C1150 660 890 655 620 510 S175 320 -120 565 Z" fill="url(#public-ambient-ribbon-blue)" />
          <path d="M-120 428 C180 218 345 258 620 414 S1070 498 1560 148" fill="none" stroke="#ffffff" strokeOpacity=".8" strokeWidth="1.5" />
          <path d="M-120 453 C180 243 345 283 620 439 S1070 523 1560 173" fill="none" stroke="#8cb5e8" strokeOpacity=".22" strokeWidth="1" />
          <path d="M480 175 C900 210 1140 -35 1560 -90" fill="none" stroke="#ffffff" strokeOpacity=".8" strokeWidth="2" />
        </svg>
        <svg className="public-ambient__wave public-ambient__wave--front" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" focusable="false">
          <defs>
            <linearGradient id="public-ambient-ribbon-ice" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#98b6e8" stopOpacity=".24" />
              <stop offset="48%" stopColor="#b7d7f5" stopOpacity=".18" />
              <stop offset="100%" stopColor="#9fbdf0" stopOpacity=".32" />
            </linearGradient>
          </defs>
          <path d="M-160 870 C170 565 450 600 740 735 S1220 760 1580 500 L1580 760 C1240 1010 975 950 690 830 S135 760 -160 1010 Z" fill="url(#public-ambient-ribbon-ice)" />
          <path d="M-160 855 C170 550 450 585 740 720 S1220 745 1580 485" fill="none" stroke="#ffffff" strokeOpacity=".9" strokeWidth="1.8" />
          <path d="M-160 880 C170 575 450 610 740 745 S1220 770 1580 510" fill="none" stroke="#ffffff" strokeOpacity=".6" strokeWidth="1" />
        </svg>
        <div className="public-ambient__dots" />
      </div>
      <button type="button" className="public-motion-toggle" aria-label={paused ? "Resume background motion" : "Pause background motion"} onClick={toggleMotion}>
        {paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
        {paused ? "Resume motion" : "Pause motion"}
      </button>
    </>
  );
}
