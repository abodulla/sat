"use client";

import { Bell, ChevronDown, Layers, Sparkles } from "lucide-react";
import type { useStudioController } from "@/features/studio/useStudioController";

type Session = ReturnType<typeof useStudioController>;

/** Student mode changes still use the eligibility-aware preview dialog. */
export function OverviewSwitch({
  dynamic,
  onOpen,
}: {
  dynamic?: boolean;
  onOpen: () => void;
}) {
  const Icon = dynamic ? Layers : Sparkles;
  return (
    <button
      type="button"
      id="workspace-experience-switch"
      className="ov-mode"
      aria-label="Switch workspace"
      aria-haspopup="dialog"
      onClick={onOpen}
    >
      <Icon size={21} aria-hidden />
      {dynamic ? "Dynamic" : "AI"}
      <ChevronDown size={15} aria-hidden />
    </button>
  );
}

export function OverviewNotifications({ controller }: { controller: Session }) {
  const role = controller.accountRole;
  if (role !== "student" && role !== "parent" && role !== "center") return null;
  return (
    <button
      type="button"
      className="ov-bell"
      title="Notifications"
      aria-label="Open notifications"
      onClick={() => controller.openDestination(`${role}-notifications`)}
    >
      <Bell size={20} aria-hidden />
    </button>
  );
}
