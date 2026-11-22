"use client";
import { CloudRecoveryBanner } from "@/features/studio/CloudRecoveryBanner";
import { WorkflowBanner, WorkflowContinue } from "@/components/organisms/WorkflowBanner";
import { CalendarPanel } from "@/features/study/CalendarPanel";
import { BookmarksPanel } from "@/features/study/BookmarksPanel";
import { VocabularyPanel } from "@/features/study/VocabularyPanel";
import { ConceptLibraryPanel } from "@/features/study/ConceptLibraryPanel";
import { MockExamsPanel } from "@/features/exams/MockExamsPanel";
import {AdminDashboard} from "@/features/dashboard/AdminDashboard";
import {InstructorDashboard} from "@/features/dashboard/InstructorDashboard";
import {StudentDashboard} from "@/features/dashboard/StudentDashboard";
import { AdminUsersPanel } from "@/features/admin/AdminUsersPanel";
import { MethodologyPanel } from "@/features/academy/MethodologyPanel";
import { AddTestView } from "@/features/studio/views/AddTestView";
import { CalculatorView } from "@/features/studio/views/CalculatorView";
import { ClassroomsView } from "@/features/studio/views/ClassroomsView";
import { DailyView } from "@/features/studio/views/DailyView";
import { HistoryView } from "@/features/studio/views/HistoryView";
import { InsightsView } from "@/features/studio/views/InsightsView";
import { MistakesView } from "@/features/studio/views/MistakesView";
import { PlanView } from "@/features/studio/views/PlanView";
import { PracticeView } from "@/features/studio/views/PracticeView";
import { SettingsView } from "@/features/studio/views/SettingsView";
import { TutorView } from "@/features/studio/views/TutorView";
import { StudyAgentPanel } from "@/features/academy/StudyAgentPanel";
import type { useStudioController } from "@/features/studio/useStudioController";

type StudioController = ReturnType<typeof useStudioController>;

export function WorkspacePageContent({
  controller,
  data,
}: {
  controller: StudioController;
  data: NonNullable<StudioController["data"]>;
}) {
  const {
    mode,
    page,
    navigate,
    accountRole,
    saving,
    cloudSaveError,
    retryCloudSave,
    cloudConflict,
    cloudRecoveryBusy,
    recoverLatestCloud,
  } = controller;
  const viewProps = { ...controller, data };
  // Classroom quizzes already have their own focused assignment workflow.
  const showWorkflow = page !== "dashboard" && page !== "classrooms" &&
    !(page === "exams" && Boolean(data.activeExam)) &&
    !(page === "practice" && Boolean(controller.practice.questions || controller.review));

  return (
    <main id="workspace-main-content" className="content" tabIndex={-1}>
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
                {showWorkflow && <WorkflowBanner
                  role={accountRole}
                  page={page}
                  data={data}
                  navigate={navigate}
                />}
                {page === "dashboard" && (accountRole==="admin"
                  ?<AdminDashboard navigate={navigate}/>
                  :accountRole==="instructor"
                    ?<InstructorDashboard navigate={navigate} openClassroom={controller.openClassroom}/>
                    :<StudentDashboard {...viewProps}/>) }
                {page === "admin-users" && accountRole==="admin" && <AdminUsersPanel/>}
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
                    initialFocus={controller.conceptFocus}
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
                    onLeaveExamView={() => navigate("dashboard")}
                  />
                )}
                {page === "methodology" && (
                  <MethodologyPanel onAskTutor={controller.openTutor} />
                )}
                {showWorkflow && <WorkflowContinue
                  role={accountRole}
                  page={page}
                  navigate={navigate}
                />}
              </main>
  );
}
