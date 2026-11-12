"use client";
import { Toast } from "@/components/ui/StudioUI";
import { WorkspaceSidebar } from "@/components/organisms/WorkspaceSidebar";
import { WorkspaceTopbar } from "@/components/organisms/WorkspaceTopbar";
import { CloudRecoveryBanner } from "@/features/studio/CloudRecoveryBanner";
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
  const {
    mode,
    data,
    page,
    navigate,
    selectExamTrack,
    accountRole,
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
  return (
    <>
      <div
        className={`layout ${sidebarExpanded ? "navigation-expanded" : "navigation-collapsed"}`}
      >
        <WorkspaceSidebar
          controller={controller}
          data={data}
          onCollapse={() => setSidebarExpanded(false)}
        />
        <div className="main">
          <WorkspaceTopbar
            controller={controller}
            sidebarExpanded={sidebarExpanded}
            onToggleSidebar={() => setSidebarExpanded((expanded) => !expanded)}
          />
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
