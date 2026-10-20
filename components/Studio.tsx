"use client";
import { Brand, Toast } from "@/components/ui/StudioUI";
import { type Page } from "@/features/studio/model";
import { dateToday, displayDate, fmt } from "@/lib/client/format";
import {
  BookMarked,
  BookOpen,
  Calculator,
  ChartColumn,
  ClipboardList,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Plus,
  School,
  Settings,
} from "lucide-react";

import { useStudioController } from "@/features/studio/useStudioController";
import { AddTestView } from "@/features/studio/views/AddTestView";
import { AuthView } from "@/features/studio/views/AuthView";
import { CalculatorView } from "@/features/studio/views/CalculatorView";
import { ClassroomsView } from "@/features/studio/views/ClassroomsView";
import { DailyView } from "@/features/studio/views/DailyView";
import { DashboardView } from "@/features/studio/views/DashboardView";
import { HistoryView } from "@/features/studio/views/HistoryView";
import { InsightsView } from "@/features/studio/views/InsightsView";
import { MistakesView } from "@/features/studio/views/MistakesView";
import { PlanView } from "@/features/studio/views/PlanView";
import { PracticeView } from "@/features/studio/views/PracticeView";
import { SettingsView } from "@/features/studio/views/SettingsView";
import { TutorView } from "@/features/studio/views/TutorView";
export default function Studio() {
  const controller = useStudioController();
  const {
    mode,
    data,
    mobileOpen,
    setMobileOpen,
    page,
    navigate,
    total,
    gap,
    accountRole,
    logout,
    saving,
    toastMessage,
  } = controller;
  if (mode === "loading")
    return (
      <div className="boot">
        <div className="boot-logo">
          SAT<span>✦</span> STUDIO
        </div>
        <p>Preparing your workspace…</p>
      </div>
    );
  if (mode === "auth" || !data) return <AuthView {...controller} />;

  const viewProps = { ...controller, data };
  const menuItems: { id: Page; label: string; icon: typeof LayoutDashboard }[] =
    [
      { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
      { id: "classrooms", label: "Classrooms", icon: School },
      { id: "practice", label: "Practice Lab", icon: BookOpen },
      { id: "mistakes", label: "Mistake Notebook", icon: BookMarked },
      { id: "insights", label: "Analytics", icon: ChartColumn },
      { id: "daily", label: "Smart Daily Plan", icon: ClipboardList },
      { id: "tutor", label: "SAT Tutor", icon: MessageCircle },
      { id: "calculator", label: "Math Graphing Lab", icon: Calculator },
      { id: "history", label: "Test History", icon: History },
      { id: "plan", label: "Study Planner", icon: ClipboardList },
      { id: "settings", label: "Settings", icon: Settings },
    ];
  const pageTitles: Record<Page, string> = {
    dashboard: "Overview",
    practice: "Practice Lab",
    history: "Test History",
    plan: "Study Plan",
    settings: "Settings",
    "add-test": "Log a test",
    classrooms: "Classrooms",
    mistakes: "Mistake Notebook",
    insights: "Analytics",
    daily: "Smart Daily Plan",
    tutor: "SAT Tutor",
    calculator: "Math Graphing Lab",
  };
  return (
    <>
      <div className="layout">
        <aside className={`sidebar ${mobileOpen ? "open" : ""}`}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <Brand />
            <button
              className="sidebar-close"
              onClick={() => setMobileOpen(false)}
              aria-label="Close menu"
            >
              ×
            </button>
          </div>
          <div className="caption-label">WORKSPACE</div>
          <nav className="nav" aria-label="Main navigation">
            {menuItems.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                className={`nav-btn ${page === id ? "active" : ""}`}
                onClick={() => navigate(id)}
              >
                <span className="icon">
                  <Icon size={19} />
                </span>
                {label}
              </button>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <div className="mini-goal">
              <div className="small">YOUR TARGET SCORE</div>
              <strong>
                {fmt(data.target)}{" "}
                <span style={{ color: "var(--lime)", fontSize: 17 }}>◎</span>
              </strong>
              <div className="goalbar">
                <span
                  style={{
                    width:
                      total === null
                        ? "0%"
                        : `${Math.min(100, (100 * total) / data.target)}%`,
                  }}
                />
              </div>
              <div className="small">
                {total !== null
                  ? `${fmt(total)} latest score · ${gap} to go`
                  : "Log a test to begin"}
              </div>
            </div>
            <div className="user-mini">
              <div className="avatar">
                {data.name.slice(0, 1).toUpperCase()}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong>{data.name}</strong>
                <small>
                  {mode === "demo"
                    ? "Demo workspace"
                    : mode === "cloud"
                      ? accountRole === "instructor"
                        ? "Instructor account"
                        : "Student account"
                      : "Local workspace"}
                </small>
              </div>
              <button
                className="text-btn"
                onClick={logout}
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut size={18} />
              </button>
            </div>
          </div>
        </aside>
        <div className="main">
          <header className="topbar">
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <button
                className="mobile-menu"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation"
              >
                <Menu size={20} />
              </button>
              <div>
                <div className="eyebrow">
                  SAT STUDIO / {page.replace("-", " ")}
                </div>
                <h1>{pageTitles[page]}</h1>
              </div>
            </div>
            <div className="top-right">
              {mode === "demo" && <span className="demo-badge">DEMO</span>}
              <span className="saved-indicator">
                {saving
                  ? "Saving…"
                  : mode === "cloud"
                    ? "Cloud workspace"
                    : "Saved in browser"}
              </span>
              <span className="date-chip">{displayDate(dateToday())}</span>
              <button
                className="btn small primary"
                onClick={() => navigate("add-test")}
              >
                <Plus size={16} /> Log a test
              </button>
            </div>
          </header>
          <main className="content">
            {page === "dashboard" && <DashboardView {...viewProps} />}
            {page === "add-test" && <AddTestView {...viewProps} />}
            {page === "history" && <HistoryView {...viewProps} />}
            {page === "plan" && <PlanView {...viewProps} />}
            {page === "practice" && <PracticeView {...viewProps} />}
            {page === "classrooms" && <ClassroomsView {...viewProps} />}
            {page === "mistakes" && <MistakesView {...viewProps} />}
            {page === "insights" && <InsightsView {...viewProps} />}
            {page === "daily" && <DailyView {...viewProps} />}
            {page === "tutor" && <TutorView {...viewProps} />}
            {page === "calculator" && <CalculatorView />}
            {page === "settings" && <SettingsView {...viewProps} />}
          </main>
          <footer className="footer-small" style={{ padding: "0 30px 24px" }}>
            SAT Studio is an independent educational portfolio project, not
            affiliated with or endorsed by College Board.
          </footer>
        </div>
      </div>
      {toastMessage && <Toast {...toastMessage} />}
    </>
  );
}
