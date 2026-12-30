"use client";
import { Layers, Sparkle } from "lucide-react";
import type { useStudioController } from "./useStudioController";
import { dynamicWorkspaceEnabled, isWorkspaceExperience } from "@/lib/domain/workspace-experience";
export function RoleLayoutPicker({
  controller: c,
}: {
  controller: ReturnType<typeof useStudioController>;
}) {
  if (!dynamicWorkspaceEnabled || c.mode !== "cloud" || !c.accountRole || c.accountRole === "student")
    return null;
  const overview = c.page === "dashboard" || c.workspaceExperience === "ai";
  const Icon = c.workspaceExperience === "ai" ? Sparkle : Layers;
  return (
    <div className="role-layout-picker">
      <label>
        {overview && <Icon size={21} aria-hidden />}
        <span className={overview ? "studio-sr" : undefined}>
          Workspace layout
        </span>
        <select
          id="role-mode-choice"
          value={c.workspaceExperience}
          disabled={c.workspaceExperienceBusy}
          onChange={(e) => {
            const value = e.target.value;
            if (isWorkspaceExperience(value))
              void c.setWorkspaceExperience(value);
          }}
        >
          <option value="ai">{overview ? "AI" : "AI · Grouped menu"}</option>
          <option value="dynamic">
            {overview ? "Dynamic" : "Dynamic · Section tabs"}
          </option>
        </select>
      </label>
      {c.workspaceExperienceError && (
        <small role="alert">{c.workspaceExperienceError}</small>
      )}
    </div>
  );
}
