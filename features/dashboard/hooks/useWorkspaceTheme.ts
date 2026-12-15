"use client";

import { useCallback, useEffect, useState } from "react";
import {
  nextWorkspaceTheme,
  normalizeWorkspaceTheme,
  WORKSPACE_THEME_STORAGE_KEY,
  type WorkspaceThemePreference,
} from "../workspaceTheme";

/** The browser stores the preference. The shell only receives a resolved theme. */
export function useWorkspaceTheme() {
  const [preference, setPreference] = useState<WorkspaceThemePreference>("light");
  const [systemDark, setSystemDark] = useState(false);
  const [temporary, setTemporary] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => setSystemDark(media.matches);
    sync();
    media.addEventListener("change", sync);
    try {
      const saved = window.localStorage.getItem(WORKSPACE_THEME_STORAGE_KEY);
      setPreference(saved === "system" ? saved : normalizeWorkspaceTheme(saved) ?? "light");
    } catch {
      setTemporary(true);
    }
    return () => media.removeEventListener("change", sync);
  }, []);

  const selectTheme = useCallback((next: WorkspaceThemePreference) => {
    setPreference(next);
    try {
      window.localStorage.setItem(WORKSPACE_THEME_STORAGE_KEY, next);
      setTemporary(false);
    } catch {
      setTemporary(true);
    }
  }, []);

  const theme = preference === "system" ? (systemDark ? "dark" : "light") : preference;
  const toggleTheme = useCallback(() => selectTheme(nextWorkspaceTheme(theme)), [theme, selectTheme]);
  return { theme, preference, selectTheme, toggleTheme, temporary };
}
