"use client";
import {
  ChevronDown,
  ChevronRight,
  FileCheck2,
  Target,
  LogOut,
  PanelLeftClose,
} from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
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
    dismissMobileMenu,
    page,
    openDestination: navigateTo,
    activeTrack,
    accountRole,
    accountName,
    logout,
  } = controller;

  const name = accountName || data.name;
  const HelpIcon = HELP_NAVIGATION.icon;
  const navigationGroups = useMemo(() => navigationForRole(accountRole, activeTrack), [accountRole, activeTrack]);
  const [closedGroups, setClosedGroups] = useState<string[]>([]);
  // A stationary pointer (including the initial browser position) must
  // not expand navigation over a newly mounted page or keyboard target.
  const [pointerActive, setPointerActive] = useState(false);
  function openDestination(destination: Parameters<typeof navigateTo>[0]) {
    setPointerActive(false);
    navigateTo(destination);
  }
  const sidebar = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (mobileOpen) return;
    function dismiss(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      setPointerActive(false);
      if (sidebar.current?.contains(document.activeElement))
        document.getElementById("workspace-main-content")?.focus({preventScroll: true});
    }
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [mobileOpen]);
  useLayoutEffect(() => {
    if (!mobileOpen) return;
    sidebar.current?.scrollTo({ top: 0, behavior: "instant" });
    closeButton.current?.focus({ preventScroll: true });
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
  }, [page, navigationGroups]);
  function toggleGroup(label: string) {
    setClosedGroups((previous) =>
      previous.includes(label)
        ? previous.filter((value) => value !== label)
        : [...previous, label],
    );
  }
  const roleName =
    accountRole === "admin"
      ? "Admin workspace"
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
      data-hover-dismissed={!pointerActive || undefined}
      onPointerMove={event => {
        if (!mobileOpen && !pointerActive && event.pointerType === "mouse")
          setPointerActive(true);
      }}
      onPointerLeave={() => setPointerActive(false)}
      id="workspace-navigation"
      className={`sidebar ${mobileOpen ? "open" : ""}`}
      role={mobileOpen ? "dialog" : undefined}
      aria-modal={mobileOpen || undefined}
      aria-label={mobileOpen ? "Workspace navigation" : "Workspace sidebar"}
      onKeyDown={(event) => {
        if (!mobileOpen) return;
        if (event.key === "Escape") {
          event.preventDefault();
          dismissMobileMenu();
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
        <HybridBrand />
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
          onClick={dismissMobileMenu}
          aria-label="Close menu"
        >
          ×
        </button>
      </div>
      <button
        type="button"
        className="hybrid-workspace-card"
        onClick={() => openDestination("settings")}
        title="Open profile settings"
      >
        <span className="hybrid-workspace-card__avatar" aria-hidden="true">
          {data.studentProfile?.photo ? (
            <img className="student-avatar-photo" src={data.studentProfile.photo} alt="" />
          ) : name.slice(0, 2).toUpperCase()}
        </span>
        <span className="hybrid-workspace-card__details">
          <span className="studio-sr">Open settings for </span>
          <strong>{name}</strong>{" "}
          <small>{accountRole === "student" ? "SAT Student" : roleName}</small>{" "}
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
                title={group.label}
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
                    title={label}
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
        <button
          type="button"
          className={`nav-btn workspace-help-link ${page === "help" ? "active" : ""}`}
          title={HELP_NAVIGATION.label}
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
