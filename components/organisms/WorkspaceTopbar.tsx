"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import {useLanguage} from "@/features/studio/Language";
import { ChevronsLeft, Menu, PanelLeftClose, PanelLeftOpen, PanelsTopLeft } from "lucide-react";
import { CommandPalette } from "@/features/studio/CommandPalette";
import { WorkspaceThemeToggle } from "@/components/molecules/WorkspaceThemeToggle";
import type { WorkspaceTheme } from "@/features/dashboard/workspaceTheme";
import {
  HELP_NAVIGATION,
  navigationForRole,
  PAGE_LABELS,
} from "@/features/studio/navigation";
import type { useStudioController } from "@/features/studio/useStudioController";

type Controller = ReturnType<typeof useStudioController>;

export function WorkspaceTopbar({
  controller,
  sidebarExpanded,
  onToggleSidebar,
  theme,
  onToggleTheme,
  onSwitchWorkspace,
}: {
  controller: Controller;
  sidebarExpanded: boolean;
  onToggleSidebar: () => void;
  theme: WorkspaceTheme;
  onToggleTheme: () => void;
  onSwitchWorkspace?: () => void;
}) {
  const { t: ui } = useInterfaceLanguage();
  const {
    mode,
    storageProvider,
    mobileOpen,
    setMobileOpen,
    page,
    navigate,
    activeTrack,
    accountRole,
    accountName,
    data,
    saving,
    cloudSaveError,
    cloudConflict,
  } = controller;
  const role =
    accountRole === "admin"
      ? "Administrator"
      : accountRole === "instructor"
        ? "Instructor"
        : accountRole === "parent"
          ? "Parent"
          : accountRole === "center"
            ? "Learning center"
            : "Student";
  const displayName = accountName || data?.name || role;
  const initials = displayName.slice(0, 2).toUpperCase();
  const {language,t}=useLanguage();
  const title =
    navigationForRole(accountRole, activeTrack)
      .flatMap((group) => group.items)
      .find((item) => item.id === page)?.label ?? PAGE_LABELS[page];
  const saveStatus = cloudConflict
    ? "Sync paused"
    : saving
      ? "Saving…"
      : cloudSaveError
        ? "Save failed"
        : mode === "cloud"
          ? storageProvider === "local-file-dev"
            ? "Saved locally"
            : "Cloud synced"
          : "Saved in this browser";
  const HelpIcon = HELP_NAVIGATION.icon;

  return (
    <header className="topbar">
      <div className="hybrid-topbar-title">
        <button
          type="button"
          className="mobile-menu"
          id="workspace-mobile-toggle"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label={t(mobileOpen ? "Close navigation" : "Open navigation")}
          aria-expanded={mobileOpen}
          aria-controls="workspace-navigation"
        >
          <Menu size={20} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="desktop-navigation-toggle"
          id="workspace-desktop-toggle"
          onClick={onToggleSidebar}
          aria-controls="workspace-navigation"
          aria-label={
            sidebarExpanded ? ui("Collapse navigation") : ui("Open navigation")
          }
          aria-expanded={sidebarExpanded}
        >
          {accountRole === "student" ? (
            sidebarExpanded ? <ChevronsLeft size={21} aria-hidden="true" /> : <Menu size={21} aria-hidden="true" />
          ) : sidebarExpanded ? (
            <PanelLeftClose size={18} />
          ) : (
            <PanelLeftOpen size={18} />
          )}
        </button>
        <div className={accountRole === "student" ? "student-topbar-page" : undefined}>
          <h1 {...language}>{t(accountRole === "student" && page === "dashboard" ? "Dashboard" : title)}</h1>
          {accountRole !== "student" && <p>{role} {ui("workspace")}</p>}
        </div>
      </div>
      <div className="top-right">
        <CommandPalette
          onNavigate={navigate}
          role={accountRole}
          workspace={activeTrack}
        />
        {onSwitchWorkspace && accountRole === "student" && mode === "cloud" && (
          <button
            id="workspace-experience-switch"
            className="hybrid-topbar-help workspace-experience-switch"
            type="button"
            aria-label={t("Switch workspace")}
            aria-haspopup="dialog"
            title={ui("Switch workspace")}
            onClick={onSwitchWorkspace}
          >
            <PanelsTopLeft size={18} aria-hidden="true" />
            <span className="workspace-experience-switch__label">{t("Workspace")}</span>
          </button>
        )}
        <WorkspaceThemeToggle theme={theme} onToggle={onToggleTheme} />
        <span className="hybrid-topbar-sync" role="status" data-attention={Boolean(cloudConflict || cloudSaveError)}>
          {saveStatus}
        </span>
        <button
          className="hybrid-topbar-help"
          type="button"
          onClick={() => navigate("help")}
          aria-label={t(HELP_NAVIGATION.label)}
        >
          <HelpIcon size={18} aria-hidden="true" />
        </button>
        <button
          className="hybrid-topbar-avatar"
          type="button"
          onClick={() => navigate("settings")}
          aria-label={`Open settings for ${displayName}${data?.studentProfile?.photo ? "" : ", " + initials}`}
        >
          {data?.studentProfile?.photo ? (
            <img className="student-avatar-photo" src={data.studentProfile.photo} alt="" />
          ) : <span aria-hidden="true">{initials}</span>}
        </button>
      </div>
    </header>
  );
}
