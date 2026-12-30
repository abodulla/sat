export type WorkspaceExperience = "ai" | "dynamic";

export function isWorkspaceExperience(
  value: unknown,
): value is WorkspaceExperience {
  return value === "ai" || value === "dynamic";
}

export function defaultWorkspaceExperience(
  value: unknown,
): WorkspaceExperience {
  return isWorkspaceExperience(value) ? value : "ai";
}

// Next inlines this public value into both bundles. Change it before building.
export const dynamicWorkspaceEnabled =
  process.env.NEXT_PUBLIC_ENABLE_DYNAMIC_WORKSPACE === "true";

export const availableWorkspaceModes: readonly WorkspaceExperience[] =
  dynamicWorkspaceEnabled ? ["ai", "dynamic"] : ["ai"];

/** Project a saved preference without changing it or granting a feature. */
export function effectiveWorkspaceExperience(
  saved: unknown,
  eligible?: Record<WorkspaceExperience, boolean>,
): WorkspaceExperience | null {
  const preferred = defaultWorkspaceExperience(saved);
  const allowed = (mode: WorkspaceExperience) =>
    !eligible || eligible[mode] === true;
  if (availableWorkspaceModes.includes(preferred) && allowed(preferred))
    return preferred;
  return availableWorkspaceModes.find(allowed) ?? null;
}
