export const appearanceOptions = {
  accent: ["default", "indigo", "forest", "rose", "custom"],
  motion: ["default", "subtle", "off"],
  speed: ["default", "quick", "slow"],
  cards: ["default", "square", "rounded"],
  buttons: ["default", "square", "rounded", "pill"],
  shadows: ["default", "off", "soft", "raised"],
  effects: ["default", "plain", "circles"],
  dashboard: ["default", "study", "progress"],
  sidebar: ["default", "compact", "collapsed"],
  chartPalette: ["default", "high-contrast", "monochrome"],
  chartStyle: ["default", "points"],
} as const;

type AppearanceChoices = {
  [
    Key in keyof typeof appearanceOptions
  ]: (typeof appearanceOptions)[Key][number];
};

export type WorkspaceAppearance = AppearanceChoices & {
  customColor: string;
  radius: number | null;
};

export type WorkspaceAppearanceSnapshot = {
  appearance: WorkspaceAppearance;
  revision: number;
};

export const defaultWorkspaceAppearance: WorkspaceAppearance = Object.freeze({
  accent: "default",
  customColor: "#4055df",
  motion: "default",
  speed: "default",
  cards: "default",
  buttons: "default",
  radius: null,
  shadows: "default",
  effects: "default",
  dashboard: "default",
  sidebar: "default",
  chartPalette: "default",
  chartStyle: "default",
});

const hexColor = /^#[0-9a-f]{6}$/i;
const appearanceKeys = Object.keys(
  appearanceOptions,
) as (keyof AppearanceChoices)[];

function readChoice<Key extends keyof AppearanceChoices>(
  key: Key,
  value: unknown,
): AppearanceChoices[Key] {
  const options: readonly unknown[] = appearanceOptions[key];
  return options.includes(value)
    ? (value as AppearanceChoices[Key])
    : defaultWorkspaceAppearance[key];
}

export function normalizeWorkspaceAppearance(
  value: unknown,
): WorkspaceAppearance {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return { ...defaultWorkspaceAppearance };
  const input = value as Record<string, unknown>;
  return {
    accent: readChoice("accent", input.accent),
    customColor:
      typeof input.customColor === "string" && hexColor.test(input.customColor)
        ? input.customColor.toLowerCase()
        : defaultWorkspaceAppearance.customColor,
    motion: readChoice("motion", input.motion),
    speed: readChoice("speed", input.speed),
    cards: readChoice("cards", input.cards),
    buttons: readChoice("buttons", input.buttons),
    radius:
      typeof input.radius === "number" &&
      Number.isInteger(input.radius) &&
      input.radius >= 0 &&
      input.radius <= 32
        ? input.radius
        : null,
    shadows: readChoice("shadows", input.shadows),
    effects: readChoice("effects", input.effects),
    dashboard: readChoice("dashboard", input.dashboard),
    sidebar: readChoice("sidebar", input.sidebar),
    chartPalette: readChoice("chartPalette", input.chartPalette),
    chartStyle: readChoice("chartStyle", input.chartStyle),
  };
}

export function parseWorkspaceAppearance(value: unknown): WorkspaceAppearance {
  const appearance = normalizeWorkspaceAppearance(value);
  const input = value as Partial<WorkspaceAppearance> | null;
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    Object.keys(input).length !==
      Object.keys(defaultWorkspaceAppearance).length ||
    appearanceKeys.some((key) => input[key] !== appearance[key]) ||
    input.radius !== appearance.radius ||
    typeof input.customColor !== "string" ||
    input.customColor.toLowerCase() !== appearance.customColor
  )
    throw new TypeError("Choose valid workspace appearance settings.");
  return appearance;
}

export function readWorkspaceAppearance(
  snapshot?: WorkspaceAppearanceSnapshot,
): WorkspaceAppearanceSnapshot {
  const revision = snapshot?.revision;
  return {
    appearance: normalizeWorkspaceAppearance(snapshot?.appearance),
    revision:
      typeof revision === "number" &&
      Number.isSafeInteger(revision) &&
      revision >= 0
        ? revision
        : 0,
  };
}
