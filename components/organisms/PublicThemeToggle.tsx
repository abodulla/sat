"use client";

import { Moon, Sun } from "lucide-react";
import { useLayoutEffect, useState } from "react";

type PublicTheme = "light" | "dark";
const STORAGE_KEY = "sat-studio-public-theme";

function readPreference(): PublicTheme | null {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

/** Independent of the signed-in workspace theme. */
export function PublicThemeToggle() {
  const [theme, setTheme] = useState<PublicTheme>("light");

  // The page loader may already have applied a saved dark theme. Match the
  // button's label and action to that theme before the first visible frame.
  useLayoutEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => {
      const saved = readPreference();
      const next = saved ?? (media.matches ? "dark" : "light");
      document.documentElement.dataset.publicTheme = next;
      setTheme(next);
    };
    sync();
    media.addEventListener("change", sync);
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) sync();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      media.removeEventListener("change", sync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.publicTheme = next;
    setTheme(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // The current page remains usable when storage is blocked.
    }
  }

  return (
    <button
      className="public-theme-toggle"
      type="button"
      onClick={toggle}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      title={theme === "dark" ? "Light mode" : "Dark mode"}
    >
      {theme === "dark" ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
    </button>
  );
}
