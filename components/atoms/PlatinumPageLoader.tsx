"use client";

import { useEffect, useState } from "react";
import { BrandMark } from "./HybridBrand";
import styles from "./PlatinumPageLoader.module.css";

/** Displayed only while the underlying route or session is actually loading. */
export function PlatinumPageLoader({ message = "Loading SAT Studio…" }: { message?: string }) {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    try {
      const theme = window.localStorage.getItem("sat-studio-public-theme");
      if (theme === "light" || theme === "dark") {
        document.documentElement.dataset.publicTheme = theme;
      } else {
        document.documentElement.dataset.publicTheme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
      }
      setPaused(window.localStorage.getItem("sat-studio-public-motion-paused") === "true");
    } catch {
      // CSS follows the system theme and reduced-motion preference without storage.
    }
  }, []);

  return (
    <main className={"public-landing " + styles.screen} data-paused={paused} aria-busy="true">
      <svg className={styles.waves} viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
        <g fill="none" stroke="currentColor" strokeWidth="1.5">
          {Array.from({length: 10}, (_, i) => (
            <path key={i} d={`M-160 ${460+i*24} C130 ${70+i*24} 340 ${140+i*24} 600 ${440+i*24} S1100 ${560+i*24} 1600 ${100+i*24}`} />
          ))}
        </g>
      </svg>
      <div className={styles.pearl} aria-hidden="true"/>
      <div className={styles.center} data-platinum-surface="card" role="status" aria-live="polite">
        <div className={styles.mark} aria-hidden="true">
          <span className={styles.orbit}/>
          <span className={styles.orbitInner}/>
          <BrandMark size={58} />
        </div>
        <p className={styles.brand}>SAT Studio</p>
        <p className={styles.title}>{message}</p>
        <div className={styles.track} aria-hidden="true"><i/></div>
      </div>
    </main>
  );
}
