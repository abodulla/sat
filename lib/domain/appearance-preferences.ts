import {
  APPEARANCE_CHOICES,
  PREFERENCE_FEATURES,
  type AppearanceChoices,
  type WorkspacePreferencePatch,
  type WorkspacePreferences,
} from "./entitlements.ts";

// Structural boundary with the student controls. No UI or storage dependency.
export type AppearanceControls = {
  [K in keyof AppearanceChoices]: AppearanceChoices[K] | "default";
} & {
  cards: "default" | "square" | "rounded";
  customColor: string;
  radius: number | null;
};

export function appearanceFeature(key: keyof AppearanceControls) {
  if (key === "cards") return PREFERENCE_FEATURES.componentShape;
  if (key === "customColor") return PREFERENCE_FEATURES.accentColor;
  return PREFERENCE_FEATURES[key];
}

const choiceKeys = Object.keys(
  APPEARANCE_CHOICES,
) as (keyof AppearanceChoices)[];

/** Use only the effective values returned for the current session. */
export function appearanceFromPreferences(
  values: Partial<WorkspacePreferences>,
  defaults: AppearanceControls,
): AppearanceControls {
  const controls = { ...defaults };
  for (const key of choiceKeys) {
    if (values[key] !== undefined)
      Object.assign(controls, { [key]: values[key] });
  }
  if (values.accentColor) {
    controls.customColor = values.accentColor;
    if (!values.accent) controls.accent = "custom";
  }
  if (values.componentShape === "square" || values.componentShape === "rounded")
    controls.cards = values.componentShape;
  if (values.radius !== undefined) controls.radius = values.radius;
  return controls;
}

/** Diff against the same revision's effective controls. Never clear hidden settings. */
export function appearancePreferencePatch(
  saved: AppearanceControls,
  draft: AppearanceControls,
): WorkspacePreferencePatch {
  const patch: WorkspacePreferencePatch = {};
  for (const key of choiceKeys) {
    if (saved[key] !== draft[key]) {
      const value = draft[key];
      Object.assign(patch, { [key]: value === "default" ? null : value });
    }
  }
  if (saved.cards !== draft.cards)
    patch.componentShape = draft.cards === "default" ? null : draft.cards;
  if (saved.radius !== draft.radius) patch.radius = draft.radius;
  if (draft.accent === "default") {
    if (saved.accent !== "default") patch.accentColor = null;
  } else if (
    saved.customColor !== draft.customColor ||
    (draft.accent === "custom" && saved.accent !== "custom")
  )
    patch.accentColor = draft.customColor;
  return patch;
}
