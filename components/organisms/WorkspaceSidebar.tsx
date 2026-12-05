"use client";
import {
  ChevronDown,
  ChevronRight,
  FileCheck2,
  LogOut,
  PanelLeftClose,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { HybridBrand } from "@/components/atoms/HybridBrand";
import { HELP_NAVIGATION, navigationForRole } from "@/features/studio/navigation";
import type { useStudioController } from "@/features/studio/useStudioController";

type Controller = ReturnType<typeof useStudioController>;

/** Real account shell styled to match the approved Hybrid prototype. */
export function WorkspaceSidebar({
  controller,
  data,
  onCollapse,
}: {
  controller: Controller;
  data: NonNullable<Controller["data"]>;
  onCollapse: () => void;
}) {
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
    logout,
  } = controller;
  const name = accountName || data.name;
  const HelpIcon = HELP_NAVIGATION.icon;
  const navigationGroups = navigationForRole(accountRole, activeTrack);
  const [closedGroups, setClosedGroups] = useState<string[]>([]);
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!mobileOpen) return;
    const opener = document.activeElement;
    closeButton.current?.focus();
    return () => {
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, [mobileOpen]);
  // A deep link never strands its active destination in a collapsed group.
  useEffect(() => {
    setClosedGroups((previous) =>
      previous.filter(
        (label) =>
          !navigationGroups.some(
            (group) =>
              group.label === label &&
              group.items.some((item) => item.id === page),
          ),
      ),
    );
  }, [page, accountRole]);
  function toggleGroup(label: string) {
    setClosedGroups((previous) =>
      previous.includes(label)
        ? previous.filter((value) => value !== label)
        : [...previous, label],
    );
  }
  const roleName =
    accountRole === "admin"
      ? "Administrator workspace"
      : accountRole === "instructor"
        ? "Instructor workspace"
        : accountRole === "parent"
          ? "Parent workspace"
          : accountRole === "center"
            ? "Learning center workspace"
            : "Student workspace";
  return (
    <aside
      id="workspace-navigation"
      className={`sidebar ${mobileOpen ? "open" : ""}`}
      aria-label="Workspace sidebar"
      onKeyDown={(event) => {
        if (event.key === "Escape" && mobileOpen) setMobileOpen(false);
      }}
    >
      <div className="hybrid-sidebar-brand">
        <HybridBrand />
        <button
          className="sidebar-desktop-close"
          type="button"
          onClick={onCollapse}
          title="Hide sidebar"
          aria-label="Hide sidebar"
        >
          <PanelLeftClose size={18} />
        </button>
        <button
          className="sidebar-close"
          ref={closeButton}
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close menu"
        >
          ×
        </button>
      </div>
      <button
        type="button"
        className="hybrid-workspace-card"
        onClick={() => navigate("settings")}
        aria-label={`Open settings for ${name}`}
      >
        <span className="hybrid-workspace-card__avatar" aria-hidden="true">
          {name.slice(0, 2).toUpperCase()}
        </span>
        <span className="hybrid-workspace-card__details">
          <strong>{name}</strong>
          <small>{roleName}</small>
        </span>
        <ChevronRight size={16} aria-hidden="true" />
      </button>
      {accountRole === "student" && data.activeExam && (
        <div className="hybrid-sidebar-primary-action">
          <button type="button" className="student-sidebar-exam-shortcut"
            onClick={() => navigate("exams")}>
            <FileCheck2 size={17} aria-hidden="true" />
            <span>Resume your SAT exam</span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      )}
      <nav className="nav" aria-label="Main navigation">
        {navigationGroups.map((group) => {
          const closed = closedGroups.includes(group.label);
          const regionId =
            "workspace-nav-" +
            group.label.toLowerCase().replace(/[^a-z0-9]+/g, "-");
          return (
            <div className="nav-group" key={group.label}>
              <button
                type="button"
                className="nav-group-label nav-group-toggle"
                aria-expanded={!closed}
                aria-controls={regionId}
                onClick={() => toggleGroup(group.label)}
              >
                <span>{group.label}</span>
                <ChevronDown
                  size={14}
                  aria-hidden="true"
                  className={closed ? "is-closed" : ""}
                />
              </button>
              <div className="nav-group-items" id={regionId} hidden={closed}>
                {group.items.map(({ id, label, icon: Icon }) => (
                  <button
                    type="button"
                    key={id}
                    className={`nav-btn ${page === id ? "active" : ""}`}
                    aria-current={page === id ? "page" : undefined}
                    onClick={() => navigate(id)}
                  >
                    <span className="icon">
                      <Icon size={17} aria-hidden="true" />
                    </span>
                    <span>{label}</span>
                    {accountRole === "student" &&
                    id === "exams" &&
                    data.activeExam ? (
                      <span
                        className="sidebar-resume-dot"
                        title="Exam in progress"
                        aria-hidden="true"
                      />
                    ) : null}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </nav>
      <div className="sidebar-bottom">
        <button
          type="button"
          className={`nav-btn workspace-help-link ${page === "help" ? "active" : ""}`}
          aria-current={page === "help" ? "page" : undefined}
          onClick={() => navigate("help")}
        >
          <span className="icon"><HelpIcon size={17} aria-hidden="true" /></span>
          <span>{HELP_NAVIGATION.label}</span>
        </button>
        <div className="hybrid-sidebar-account">
          <span>
            {mode === "cloud"
              ? storageProvider === "local-file-dev" ? "Local account" : "Cloud account"
              : mode === "demo"
                ? "Local demo workspace"
                : "Local workspace"}
          </span>
          <button type="button" onClick={logout} aria-label="Sign out">
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </div>
    </aside>
  );
}
