"use client";
import { HelpCenter } from "@/features/help/HelpCenter";
import { CloudRecoveryBanner } from "@/features/studio/CloudRecoveryBanner";
import { CalendarPanel } from "@/features/study/CalendarPanel";
import { BookmarksPanel } from "@/features/study/BookmarksPanel";
import { VocabularyPanel } from "@/features/study/VocabularyPanel";
import { ConceptLibraryPanel } from "@/features/study/ConceptLibraryPanel";
import { MockExamsPanel } from "@/features/exams/MockExamsPanel";
import { AdminDashboard } from "@/features/dashboard/AdminDashboard";
import { InstructorDashboard } from "@/features/dashboard/InstructorDashboard";
import { StudentDashboard } from "@/features/dashboard/StudentDashboard";
import { AdminUsersPanel } from "@/features/admin/AdminUsersPanel";
import { AdminOperationsPage } from "@/features/admin/AdminOperationsPage";
import { AdminBillingPanel } from "@/features/admin/AdminBillingPanel";
import { BillingWorkspace } from "@/features/billing/BillingWorkspace";
import { ClassroomWorkspacePage } from "@/features/classrooms/ClassroomWorkspacePage";
import { TeacherQuestionBankPage } from "@/features/classrooms/TeacherQuestionBankPage";
import { IncomingConnections } from "@/features/connections/IncomingConnections";
import { ParentWorkspace } from "@/features/parent/ParentWorkspace";
import { CenterWorkspace } from "@/features/center/CenterWorkspace";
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
import { QuestionBankView } from "@/features/studio/views/QuestionBankView";
import { StudentTeachersView } from "@/features/studio/views/StudentTeachersView";
import { StudentMessagesView } from "@/features/studio/views/StudentMessagesView";
import { StudentNotificationsView } from "@/features/studio/views/StudentNotificationsView";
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

  return (
    <main id="workspace-main-content" className="content" tabIndex={-1}>
      {accountRole === "student" && controller.examHistoryError && (
        <section className="card" role="alert" aria-label="Saved exam history needs attention">
          <strong>Some saved exam history could not be loaded</strong>
          <p className="muted">{controller.examHistoryError} Recent workspace results are still available.</p>
          <button className="btn secondary" type="button" onClick={controller.retryExamHistory}>Retry exam history</button>
        </section>
      )}
      {accountRole === "student" && controller.examHistoryLoading && (
        <p className="muted" role="status">Loading saved exam history and learning progress…</p>
      )}
      {mode === "cloud" && cloudSaveError && !cloudConflict && (
        <section
          className="card"
          role="alert"
          aria-label="Cloud save failure"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 14,
            flexWrap: "wrap",
          }}
        >
          <div>
            <strong>Saved work needs attention</strong>
            <p className="muted">{cloudSaveError}</p>
          </div>
          <button
            type="button"
            className="btn secondary"
            disabled={saving}
            onClick={() => void retryCloudSave()}
          >
            {saving ? "Syncing…" : "Retry cloud sync"}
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
      {/* DASHBOARDS */}
      {page === "help" && <HelpCenter role={accountRole} onNavigate={navigate} />}
      {page === "dashboard" &&
        (accountRole === "admin" ? (
          <AdminDashboard navigate={navigate} />
        ) : accountRole === "instructor" ? (
          <InstructorDashboard
            navigate={navigate}
            openClassroom={controller.openClassroom}
          />
        ) : accountRole === "parent" ? (
          <ParentWorkspace
            screen="overview"
            name={controller.accountName}
            navigate={navigate}
            onToast={controller.showToast}
          />
        ) : accountRole === "center" ? (
          <CenterWorkspace
            screen="overview"
            name={controller.accountName}
            navigate={navigate}
            onToast={controller.showToast}
          />
        ) : (
          <StudentDashboard {...viewProps} />
        ))}

      {/* ADMINISTRATOR WORKSPACE */}
      {accountRole === "admin" && page === "admin-users" && <AdminUsersPanel />}
      {accountRole === "admin" && page === "admin-roles" && (
        <AdminOperationsPage screen="roles" />
      )}
      {accountRole === "admin" && page === "admin-approvals" && (
        <AdminOperationsPage screen="approvals" />
      )}
      {accountRole === "admin" && page === "admin-admin-approvals" && (
        <AdminOperationsPage screen="admin-approvals" />
      )}
      {accountRole === "admin" && page === "admin-centers" && (
        <AdminOperationsPage screen="centers" />
      )}
      {accountRole === "admin" && page === "admin-classrooms" && (
        <AdminOperationsPage screen="classrooms" />
      )}
      {accountRole === "admin" && page === "admin-content" && (
        <AdminOperationsPage screen="content" />
      )}
      {accountRole === "admin" && page === "admin-security" && (
        <AdminOperationsPage screen="security" />
      )}
      {accountRole === "admin" && page === "admin-activity" && (
        <AdminOperationsPage screen="activity" />
      )}
      {accountRole === "admin" && page === "admin-database" && (
        <AdminOperationsPage screen="database" />
      )}
      {accountRole === "admin" && page === "admin-backups" && (
        <AdminOperationsPage screen="backups" />
      )}
      {accountRole === "admin" && page === "admin-analytics" && (
        <AdminOperationsPage screen="analytics" />
      )}
      {accountRole === "admin" && page === "admin-integrations" && (
        <AdminOperationsPage screen="integrations" />
      )}
      {accountRole === "admin" && page === "admin-billing" && <AdminBillingPanel />}
      {page === "billing" && (accountRole === "student" || accountRole === "parent") && (
        mode === "cloud" ? <BillingWorkspace
          key={controller.accountId ?? accountRole}
          accountId={controller.accountId ?? ""}
          role={accountRole}
          accountName={controller.accountName}
          onOpenConnections={() => navigate(accountRole === "parent" ? "parent-children" : "student-parent-access")}
        /> : <section className="card"><h2>Plans & billing</h2><p className="muted">Sign in to your SAT Studio account to view available plans and payment history.</p></section>
      )}

      {/* INSTRUCTOR WORKSPACE */}
      {accountRole === "instructor" && page === "instructor-question-bank" && (
        <TeacherQuestionBankPage onToast={controller.showToast} />
      )}
      {accountRole === "instructor" && page === "instructor-students" && (
        <ClassroomWorkspacePage
          screen="students"
          role="instructor"
          openClassroom={controller.openClassroom}
          onToast={controller.showToast}
          onOpenClassroomList={() => navigate("classrooms")}
          onNavigate={navigate}
        />
      )}
      {accountRole === "instructor" && page === "instructor-assignments" && (
        <ClassroomWorkspacePage
          screen="assignments"
          role="instructor"
          openClassroom={controller.openClassroom}
          onToast={controller.showToast}
          onOpenClassroomList={() => navigate("classrooms")}
          onNavigate={navigate}
        />
      )}
      {accountRole === "instructor" && page === "instructor-lessons" && (
        <ClassroomWorkspacePage
          screen="lessons"
          role="instructor"
          openClassroom={controller.openClassroom}
          onToast={controller.showToast}
          onOpenClassroomList={() => navigate("classrooms")}
          onNavigate={navigate}
        />
      )}
      {accountRole === "instructor" && page === "instructor-gradebook" && (
        <ClassroomWorkspacePage
          screen="gradebook"
          role="instructor"
          openClassroom={controller.openClassroom}
          onToast={controller.showToast}
          onOpenClassroomList={() => navigate("classrooms")}
          onNavigate={navigate}
        />
      )}
      {accountRole === "instructor" && page === "instructor-feedback" && (
        <ClassroomWorkspacePage
          screen="feedback"
          role="instructor"
          openClassroom={controller.openClassroom}
          onToast={controller.showToast}
          onOpenClassroomList={() => navigate("classrooms")}
          onNavigate={navigate}
        />
      )}
      {accountRole === "instructor" && page === "instructor-analytics" && (
        <ClassroomWorkspacePage
          screen="analytics"
          role="instructor"
          openClassroom={controller.openClassroom}
          onToast={controller.showToast}
          onOpenClassroomList={() => navigate("classrooms")}
          onNavigate={navigate}
        />
      )}
      {accountRole === "instructor" && page === "instructor-calendar" && (
        <ClassroomWorkspacePage
          screen="calendar"
          role="instructor"
          openClassroom={controller.openClassroom}
          onToast={controller.showToast}
          onOpenClassroomList={() => navigate("classrooms")}
          onNavigate={navigate}
        />
      )}
      {accountRole === "instructor" && page === "instructor-messages" && (
        <ClassroomWorkspacePage
          screen="messages"
          role="instructor"
          openClassroom={controller.openClassroom}
          onToast={controller.showToast}
          onOpenClassroomList={() => navigate("classrooms")}
          onNavigate={navigate}
        />
      )}
      {accountRole === "instructor" && page === "instructor-centers" && (
        <IncomingConnections kind="center" onToast={controller.showToast} />
      )}

      {/* PARENT WORKSPACE */}
      {accountRole === "parent" && page === "parent-children" && (
        <ParentWorkspace
          screen="children"
          name={controller.accountName}
          navigate={navigate}
          onToast={controller.showToast}
        />
      )}
      {accountRole === "parent" && page === "parent-progress" && (
        <ParentWorkspace
          screen="progress"
          name={controller.accountName}
          navigate={navigate}
          onToast={controller.showToast}
        />
      )}
      {accountRole === "parent" && page === "parent-calendar" && (
        <ParentWorkspace
          screen="calendar"
          name={controller.accountName}
          navigate={navigate}
          onToast={controller.showToast}
        />
      )}
      {accountRole === "parent" && page === "parent-assignments" && (
        <ParentWorkspace
          screen="assignments"
          name={controller.accountName}
          navigate={navigate}
          onToast={controller.showToast}
        />
      )}
      {accountRole === "parent" && page === "parent-notifications" && (
        <ParentWorkspace
          screen="notifications"
          name={controller.accountName}
          navigate={navigate}
          onToast={controller.showToast}
        />
      )}
      {accountRole === "parent" && page === "parent-requests" && (
        <ParentWorkspace
          screen="requests"
          name={controller.accountName}
          navigate={navigate}
          onToast={controller.showToast}
        />
      )}

      {/* LEARNING CENTER WORKSPACE */}
      {accountRole === "center" && page === "center-instructors" && (
        <CenterWorkspace
          screen="instructors"
          name={controller.accountName}
          navigate={navigate}
          onToast={controller.showToast}
        />
      )}
      {accountRole === "center" && page === "center-students" && (
        <CenterWorkspace
          screen="students"
          name={controller.accountName}
          navigate={navigate}
          onToast={controller.showToast}
        />
      )}
      {accountRole === "center" && page === "center-classrooms" && (
        <CenterWorkspace
          screen="classrooms"
          name={controller.accountName}
          navigate={navigate}
          onToast={controller.showToast}
        />
      )}
      {accountRole === "center" && page === "center-performance" && (
        <CenterWorkspace
          screen="performance"
          name={controller.accountName}
          navigate={navigate}
          onToast={controller.showToast}
        />
      )}
      {accountRole === "center" && page === "center-calendar" && (
        <CenterWorkspace
          screen="calendar"
          name={controller.accountName}
          navigate={navigate}
          onToast={controller.showToast}
        />
      )}
      {accountRole === "center" && page === "center-sessions" && (
        <CenterWorkspace
          screen="sessions"
          name={controller.accountName}
          navigate={navigate}
          onToast={controller.showToast}
        />
      )}
      {accountRole === "center" && page === "center-reports" && (
        <CenterWorkspace
          screen="reports"
          name={controller.accountName}
          navigate={navigate}
          onToast={controller.showToast}
        />
      )}
      {accountRole === "center" && page === "center-notifications" && (
        <CenterWorkspace
          screen="notifications"
          name={controller.accountName}
          navigate={navigate}
          onToast={controller.showToast}
        />
      )}

      {/* STUDENT WORKSPACE */}
      {page === "student-assignments" && accountRole === "student" && (
        <ClassroomWorkspacePage
          screen="my-assignments"
          role="student"
          openClassroom={controller.openClassroom}
          onToast={controller.showToast}
          onOpenClassroomList={() => navigate("classrooms")}
          onNavigate={navigate}
        />
      )}
      {page === "student-teachers" && accountRole === "student" && (
        <StudentTeachersView
          openClassroom={controller.openClassroom}
          onNavigate={navigate}
          onToast={controller.showToast}
        />
      )}
      {page === "student-messages" && accountRole === "student" && (
        <StudentMessagesView
          openClassroom={controller.openClassroom}
          onNavigate={navigate}
          onToast={controller.showToast}
        />
      )}
      {page === "student-notifications" && accountRole === "student" && (
        <StudentNotificationsView
          data={data}
          onNavigate={navigate}
          openClassroom={controller.openClassroom}
        />
      )}
      {page === "student-parent-access" && accountRole === "student" && (
        <IncomingConnections kind="parent" onToast={controller.showToast} />
      )}
      {page === "question-bank" && (
        <QuestionBankView
          savedQuestionIds={data.bookmarks?.map((b) => b.question.id)}
          onBookmark={controller.saveBookmark}
          onFocusPractice={controller.focusPractice}
          onNavigate={navigate}
        />
      )}

      {/* COMMON / STUDENT SHARED TOOLS */}
      {page === "add-test" && <AddTestView {...viewProps} />}
      {page === "history" && <HistoryView {...viewProps} />}
      {page === "plan" && <PlanView {...viewProps} />}
      {page === "practice" && <PracticeView {...viewProps} />}
      {page === "classrooms" && <ClassroomsView {...viewProps} />}
      {page === "mistakes" && <MistakesView {...viewProps} />}
      {page === "insights" && <InsightsView {...viewProps} />}
      {page === "daily" && <DailyView {...viewProps} />}
      {page === "tutor" && <TutorView {...viewProps} />}
      {page === "agent" && (
        <StudyAgentPanel
          initialMistake={controller.agentFocus}
          data={data}
          mode={mode}
          cloudConflict={cloudConflict}
          onChange={controller.changeData}
          onToast={controller.showToast}
          onFocus={controller.focusPractice}
        />
      )}
      {page === "calculator" && <CalculatorView />}
      {page === "settings" && <SettingsView {...viewProps} />}
      {page === "calendar" && (
        <CalendarPanel
          data={data}
          mode={mode}
          onOpenClassroom={controller.openClassroom}
          onOpenPlanner={() => navigate("plan")}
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
          onOpenStudentPage={(target) => navigate(target)}
          onFocusPractice={controller.focusPractice}
          onAddStudyTask={(category) => {
            controller.addTask(`Review ${category} after SAT exam`, category);
            navigate("plan");
          }}
        />
      )}
      {page === "methodology" && (
        <MethodologyPanel onAskTutor={controller.openTutor} />
      )}
    </main>
  );
}
