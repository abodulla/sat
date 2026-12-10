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
