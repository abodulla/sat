"use client";
import { OverviewSwitch, OverviewNotifications } from "@/features/dashboard/components/OverviewTools";

import { ChevronsLeft, Menu, PanelLeftClose, PanelLeftOpen, PanelsTopLeft } from "lucide-react";
import { RoleLayoutPicker } from "@/features/studio/RoleLayoutPicker";
import { CommandPalette } from "@/features/studio/CommandPalette";
import { WorkspaceThemeToggle } from "@/components/molecules/WorkspaceThemeToggle";
import type { WorkspaceTheme } from "@/features/dashboard/workspaceTheme";
import {
  HELP_NAVIGATION,
  workspaceTitle,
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
  const {
    mode,
    storageProvider,
    mobileOpen,
    setMobileOpen,
    page,
    openDestination,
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

  const title = workspaceTitle(accountRole, activeTrack, page);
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
  const focusedExam = page === "exams" && Boolean(data?.activeExam);
  const HelpIcon = HELP_NAVIGATION.icon;

  return (
    <header className="topbar">
      <div className="hybrid-topbar-title">
        <button
          type="button"
          className="mobile-menu"
          id="workspace-mobile-toggle"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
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
            sidebarExpanded ? "Collapse navigation" : "Open navigation"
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
        {!focusedExam && (onSwitchWorkspace ?
          <OverviewSwitch onOpen={onSwitchWorkspace} /> :
          <RoleLayoutPicker controller={controller} />)}
        <div className={accountRole === "student" ? "student-topbar-page" : undefined}>
          <h1 id="workspace-page-title">{title}</h1>
          {accountRole !== "student" && <p>{role} workspace</p>}
        </div>
      </div>
      <div className="top-right">
        {accountRole === "student" && (
          <span className="hybrid-topbar-sync" role="status" data-attention={Boolean(cloudConflict || cloudSaveError)}>
            {saveStatus}
          </span>
        )}
        <CommandPalette
          onNavigate={openDestination}
          role={accountRole}
          workspace={activeTrack}
        />
        {focusedExam && onSwitchWorkspace && accountRole === "student" && mode === "cloud" && (
          <button
            id="workspace-experience-switch"
            className="hybrid-topbar-help workspace-experience-switch"
            type="button"
            aria-label="Switch workspace"
            aria-haspopup="dialog"
            title="Switch workspace"
            onClick={onSwitchWorkspace}
          >
            <PanelsTopLeft size={18} aria-hidden="true" />
            <span className="workspace-experience-switch__label">Workspace</span>
          </button>
        )}
        <WorkspaceThemeToggle theme={theme} onToggle={onToggleTheme} />
        {!focusedExam && <OverviewNotifications controller={controller} />}
        <button
          className="hybrid-topbar-help"
          type="button"
          onClick={() => openDestination("help")}
          aria-label={HELP_NAVIGATION.label}
        >
          <HelpIcon size={18} aria-hidden="true" />
        </button>
        <button
          className="hybrid-topbar-avatar"
          type="button"
          onClick={() => openDestination("settings")}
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
