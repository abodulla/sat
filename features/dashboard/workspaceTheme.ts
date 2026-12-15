/**
 * Visual preferences only. Authentication, account roles and learner data are
 * deliberately independent of the browser's appearance preference.
 */
export type WorkspaceTheme = "light" | "dark";

export type WorkspaceThemePreference = WorkspaceTheme | "system";

export const WORKSPACE_THEME_STORAGE_KEY = "sat-studio.workspace-theme.v2";

export function normalizeWorkspaceTheme(value: unknown): WorkspaceTheme | null {
  return value === "light" || value === "dark" ? value : null;
}

export function nextWorkspaceTheme(current: WorkspaceTheme): WorkspaceTheme {
  return current === "light" ? "dark" : "light";
}
