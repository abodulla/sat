"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { Moon, Sun } from "lucide-react";
import type { WorkspaceTheme } from "@/features/dashboard/workspaceTheme";

type WorkspaceThemeToggleProps = {
  theme: WorkspaceTheme;
  onToggle: () => void;
};

/** Reusable, accessible appearance control for every authenticated role. */
export function WorkspaceThemeToggle({
  theme,
  onToggle,
}: WorkspaceThemeToggleProps) {
  const { t: ui } = useInterfaceLanguage();
  const nextTheme = theme === "light" ? "dark" : "light";
  const Icon = theme === "light" ? Moon : Sun;

  return (
    <button
      type="button"
      className="workspace-theme-toggle"
      onClick={onToggle}
      aria-label={"Switch to " + nextTheme + " mode"}
      title={"Switch to " + nextTheme + " mode"}
    >
      <Icon size={17} aria-hidden="true" />
      <span className="workspace-theme-toggle__label">
        {theme === "light" ? ui("Light") : ui("Dark")} {ui("mode")}
      </span>
    </button>
  );
}
