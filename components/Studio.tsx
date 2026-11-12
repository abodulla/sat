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
import { ExamSelector } from "@/features/exams/ExamSelector";
import { ExamLearningWorkspace } from "@/features/exams/ExamLearningWorkspace";
import { AdminOverview,InstructorOverview } from "@/features/studio/views/RoleDashboard";
import { MethodologyPanel } from "@/features/academy/MethodologyPanel";
import { PanelLeftClose, PanelLeftOpen, LogOut, Menu, MessageCircle, Plus, ChevronDown, ChevronRight } from "lucide-react";
import { navigationForRole, PAGE_LABELS } from "@/features/studio/navigation";
import { CommandPalette } from "@/features/studio/CommandPalette";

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
import { StudyAgentPanel } from "@/features/academy/StudyAgentPanel";
export default function Studio() {
  const controller = useStudioController();
  const [sidebarExpanded, setSidebarExpanded] = useState(true);
  const [moreToolsOpen,setMoreToolsOpen]=useState(false);
  const {
    mode,
    data,
    mobileOpen,
    setMobileOpen,
    page,
    navigate,
    activeTrack,
    selectExamTrack,
    total,
    gap,
    accountRole,
    logout,
    saving,
    cloudSaveError,
    retryCloudSave,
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
  const isExternalExam = activeTrack==="est-i" || activeTrack==="act";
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
            {navigationForRole(accountRole,activeTrack).map((group) => (
              <div className="nav-group" key={group.label}>
                {group.label==="MORE TOOLS"
                  ?<button type="button" className="nav-group-label"
                    aria-expanded={moreToolsOpen}
                    onClick={()=>setMoreToolsOpen(value=>!value)}
                    style={{display:"flex",gap:8,alignItems:"center",width:"100%",cursor:"pointer",background:"transparent",border:0}}>
                    {moreToolsOpen?<ChevronDown size={14}/>:<ChevronRight size={14}/>}
                    MORE TOOLS
                  </button>
                  :<div className="nav-group-label">{group.label}</div>}
                {(group.label!=="MORE TOOLS"||moreToolsOpen)&&group.items.map(({ id, label, icon: Icon }) => (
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
            {activeTrack===null ? <div className="mini-goal">
              <div className="small">YOUR EXAM WORKSPACES</div>
              <strong>SAT · EST · ACT</strong>
              <div className="small">Choose a learning path to begin.</div>
            </div> : isExternalExam ? <div className="mini-goal">
              <div className="small">CURRENT EXAM WORKSPACE</div>
              <strong>{page==="est-i"?"EST I":"ACT"}</strong>
              <div className="small">Your timed sections and private results are separate from SAT.</div>
            </div> : <div className="mini-goal">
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
            </div>}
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
                      ? accountRole === "admin"
                        ? "Administrator account"
                        : accountRole === "instructor"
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
                  SAT STUDIO / {activeTrack ? activeTrack.toUpperCase() : "EXAM SELECTOR"}
                </div>
                <h1>{page==="dashboard" && accountRole==="admin"?"Platform overview":
                  page==="dashboard" && accountRole==="instructor"?"Instructor workspace":PAGE_LABELS[page]}</h1>
              </div>
            </div>
            <div className="top-right">
              <CommandPalette onNavigate={navigate} role={accountRole} workspace={activeTrack}/>
              {mode === "demo" && <span className="demo-badge">DEMO</span>}
              <span className="saved-indicator" role="status">
                {cloudConflict
                  ? "Cloud sync paused"
                  : saving
                  ? "Saving…"
                  : cloudSaveError
                    ? "Cloud save failed"
                    : mode === "cloud"
                      ? "Cloud synced"
                      : "Saved in browser"}
              </span>
              <span className="date-chip">{displayDate(dateToday())}</span>
              {accountRole!=="admin" && activeTrack==="sat" && <button
                className="btn ghost small"
                onClick={() => controller.openTutor("studio")}
              >
                <MessageCircle size={16} /> Ask tutor
              </button>}
              {accountRole!=="admin" && activeTrack==="sat" && <button
                className="btn small primary"
                onClick={() => navigate("add-test")}
              >
                <Plus size={16} /> Log a test
              </button>}
            </div>
          </header>
          <main className="content">
            {mode==="cloud" && cloudSaveError && !cloudConflict && (
              <section className="card" role="alert" aria-label="Cloud save failure"
                style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:14,flexWrap:"wrap"}}>
                <div>
                  <strong>Cloud save needs attention</strong>
                  <p className="muted">{cloudSaveError}</p>
                </div>
                <button type="button" className="btn secondary"
                  disabled={saving} onClick={()=>void retryCloudSave()}>
                  {saving?"Syncing…":"Retry cloud sync"}
                </button>
              </section>
            )}
            {cloudConflict && (
              <CloudRecoveryBanner
                data={data}
                message={cloudConflict}
                busy={cloudRecoveryBusy}
                onReload={recoverLatestCloud}
              />
            )}
            {page === "choose-exam" && accountRole!=="admin" && <ExamSelector onSelect={selectExamTrack} />}
            {page === "dashboard" && (accountRole==="admin"
              ?<AdminOverview/>
              :accountRole==="instructor"
                ?<InstructorOverview navigate={navigate}/>
                :<DashboardView {...viewProps}/>) }
            {page === "add-test" && <AddTestView {...viewProps} />}
            {page === "history" && <HistoryView {...viewProps} />}
            {page === "plan" && <PlanView {...viewProps} />}
            {page === "practice" && <PracticeView {...viewProps} />}
            {page === "classrooms" && <ClassroomsView {...viewProps} />}
            {page === "mistakes" && <MistakesView {...viewProps} />}
            {page === "insights" && <InsightsView {...viewProps} />}
            {page === "daily" && <DailyView {...viewProps} />}
            {page === "tutor" && <TutorView {...viewProps} />}
            {page === "agent" && <StudyAgentPanel
              initialMistake={controller.agentFocus}
              data={data}
              mode={mode}
              cloudConflict={cloudConflict}
              onChange={controller.changeData}
              onToast={controller.showToast}
              onFocus={controller.focusPractice}
              onOpenExtraExam={controller.openExtraExam}
            />}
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
            {page === "est-i" && <ExamLearningWorkspace
              key={"est-i-"+(controller.extraExamFocus?.exam==="est-i"?controller.extraExamFocus.version:"main")}
              exam="est-i" mode={mode}
              initialSection={controller.extraExamFocus?.exam==="est-i"?controller.extraExamFocus.section:undefined}
            />}
            {page === "act" && <ExamLearningWorkspace
              key={"act-"+(controller.extraExamFocus?.exam==="act"?controller.extraExamFocus.version:"main")}
              exam="act" mode={mode}
              initialSection={controller.extraExamFocus?.exam==="act"?controller.extraExamFocus.section:undefined}
            />}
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
