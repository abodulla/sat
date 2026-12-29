"use client";
import { OverviewSwitch, OverviewNotifications } from "@/features/dashboard/components/OverviewTools";
import { RoleLayoutPicker } from "@/features/studio/RoleLayoutPicker";
import { BrandMark, HybridBrand } from "@/components/atoms/HybridBrand";

import {
  ArrowRight,
  ArrowRightLeft,
  BookOpen,
  CalendarDays,
  ChevronRight,
  FileCheck2,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  School,
  UserRound,
  X,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { WorkspaceThemeToggle } from "@/components/molecules/WorkspaceThemeToggle";
import type { WorkspaceTheme } from "@/features/dashboard/workspaceTheme";
import { CommandPalette } from "@/features/studio/CommandPalette";
import type { Page } from "@/features/studio/model";
import {
  HELP_NAVIGATION,
  navigationForRole,
  workspaceTitle,
} from "@/features/studio/navigation";
import type { useStudioController } from "@/features/studio/useStudioController";
import "./dynamic-shell.css";

type Controller = ReturnType<typeof useStudioController>;

type Destination = "study" | "plan" | "classroom" | "account";

const studentAreas: Record<
  Destination,
  { label: string; icon: typeof BookOpen; pages: Page[] }
> = {
  study: {
    label: "Study",
    icon: BookOpen,
    pages: [
      "dashboard",
      "exams",
      "practice",
      "question-bank",
      "concepts",
      "vocabulary",
      "methodology",
      "tutor",
      "agent",
    ],
  },
  plan: {
    label: "Plan",
    icon: CalendarDays,
    pages: ["plan", "calendar", "insights", "history", "mistakes", "bookmarks"],
  },
  classroom: {
    label: "Classroom",
    icon: School,
    pages: [
      "classrooms",
      "student-assignments",
      "student-teachers",
      "student-messages",
      "student-notifications",
    ],
  },
  account: {
    label: "Account",
    icon: UserRound,
    pages: ["settings", "student-parent-access", "billing"],
  },
};
const destinationIds = Object.keys(studentAreas) as Destination[];
function areas(role: Controller["accountRole"]): typeof studentAreas {
  if (!role || role === "student") return studentAreas;
  const groups: Record<
    Exclude<NonNullable<typeof role>, "student">,
    [string, Page[]][]
  > = {
    instructor: [
      [
        "Teaching",
        [
          "dashboard",
          "classrooms",
          "instructor-students",
          "instructor-assignments",
          "instructor-question-bank",
          "instructor-lessons",
        ],
      ],
      [
        "Grading",
        ["instructor-gradebook", "instructor-feedback", "instructor-analytics"],
      ],
      [
        "Connect",
        ["instructor-calendar", "instructor-messages", "instructor-centers"],
      ],
    ],
    admin: [
      [
        "Overview",
        [
          "dashboard",
          "admin-classrooms",
          "admin-centers",
          "admin-content",
          "admin-analytics",
        ],
      ],
      [
        "Access",
        [
          "admin-users",
          "admin-approvals",
          "admin-roles",
          "admin-activity",
          "admin-security",
        ],
      ],
      [
        "System",
        [
          "admin-database",
          "admin-backups",
          "admin-integrations",
          "admin-billing",
        ],
      ],
    ],
    center: [
      ["People", ["dashboard", "center-instructors", "center-students"]],
      [
        "Planning",
        ["center-classrooms", "center-calendar", "center-notifications"],
      ],
      ["Reports", ["center-performance", "center-reports"]],
    ],
    parent: [
      ["Family", ["dashboard", "parent-children"]],
      ["Learning", ["parent-progress", "parent-assignments"]],
      ["Updates", ["parent-calendar", "parent-notifications"]],
    ],
  };
  const [first, second, third] = groups[role];
  return {
    study: { label: first[0], pages: first[1], icon: BookOpen },
    plan: { label: second[0], pages: second[1], icon: CalendarDays },
    classroom: { label: third[0], pages: third[1], icon: School },
    account: {
      label: "Account",
      pages: ["settings", "billing"],
      icon: UserRound,
    },
  };
}

function destinationFor(
  page: Page,
  destinations: typeof studentAreas,
): Destination {
  const match = destinationIds.find((id) =>
    destinations[id].pages.includes(page),
  );
  if (match) return match;
  if (page === "add-test" || page === "daily") return "plan";
  return "account";
}

export function DynamicWorkspaceSidebar({
  controller,
  data,
}: {
  controller: Controller;
  data: NonNullable<Controller["data"]>;
}) {
  const {
    accountRole,
    activeTrack,
    mobileOpen,
    dismissMobileMenu,
    openDestination,
    page,
    logout,
  } = controller;
  const [exploring, setExploring] = useState<{
    page: Page;
    area: Destination;
  } | null>(null);
  const destinations = areas(accountRole);
  const area =
    exploring?.page === page
      ? exploring.area
      : destinationFor(page, destinations);
  const allowed = navigationForRole(accountRole, activeTrack).flatMap(
    (group) => group.items,
  );
  const links = allowed
    .filter((item) => destinationFor(item.id,destinations) === area)
    .sort(
      (a, b) =>
        destinations[area].pages.indexOf(a.id) -
        destinations[area].pages.indexOf(b.id),
    );
  // Surface the most useful cross-section destinations on the overview
  // while keeping section navigation and role-specific labels intact.
  if (page === "dashboard" && area === "study" && accountRole) {
    const shortcuts: Record<typeof accountRole, Page[]> = {
      student: ["insights", "plan", "calendar", "classrooms", "student-messages"],
      parent: ["parent-progress", "parent-assignments", "parent-calendar", "parent-notifications"],
      instructor: ["instructor-gradebook", "instructor-calendar", "instructor-analytics"],
      admin: ["admin-users", "admin-approvals", "admin-security", "admin-activity"],
      center: ["center-classrooms", "center-calendar", "center-reports", "center-performance"],
    };
    for (const id of shortcuts[accountRole]) {
      const item = allowed.find(link => link.id === id);
      if (item && !links.includes(item)) links.push(item);
    }
  }
  if (page === "dashboard" && accountRole === "student" && area === "study") {
    // Keep the study area intact, with frequent cross-area links above the fold.
    const order: Page[] = ["dashboard", "exams", "practice", "question-bank", "concepts", "insights", "plan", "calendar", "classrooms", "student-messages"];
    const rank = (id: Page) => order.includes(id) ? order.indexOf(id) : order.length;
    links.sort((a, b) => rank(a.id) - rank(b.id));
  }
  const drawer = useRef<HTMLElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const tabRefs = useRef<
    Partial<Record<Destination, HTMLButtonElement | null>>
  >({});
  const HelpIcon = HELP_NAVIGATION.icon;

  useEffect(() => {
    setExploring(null);
  }, [page]);

  useLayoutEffect(() => {
    if (!mobileOpen) return;
    drawer.current?.scrollTo({ top: 0, behavior: "instant" });
    close.current?.focus({ preventScroll: true });
  }, [mobileOpen]);

  function open(destination: Page) {
    setExploring(null);
    openDestination(destination);
  }

  function onDrawerKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (!mobileOpen) return;
    if (event.key === "Escape") {
      event.preventDefault();
      dismissMobileMenu();
    }
    if (event.key === "Tab") {
      const controls = Array.from(
        drawer.current?.querySelectorAll<HTMLElement>(
          "button, a[href], [tabindex]",
        ) ?? [],
      ).filter(
        (control) =>
          control.tabIndex >= 0 &&
          !control.matches(":disabled") &&
          control.getClientRects().length > 0,
      );
      const first = controls.at(0);
      const last = controls.at(-1);
      if (document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    }
  }

  function onTabKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    current: Destination,
  ) {
    const index = destinationIds.indexOf(current);
    let next: Destination;
    switch (event.key) {
      case "ArrowLeft":
        next =
          destinationIds[
            (index + destinationIds.length - 1) % destinationIds.length
          ];
        break;
      case "ArrowRight":
        next = destinationIds[(index + 1) % destinationIds.length];
        break;
      case "Home":
        next = destinationIds[0];
        break;
      case "End":
        next = destinationIds[destinationIds.length - 1];
        break;
      default:
        return;
    }
    event.preventDefault();
    setExploring({ page, area: next });
    tabRefs.current[next]?.focus();
  }

  return (
    <aside
      className="dynamic-sidebar"
      data-open={mobileOpen || undefined}
      id="workspace-navigation"
      ref={drawer}
      role={mobileOpen ? "dialog" : undefined}
      aria-modal={mobileOpen || undefined}
      aria-label={mobileOpen ? "Workspace navigation" : "Workspace sidebar"}
      onKeyDown={onDrawerKeyDown}
    >
      <div className="dynamic-sidebar__masthead">
        <div className="dynamic-wordmark">
          <button
            type="button"
            onClick={() => open("dashboard")}
            aria-label="SAT Studio overview"
            aria-describedby="dynamic-workspace-label"
          >
            {page === "dashboard" ? <><BrandMark size={44} /> SAT Studio</> : <HybridBrand />}
          </button>
          <small id="dynamic-workspace-label">Dynamic Workspace</small>
        </div>
        <button
          className="dynamic-icon-button dynamic-sidebar__close"
          ref={close}
          type="button"
          onClick={dismissMobileMenu}
          aria-label="Close menu"
        >
          <X size={19} aria-hidden="true" />
        </button>
      </div>
      {page !== "dashboard" && <RoleLayoutPicker controller={controller} />}
      <nav className="dynamic-sidebar__navigation" aria-label="Main navigation">
        <div
          className="dynamic-sidebar__tabs"
          role="tablist"
          aria-label={
            accountRole === "student" ? "Student areas" : "Workspace areas"
          }
        >
          {destinationIds.map((id) => {
            const { label, icon: Icon } = destinations[id];
            return (
              <button
                key={id}
                type="button"
                ref={(element) => {
                  tabRefs.current[id] = element;
                }}
                id={"dynamic-area-" + id}
                className="dynamic-sidebar__tab"
                role="tab"
                aria-selected={area === id}
                aria-controls={"dynamic-links-" + id}
                tabIndex={area === id ? 0 : -1}
                onKeyDown={(event) => onTabKeyDown(event, id)}
                onClick={() => setExploring({ page, area: id })}
              >
                <Icon size={17} aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
        <div className="dynamic-sidebar__panels">
          {destinationIds.map((id) => (
            <div
              key={id}
              id={"dynamic-links-" + id}
              className="dynamic-sidebar__panel"
              role="tabpanel"
              aria-labelledby={"dynamic-area-" + id}
              hidden={area !== id}
            >
              {area === id &&
                links.map(({ id: destination, label, icon: Icon }) => (
                  <button
                    type="button"
                    className="dynamic-nav-link"
                    key={destination}
                    aria-current={page === destination ? "page" : undefined}
                    onClick={() => open(destination)}
                  >
                    <Icon size={16} aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                ))}
            </div>
          ))}
        </div>
      </nav>
      {accountRole === "student" && data.activeExam && (
        <div className="dynamic-sidebar__resume">
          <button
            className="dynamic-nav-link"
            type="button"
            onClick={() => open("exams")}
          >
            <FileCheck2 size={16} aria-hidden="true" />
            <span>Resume SAT exam</span>
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>
      )}
      <div className="dynamic-sidebar__footer">
        <button
          type="button"
          className="dynamic-nav-link"
          aria-current={page === HELP_NAVIGATION.id ? "page" : undefined}
          onClick={() => open(HELP_NAVIGATION.id)}
        >
          <HelpIcon size={16} aria-hidden="true" />
          <span>{HELP_NAVIGATION.label}</span>
        </button>
        {page === "dashboard" && area !== "account" && allowed.filter(item => item.id === "settings").map(({ icon: Icon, label }) => (
          <button key="settings" type="button" className="dynamic-nav-link" onClick={() => open("settings")}>
            <Icon size={18} aria-hidden />
            <span>{label}</span>
          </button>
        ))}
        <button type="button" className="dynamic-nav-link" onClick={logout}>
          <LogOut size={16} aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </aside>
  );
}

export function DynamicWorkspaceTopbar({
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
    accountName,
    activeTrack,
    data,
    page,
    accountRole,
    mobileOpen,
    setMobileOpen,
    openDestination,
    saving,
    cloudConflict,
    cloudSaveError,
    storageProvider,
  } = controller;
  if (page === "exams" && data?.activeExam) return null;
  const destinations = areas(accountRole);
  const title = workspaceTitle(accountRole, activeTrack, page);
  const HelpIcon = HELP_NAVIGATION.icon;
  const name = accountName || data?.name || "Student";
  const initials = name.slice(0, 2).toUpperCase();
  const saveStatus = cloudConflict
    ? "Sync paused"
    : cloudSaveError
      ? "Save failed"
      : saving
        ? "Saving…"
        : controller.mode !== "cloud"
          ? "Saved in this browser"
          : storageProvider === "local-file-dev"
            ? "Saved locally"
            : "Cloud synced";
  const SidebarIcon = sidebarExpanded ? PanelLeftClose : PanelLeftOpen;

  return (
    <header className="dynamic-topbar">
      <div className="dynamic-topbar__identity">
        <button
          type="button"
          className="dynamic-icon-button dynamic-topbar__desktop-menu"
          id="workspace-desktop-toggle"
          aria-controls="workspace-navigation"
          aria-expanded={sidebarExpanded}
          aria-label={
            sidebarExpanded ? "Collapse navigation" : "Open navigation"
          }
          onClick={onToggleSidebar}
        >
          <SidebarIcon size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="dynamic-icon-button dynamic-topbar__mobile-menu"
          id="workspace-mobile-toggle"
          aria-controls="workspace-navigation"
          aria-expanded={mobileOpen}
          aria-label="Open navigation"
          onClick={() => setMobileOpen(true)}
        >
          <Menu size={19} aria-hidden="true" />
        </button>
        {page === "dashboard" && (onSwitchWorkspace ?
          <OverviewSwitch dynamic onOpen={onSwitchWorkspace} /> :
          <RoleLayoutPicker controller={controller} />)}
        <div className="dynamic-topbar__title">
          {page !== HELP_NAVIGATION.id && destinations[destinationFor(page, destinations)].label !== title && (
            <span aria-hidden="true">
              {destinations[destinationFor(page, destinations)].label}
              <ChevronRight size={12} />
            </span>
          )}
          <h1 id="workspace-page-title">{title}</h1>
        </div>
      </div>
      <div className="dynamic-topbar__tools">
        {!mobileOpen && (
          <CommandPalette
            onNavigate={openDestination}
            role={accountRole}
            workspace={activeTrack}
          />
        )}
        <span
          className="dynamic-topbar__sync"
          role="status"
          data-warning={Boolean(cloudConflict || cloudSaveError) || undefined}
          data-saving={saving || undefined}
          title={saveStatus}
        >
          <span>{saveStatus}</span>
        </span>
        {page !== "dashboard" && onSwitchWorkspace && (
          <button
            className="dynamic-icon-button dynamic-topbar__switch"
            id="workspace-experience-switch"
            type="button"
            aria-label="Switch workspace"
            aria-haspopup="dialog"
            title="Switch workspace"
            onClick={onSwitchWorkspace}
          >
            <ArrowRightLeft size={16} aria-hidden="true" />
            <span>Workspace</span>
          </button>
        )}
        <WorkspaceThemeToggle theme={theme} onToggle={onToggleTheme} />
        {page === "dashboard" && <OverviewNotifications controller={controller} />}
        <button
          className="dynamic-icon-button"
          type="button"
          aria-label={HELP_NAVIGATION.label}
          title={HELP_NAVIGATION.label}
          onClick={() => openDestination(HELP_NAVIGATION.id)}
        >
          <HelpIcon size={18} aria-hidden="true" />
        </button>
        <button
          className="dynamic-icon-button dynamic-topbar__avatar"
          type="button"
          onClick={() => openDestination("settings")}
          aria-label={`Open settings for ${name}${data?.studentProfile?.photo ? "" : ", " + initials}`}
        >
          {data?.studentProfile?.photo ? (
            <img src={data.studentProfile.photo} alt="" />
          ) : (
            <span aria-hidden="true">{initials}</span>
          )}
        </button>
      </div>
    </header>
  );
}
