"use client";
import {
  ChevronDown,
  ChevronRight,
  FileCheck2,
  GraduationCap,
  BookOpen,
  Target,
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
  const sidebar = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (mobileOpen) closeButton.current?.focus();
  }, [mobileOpen]);

  function closeDrawer() {
    setMobileOpen(false);
    requestAnimationFrame(() => document.getElementById("workspace-mobile-toggle")?.focus());
  }

  function openDestination(destination: Parameters<typeof navigate>[0]) {
    navigate(destination);
    requestAnimationFrame(() => document.getElementById("workspace-main-content")?.focus({ preventScroll: true }));
  }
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
      ref={sidebar}
      id="workspace-navigation"
      className={`sidebar ${mobileOpen ? "open" : ""}`}
      role={mobileOpen ? "dialog" : undefined}
      aria-modal={mobileOpen || undefined}
      aria-label={mobileOpen ? "Workspace navigation" : "Workspace sidebar"}
      onKeyDown={(event) => {
        if (!mobileOpen) return;
        if (event.key === "Escape") {
          event.preventDefault();
          closeDrawer();
        }
        if (event.key === "Tab") {
          const buttons = Array.from(sidebar.current?.querySelectorAll<HTMLButtonElement>("button:not([disabled])") ?? [])
            .filter((button) => button.getClientRects().length > 0);
          const first = buttons.at(0);
          const last = buttons.at(-1);
          const atEdge = document.activeElement === (event.shiftKey ? first : last);
          if (atEdge) {
            event.preventDefault();
            (event.shiftKey ? last : first)?.focus();
          }
        }
      }}
    >
      <div className="hybrid-sidebar-brand">
        {accountRole === "student" ? (
          <div className="student-workspace-brand">
            <span className="student-workspace-brand__mark" aria-hidden="true">
              <GraduationCap className="student-brand-light" size={34} strokeWidth={2.1} />
              <BookOpen className="student-brand-dark" size={32} strokeWidth={2.1} />
            </span>
            <span><strong>SAT <b>Studio</b></strong><small>YOUR SAT WORKSPACE</small></span>
          </div>
        ) : <HybridBrand />}
        {accountRole !== "student" && (
          <button
            className="sidebar-desktop-close"
            type="button"
            onClick={onCollapse}
            title="Hide sidebar"
            aria-label="Hide sidebar"
          >
            <PanelLeftClose size={18} />
          </button>
        )}
        <button
          className="sidebar-close"
          ref={closeButton}
          type="button"
          onClick={closeDrawer}
          aria-label="Close menu"
        >
          ×
        </button>
      </div>
      <button
        type="button"
        className="hybrid-workspace-card"
        onClick={() => openDestination("settings")}
        aria-label={`Open settings for ${name}`}
      >
        <span className="hybrid-workspace-card__avatar" aria-hidden="true">
          {data.studentProfile?.photo ? (
            <img className="student-avatar-photo" src={data.studentProfile.photo} alt="" />
          ) : name.slice(0, 2).toUpperCase()}
        </span>
        <span className="hybrid-workspace-card__details">
          <strong>{name}</strong>
          <small>{accountRole === "student" ? "SAT Student" : roleName}</small>
          {accountRole === "student" && (
            <span className="student-sidebar-target"><Target size={13} aria-hidden="true" /> Target: {data.target}</span>
          )}
        </span>
        <ChevronRight size={16} aria-hidden="true" />
      </button>
      {accountRole === "student" && data.activeExam && (
        <div className="hybrid-sidebar-primary-action">
          <button type="button" className="student-sidebar-exam-shortcut"
            onClick={() => openDestination("exams")}>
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
                    onClick={() => openDestination(id)}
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
        {accountRole === "student" && (
          <button type="button" className="student-sidebar-goal-card" onClick={() => openDestination("plan")}>
            <span className="student-sidebar-goal-card__title"><Target size={24} aria-hidden="true" /> <strong>Reach Your<br />Target Score</strong></span>
            <small>Personalized practice, clear progress, real results.</small>
            <span className="student-sidebar-goal-card__link">Open study plan <ChevronRight size={15} aria-hidden="true" /></span>
          </button>
        )}
        <button
          type="button"
          className={`nav-btn workspace-help-link ${page === "help" ? "active" : ""}`}
          aria-current={page === "help" ? "page" : undefined}
          onClick={() => openDestination("help")}
        >
          <span className="icon"><HelpIcon size={17} aria-hidden="true" /></span>
          <span>{HELP_NAVIGATION.label}</span>
        </button>
        <div className="hybrid-sidebar-account">
          <span>
            {mode === "cloud"
              ? storageProvider === "local-file-dev" ? "Local account" : "Cloud account"
              : "Workspace unavailable"}
          </span>
          <button type="button" onClick={logout} aria-label="Sign out">
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </div>
    </aside>
  );
}
