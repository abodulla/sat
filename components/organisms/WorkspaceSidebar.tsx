"use client";
import {
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  FileCheck2,
  LogOut,
  PanelLeftClose,
} from "lucide-react";
import { useEffect, useState } from "react";
import { HybridBrand } from "@/components/atoms/HybridBrand";
import { fmt } from "@/lib/client/format";
import { navigationForRole } from "@/features/studio/navigation";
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
    mobileOpen,
    setMobileOpen,
    page,
    navigate,
    activeTrack,
    total,
    gap,
    accountRole,
    accountName,
    logout,
  } = controller;
  const name = accountName || data.name;
  const navigationGroups = navigationForRole(accountRole, activeTrack);
  const [closedGroups, setClosedGroups] = useState<string[]>([]);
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
      {accountRole === "instructor" && (
        <div className="hybrid-sidebar-primary-action">
          <button
            type="button"
            className="instructor-sidebar-shortcut"
            onClick={() => navigate("instructor-assignments")}
          >
            <ClipboardCheck size={17} aria-hidden="true" />
            <span>Open assignment studio</span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      )}
      {accountRole === "student" && (
        <div className="hybrid-sidebar-primary-action">
          <button
            type="button"
            className="student-sidebar-exam-shortcut"
            onClick={() => navigate("exams")}
          >
            <FileCheck2 size={17} aria-hidden="true" />
            <span>
              {data.activeExam
                ? "Resume your SAT exam"
                : "Open SAT Exam Simulator"}
            </span>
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
        <div className="hybrid-sidebar-support">
          <small>SAT STUDIO</small>
          <strong>
            {accountRole === "student"
              ? "Your next step, made clear."
              : accountRole === "instructor"
                ? "Your teaching space."
                : accountRole === "parent"
                  ? "Support with permission."
                  : accountRole === "center"
                    ? "Your center at a glance."
                    : "Platform oversight."}
          </strong>
          <p>
            {accountRole === "student"
              ? "Keep practice, learning and your study plan connected."
              : accountRole === "instructor"
                ? "Classes, assignments and feedback together."
                : accountRole === "parent"
                  ? "See progress only when your student agrees."
                  : accountRole === "center"
                    ? "Invitations, instructors and class summaries."
                    : "Privacy and permission controls."}
          </p>
        </div>
        {accountRole === "student" && (
          <div className="hybrid-sidebar-goal">
            <div>
              Target score <strong>{fmt(data.target)}</strong>
            </div>
            <small>
              {total === null
                ? "Log a test to track progress"
                : `${fmt(total)} latest · ${gap} to go`}
            </small>
          </div>
        )}
        <div className="hybrid-sidebar-account">
          <span>
            {mode === "cloud"
              ? "Private cloud workspace"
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
