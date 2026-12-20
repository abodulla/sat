import { appearanceOptions } from "./workspace-appearance.ts";

// Student personalization stays in the entitlement-controlled store.
export const displayOptions = {
  theme: ["light", "dark", "system"],
  text: ["standard", "large", "largest"],
  alerts: ["all", "enrollment", "feedback", "none"],
  accent: appearanceOptions.accent.filter(value => value !== "custom"),
  motion: appearanceOptions.motion,
  sidebar: appearanceOptions.sidebar,
  cards: appearanceOptions.cards,
  buttons: appearanceOptions.buttons,
  effects: appearanceOptions.effects,
  shadows: appearanceOptions.shadows,
  speed: appearanceOptions.speed,
} as const;
export type Display = { [K in keyof typeof displayOptions]: typeof displayOptions[K][number] };
export const defaultDisplay = Object.fromEntries(
  Object.entries(displayOptions).map(([key, options]) => [key, options[0]])
) as Display;
export function validDisplayPatch(value: unknown, role: string): value is Partial<Display> {
  return !!value && typeof value === "object" && !Array.isArray(value) &&
    Object.entries(value).every(([key, option]) =>
      Object.hasOwn(displayOptions, key) &&
      (role !== "student" || key === "theme" || key === "text") &&
      (role === "instructor" || key !== "alerts") &&
      (displayOptions[key as keyof Display] as readonly string[]).includes(option));
}
