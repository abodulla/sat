import type { CSSProperties } from "react";
import type { WorkspaceAppearance } from "@/lib/domain/workspace-appearance";
import type { WorkspaceTheme } from "@/features/dashboard/workspaceTheme";

const accentColors = {
  indigo: "#4c53d2",
  forest: "#247657",
  rose: "#b4396b",
};

const channelValues = (hex: string) =>
  [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));

function luminance(channels: number[]) {
  const linear = channels.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

function accessibleAccent(hex: string, dark: boolean) {
  const channels = channelValues(hex);
  // Leave a margin for both workspace surfaces and their tinted selection states.
  const surface = luminance(channelValues(dark ? "#263758" : "#e3e9f8"));
  const boundary = dark ? 255 : 0;
  for (let step = 0; step <= 100; step++) {
    const color = channels.map((channel) =>
      Math.round(channel + ((boundary - channel) * step) / 100),
    );
    const light = luminance(color);
    const ratio =
      (Math.max(surface, light) + 0.05) / (Math.min(surface, light) + 0.05);
    if (ratio >= 5) {
      return {
        color:
          "#" +
          color
            .map((channel) => channel.toString(16).padStart(2, "0"))
            .join(""),
        ink: light > 0.179 ? "#000" : "#fff",
      };
    }
  }
  return { color: dark ? "#fff" : "#000", ink: dark ? "#000" : "#fff" };
}

export function appearancePresentation(
  appearance: WorkspaceAppearance,
  theme: WorkspaceTheme,
) {
  const dark = theme === "dark";
  const accent =
    appearance.accent === "default"
      ? null
      : accessibleAccent(
          appearance.accent === "custom"
            ? appearance.customColor
            : accentColors[appearance.accent],
          dark,
        );
  const radius =
    appearance.radius === null ? undefined : appearance.radius + "px";
  const card =
    appearance.cards === "square"
      ? "0px"
      : appearance.cards === "rounded"
        ? (radius ?? "24px")
        : radius;
  const button = {
    default: radius,
    square: "0px",
    rounded: radius ?? "14px",
    pill: "999px",
  }[appearance.buttons];
  const shadow = {
    default: undefined,
    off: "none",
    soft: "0 3px 12px rgb(0 0 0 / 12%)",
    raised: "0 12px 28px rgb(0 0 0 / 22%)",
  }[appearance.shadows];
  const speedFactor = { default: undefined, quick: 0.65, slow: 1.6 }[
    appearance.speed
  ];
  const chart =
    appearance.chartPalette === "high-contrast"
      ? dark
        ? ["#ffcf70", "#8df0c5", "#9ecaff"]
        : ["#765000", "#00775b", "#274fb4"]
      : appearance.chartPalette === "monochrome"
        ? dark
          ? ["#edf4ff", "#a3b8dd", "#7891ba"]
          : ["#1e355f", "#3e5c88", "#5e7089"]
        : null;

  return {
    "data-appearance-accent": accent ? "custom" : undefined,
    "data-appearance-cards": card ? "custom" : undefined,
    "data-appearance-buttons": button ? "custom" : undefined,
    "data-appearance-shadow": shadow ? "custom" : undefined,
    "data-appearance-effects": appearance.effects,
    "data-appearance-motion": appearance.motion,
    "data-appearance-speed": appearance.speed,
    "data-appearance-sidebar": appearance.sidebar,
    "data-appearance-chart": appearance.chartStyle,
    "data-appearance-palette": appearance.chartPalette,
    style: {
      "--appearance-accent": accent?.color,
      "--appearance-ink": accent?.ink,
      "--appearance-card-radius": card,
      "--appearance-button-radius": button,
      "--appearance-shadow": shadow,
      "--appearance-speed-factor": speedFactor,
      "--appearance-chart-total": chart?.[0],
      "--appearance-chart-rw": chart?.[1],
      "--appearance-chart-math": chart?.[2],
    } as CSSProperties,
  };
}
