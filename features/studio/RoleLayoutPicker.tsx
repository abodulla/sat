"use client";
import type { useStudioController } from "./useStudioController";
import { isWorkspaceExperience } from "@/lib/domain/workspace-experience";
export function RoleLayoutPicker({
  controller: c,
}: {
  controller: ReturnType<typeof useStudioController>;
}) {
  if (c.mode !== "cloud" || !c.accountRole || c.accountRole === "student")
    return null;
  return (
    <div className="role-layout-picker">
      <label>
        Workspace layout
        <select
          id="role-mode-choice"
          value={c.workspaceExperience}
          disabled={c.workspaceExperienceBusy}
          onChange={(e) => {
            const value = e.target.value;
            if (isWorkspaceExperience(value)) void c.setWorkspaceExperience(value);
          }}
        >
          <option value="ai">AI · Grouped menu</option>
          <option value="dynamic">Dynamic · Section tabs</option>
        </select>
      </label>
      {c.workspaceExperienceError && (
        <small role="alert">{c.workspaceExperienceError}</small>
      )}
    </div>
  );
}
