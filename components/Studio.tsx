"use client";
import { Brand, Toast } from "@/components/ui/StudioUI";
import { CloudRecoveryBanner } from "@/features/studio/CloudRecoveryBanner";
import { dateToday, displayDate, fmt } from "@/lib/client/format";
import { useState } from "react";
import { CalendarPanel } from "@/features/study/CalendarPanel";
import { BookmarksPanel } from "@/features/study/BookmarksPanel";
import { VocabularyPanel } from "@/features/study/VocabularyPanel";
import { ConceptLibraryPanel } from "@/features/study/ConceptLibraryPanel";
import { MockExamsPanel } from "@/features/exams/MockExamsPanel";
import { MethodologyPanel } from "@/features/academy/MethodologyPanel";
import {
  BookMarked,
  BookOpen,
  Calculator,
  CalendarDays,
  Bookmark,
  Languages,
  LibraryBig,
  FileCheck2,
  Lightbulb,
  PanelLeftClose,
  PanelLeftOpen,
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
  const [sidebarExpanded, setSidebarExpanded] = useState(true);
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
    cloudConflict,
    cloudRecoveryBusy,
    recoverLatestCloud,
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
      { id: "exams", label: "Mock Exams", icon: FileCheck2 },
      { id: "bookmarks", label: "Saved Questions", icon: Bookmark },
      { id: "vocabulary", label: "Vocabulary Lab", icon: Languages },
      { id: "concepts", label: "Concept Library", icon: LibraryBig },
      { id: "mistakes", label: "Mistake Notebook", icon: BookMarked },
      { id: "insights", label: "Analytics", icon: ChartColumn },
      { id: "daily", label: "Smart Daily Plan", icon: ClipboardList },
      { id: "calendar", label: "Study Calendar", icon: CalendarDays },
      { id: "methodology", label: "Methodology", icon: Lightbulb },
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
    calendar: "Study Calendar",
    bookmarks: "Saved Questions",
    vocabulary: "Vocabulary Lab",
    concepts: "Concept Library",
    exams: "Mock Exams",
    methodology: "Methodology",
  };
  return (
    <>
      <div
        className={`layout ${sidebarExpanded ? "navigation-expanded" : "navigation-collapsed"}`}
      >
        <aside
          id="workspace-navigation"
          className={`sidebar ${mobileOpen ? "open" : ""}`}
          aria-label="Workspace sidebar"
        >
          <div style={{ display: "flex", alignItems: "center" }}>
            <Brand />
            <button
              className="sidebar-desktop-close"
              onClick={() => setSidebarExpanded(false)}
              aria-label="Hide sidebar"
              title="Hide sidebar"
            >
              <PanelLeftClose size={18} />
            </button>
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
            {NAVIGATION_GROUPS.map((group) => (
              <div className="nav-group" key={group.label}>
                <div className="nav-group-label">{group.label}</div>
                {group.items.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    className={`nav-btn ${page === id ? "active" : ""}`}
                    aria-current={page === id ? "page" : undefined}
                    onClick={() => navigate(id)}
                  >
                    <span className="icon"><Icon size={19} /></span>
                    <span>{label}</span>
                  </button>
                ))}
              </div>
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
                onClick={() => setMobileOpen((open) => !open)}
                aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
                aria-expanded={mobileOpen}
                aria-controls="workspace-navigation"
              >
                <Menu size={20} />
              </button>
              <button
                className="desktop-navigation-toggle"
                onClick={() => setSidebarExpanded((expanded) => !expanded)}
                aria-label={
                  sidebarExpanded ? "Collapse navigation" : "Open navigation"
                }
                aria-expanded={sidebarExpanded}
                aria-controls="workspace-navigation"
                title={
                  sidebarExpanded ? "Collapse navigation" : "Open navigation"
                }
              >
                {sidebarExpanded ? (
                  <PanelLeftClose size={20} />
                ) : (
                  <PanelLeftOpen size={20} />
                )}
              </button>
              <div>
                <div className="eyebrow">
                  SAT STUDIO / {page.replace("-", " ")}
                </div>
                <h1>{PAGE_LABELS[page]}</h1>
              </div>
            </div>
            <div className="top-right">
              <CommandPalette onNavigate={navigate} />
              {mode === "demo" && <span className="demo-badge">DEMO</span>}
              <span className="saved-indicator" role="status">
                {cloudConflict
                  ? "Cloud sync paused"
                  : saving
                  ? "Saving…"
                  : mode === "cloud"
                    ? "Cloud workspace"
                    : "Saved in browser"}
              </span>
              <span className="date-chip">{displayDate(dateToday())}</span>
              <button
                className="btn ghost small"
                onClick={() => controller.openTutor("studio")}
              >
                <MessageCircle size={16} /> Ask tutor
              </button>
              <button
                className="btn small primary"
                onClick={() => navigate("add-test")}
              >
                <Plus size={16} /> Log a test
              </button>
            </div>
          </header>
          <main className="content">
            {cloudConflict && (
              <CloudRecoveryBanner
                data={data}
                message={cloudConflict}
                busy={cloudRecoveryBusy}
                onReload={recoverLatestCloud}
              />
            )}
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
            {page === "calendar" && (
              <CalendarPanel
                data={data}
                onChange={controller.changeData}
                onToast={controller.showToast}
                onFocus={controller.focusPractice}
              />
            )}
            {page === "bookmarks" && (
              <BookmarksPanel
                onTutor={(id) => controller.openTutor("study", id)}
                data={data}
                onChange={controller.changeData}
                onToast={controller.showToast}
                onFocus={controller.focusPractice}
              />
            )}
            {page === "vocabulary" && (
              <VocabularyPanel
                data={data}
                onChange={controller.changeData}
                onToast={controller.showToast}
              />
            )}
            {page === "concepts" && (
              <ConceptLibraryPanel
                data={data}
                onChange={controller.changeData}
                onToast={controller.showToast}
                onFocus={controller.focusPractice}
              />
            )}
            {page === "exams" && (
              <MockExamsPanel
                onBookmark={controller.saveBookmark}
                savedQuestionIds={data.bookmarks?.map(
                  (bookmark) => bookmark.question.id,
                )}
                data={data}
                onChange={controller.changeData}
                onToast={controller.showToast}
              />
            )}
            {page === "methodology" && (
              <MethodologyPanel onAskTutor={controller.openTutor} />
            )}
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
