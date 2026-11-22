"use client";

import { useCallback, useEffect, useState } from "react";
import {
  nextWorkspaceTheme,
  normalizeWorkspaceTheme,
  WORKSPACE_THEME_STORAGE_KEY,
  type WorkspaceTheme,
} from "../workspaceTheme";

/** Keeps the approved Hybrid appearance preference local to this browser. */
export function useWorkspaceTheme() {
  const [theme, setTheme] = useState<WorkspaceTheme>("light");

  useEffect(() => {
    try {
      const stored = normalizeWorkspaceTheme(
        window.localStorage.getItem(WORKSPACE_THEME_STORAGE_KEY),
      );
      if (stored) setTheme(stored);
    } catch {
      // Private browsing and disabled storage must not prevent navigation.
    }
  }, []);

  const toggleTheme = useCallback(() => {
    const next = nextWorkspaceTheme(theme);
    setTheme(next);

    try {
      window.localStorage.setItem(WORKSPACE_THEME_STORAGE_KEY, next);
    } catch {
      // Switching themes still works when persistence is unavailable.
    }
  }, [theme]);

  return { theme, toggleTheme };
}
