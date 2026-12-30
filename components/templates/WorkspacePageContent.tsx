"use client";
import loadPage from "next/dynamic";
import { PersonalLibrary } from "@/features/library/PersonalLibrary";
import {AcademicCalendar} from "@/features/center/AcademicCalendar";
import {LessonDesk} from "@/features/classrooms/LessonDesk";
import { CourseStudio } from "@/features/courses/CourseStudio";
import { ReviewerGlossary } from "@/features/admin/ReviewerGlossary";
import { QuestionQualityAlerts } from "@/features/admin/CatalogReview";
import { ResourceDesk } from "@/features/resources/ResourceDesk";
import { AdministrativeDuties } from "@/features/permissions/AdministrativeDuties";
import { PermissionPanel } from "@/features/permissions/PermissionPanel";
import { MyDuties } from "@/features/center/StaffAccess";
import { FamilyMeetings } from "@/features/parent/FamilyMeetings";
import {ReviewedDraft} from "@/features/academy/ReviewedDraft";
import {StudentChat} from "@/features/connections/StudentChat";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { useStudentAppearance } from "@/features/studio/appearance/useStudentAppearance";
import type { Page } from "@/features/studio/model";
import { StudioError, StudioLoading } from "@/components/atoms/StudioStatus";
import { HelpCenter } from "@/features/help/HelpCenter";
import { ReviewBoard } from "@/features/academic/ReviewBoard";
import { CaseDesk } from "@/features/help/CaseDesk";
import { CloudRecoveryBanner } from "@/features/studio/CloudRecoveryBanner";
import { CalendarPanel } from "@/features/study/CalendarPanel";
import { BookmarksPanel } from "@/features/study/BookmarksPanel";
import { VocabularyPanel } from "@/features/study/VocabularyPanel";
import { ConceptLibraryPanel } from "@/features/study/ConceptLibraryPanel";
import { MockExamsPanel } from "@/features/exams/MockExamsPanel";
import { PageAssistant } from "@/features/ai/PageAssistant";
import { OverviewAI } from "@/features/dashboard/components/Overview";
import { AdminDashboard } from "@/features/dashboard/AdminDashboard";
import { InstructorDashboard } from "@/features/dashboard/InstructorDashboard";
import { StudentDashboard } from "@/features/dashboard/StudentDashboard";
import { ServiceBulletin } from "@/features/admin/ServiceBulletin";
import { BillingWorkspace } from "@/features/billing/BillingWorkspace";
import { ClassroomWorkspacePage, type ClassroomScreen } from "@/features/classrooms/ClassroomWorkspacePage";
import { DynamicPage } from "@/features/dynamic/DynamicPage";
import { StudentAssignmentsPage } from "@/features/classrooms/StudentAssignmentsPage";
import { TeacherQuestionBankPage } from "@/features/classrooms/TeacherQuestionBankPage";
import { IncomingConnections } from "@/features/connections/IncomingConnections";
import type { ParentScreen } from "@/features/parent/ParentWorkspace";
import { MethodologyPanel } from "@/features/academy/MethodologyPanel";
import { AddTestView } from "@/features/studio/views/AddTestView";
import { ClassroomsView } from "@/features/studio/views/ClassroomsView";
import { FocusAudio } from "@/features/study/FocusAudio";
import { DailyView } from "@/features/studio/views/DailyView";
import { HistoryView } from "@/features/studio/views/HistoryView";
import { InsightsView } from "@/features/studio/views/InsightsView";
import { MistakesView } from "@/features/studio/views/MistakesView";
import { PlanView } from "@/features/studio/views/PlanView";
import { PracticeView } from "@/features/studio/views/PracticeView";
import { StudentShortcuts } from "@/features/studio/StudentShortcuts";
import { SettingsView } from "@/features/studio/views/SettingsView";
import { TutorView } from "@/features/studio/views/TutorView";
import { StudyAgentPanel } from "@/features/academy/StudyAgentPanel";
import { QuestionBankView } from "@/features/studio/views/QuestionBankView";
import { StudentTeachersView } from "@/features/studio/views/StudentTeachersView";
import { StudentMessagesView } from "@/features/studio/views/StudentMessagesView";
import { StudentNotificationsView } from "@/features/studio/views/StudentNotificationsView";
import type { useStudioController } from "@/features/studio/useStudioController";

// Keep role-specific tools out of the initial public, auth and learner bundle.
// The same component identity is retained across theme and layout changes.
function loadingPage() {
  return <StudioLoading>Loading workspace page…</StudioLoading>;
}

const AdminOperationsPage = loadPage(
  () => import("@/features/admin/AdminOperationsPage").then(module => module.AdminOperationsPage),
  { loading: loadingPage },
);
const AdminUsersPanel = loadPage(
  () => import("@/features/admin/AdminUsersPanel").then(module => module.AdminUsersPanel),
  { loading: loadingPage },
);
const AdminBillingPanel = loadPage(
  () => import("@/features/admin/AdminBillingPanel").then(module => module.AdminBillingPanel),
  { loading: loadingPage },
);
const ParentWorkspace = loadPage(
  () => import("@/features/parent/ParentWorkspace").then(module => module.ParentWorkspace),
  { loading: loadingPage },
);
const CenterWorkspace = loadPage(
  () => import("@/features/center/CenterWorkspace").then(module => module.CenterWorkspace),
  { loading: loadingPage },
);

type StudioController = ReturnType<typeof useStudioController>;

const teachingScreens: Partial<Record<Page, ClassroomScreen>> = {
  "instructor-students": "students", "instructor-assignments": "assignments",
  "instructor-lessons": "lessons", "instructor-gradebook": "gradebook", "instructor-feedback": "feedback",
  "instructor-analytics": "analytics", "instructor-calendar": "calendar", "instructor-messages": "messages",
};

export function WorkspacePageContent({
  controller,
  data,
  onSignIn,
  dynamic,
  alerts,
  studentSettings,
  appearanceSettings,
}: {
  controller: StudioController;
  onSignIn: () => void;
  dynamic: boolean;
  alerts: import("@/lib/domain/display").Display["alerts"];
  studentSettings: ReturnType<typeof useStudentAppearance>;
  appearanceSettings?: ReactNode;
  data: NonNullable<StudioController["data"]>;
}) {
  const {
    mode,
    page,
    navigate,
    accountRole,
    accountId,
    saving,
    cloudSaveError,
    retryCloudSave,
    cloudConflict,
    cloudRecoveryBusy,
    recoverLatestCloud,
  } = controller;
  const showCases = useRef(false);
  const openAdminCases = () => {
    showCases.current = true;
    navigate("admin-security");
  };
  const supportDesk = useRef<HTMLDetailsElement>(null);
  const reviewDesk = useRef<HTMLDetailsElement>(null);
  const canReviewHere = accountId && (
    (accountRole === "student" && (page === "mistakes" || page === "help")) ||
    (accountRole === "instructor" && (page === "instructor-feedback" || page === "help")) ||
    (accountRole === "admin" && (page === "admin-security" || page === "help"))
  );
  function openDesk(desk: HTMLDetailsElement | null) {
    if (!desk) return;
    desk.open = true;
    desk.querySelector("summary")?.focus({ preventScroll: true });
    desk.scrollIntoView({ block: "start" });
  }
  const [selectedId, onSelectRoom] = useState("");
  const [bankQuestionIds, setBankQuestionIds] = useState<string[]>([]);
  const bankSelection = {bankQuestionIds, setBankQuestionIds};
  // This template is keyed by account. Keep only the selection between pages.
  const [learnerId, setLearnerId] = useState(() => {
    if (accountRole !== "parent" || !accountId) return "";
    try { return sessionStorage.getItem("sat:family:selection:" + accountId) ?? ""; }
    catch { return ""; }
  });
  useEffect(() => {
    if (accountRole === "parent" && accountId && learnerId) {
      try { sessionStorage.setItem("sat:family:selection:" + accountId, learnerId); }
      catch { /* Keep the selection in this view when storage is disabled. */ }
    }
  }, [accountId, accountRole, learnerId]);
  const [messageRoomId, setMessageRoomId] = useState("");
  const [planSetup, setPlanSetup] = useState(false);
  const [showExamTask, setShowExamTask] = useState(false);
  const [alertTaskId, setAlertTaskId] = useState<string>();
  useEffect(() => {
    if (showCases.current) {
      showCases.current = false;
      if (page === "admin-security") openDesk(supportDesk.current);
    }
    if (page !== "plan") {
      setShowExamTask(false);
      setPlanSetup(false);
      setAlertTaskId(undefined);
    }
    if (page !== "student-messages") setMessageRoomId("");
  }, [page]);
  const familyPages: Partial<Record<Page, ParentScreen>> = {
    dashboard: "overview",
    "parent-children": "children",
    "parent-progress": "progress",
    "parent-calendar": "calendar",
    "parent-assignments": "assignments",
    "parent-notifications": "notifications",
  };
  const familyScreen = familyPages[page];
  const teachingScreen = teachingScreens[page];
  // Keep the keyed tools at the same depth so switching workspaces
  // preserves expanded controls and in-progress edits.
  const toolsAfterPage = page !== "dashboard" && controller.workspaceExperience === "ai";
  const lessonDesk = accountId&&accountRole&&["instructor","student","center"].includes(accountRole)&&
        (["classrooms","student-assignments","instructor-assignments","instructor-feedback","instructor-gradebook","instructor-lessons","center-classrooms","center-calendar"].includes(page)||(page==="dashboard"&&accountRole!=="student"))&&
        <LessonDesk key={"lesson-"+accountId+page} account={accountId} role={accountRole} ai={controller.workspaceExperience==="ai"} open={controller.openClassroom}/>;
  const academicCalendar = accountId&&((accountRole==="instructor"&&["instructor-centers","instructor-calendar","instructor-lessons"].includes(page))||(accountRole==="center"&&["center-classrooms","center-calendar","center-instructors"].includes(page)))&&<AcademicCalendar key={accountId+page} account={accountId} admin={accountRole==="center"}/>;
  const permissions = accountId && ((accountRole==="instructor" && (page==="instructor-centers"||page==="classrooms"))||(accountRole==="center"&&page==="center-classrooms"))&&<PermissionPanel key={accountId} accountId={accountId} center={accountRole==="center"}/>;
  const familyMeetings = accountRole === "instructor" && accountId && page === "instructor-calendar" && (
    <FamilyMeetings key={"meetings:" + accountId} accountId={accountId} />
  );
  const viewProps = { ...controller, data };
  const openPlanSetup = () => {
    setPlanSetup(true);
    navigate("plan");
  };

  return (
    <main id="workspace-main-content" aria-labelledby="workspace-page-title" className="content" tabIndex={-1}>
      <OverviewAI.Provider value={controller.workspaceExperience === "ai"}>
      <DynamicPage active={dynamic} page={page} data={data}>
      {accountRole === "student" && controller.examHistoryError && (
        <StudioError
          title="Some saved exam history could not be loaded"
          message={`${controller.examHistoryError} Recent workspace results are still available.`}
          onRetry={controller.retryExamHistory}
          retryLabel="Retry exam history"
        />
      )}
      {accountRole === "student" && controller.examHistoryLoading && (
        <StudioLoading>Loading saved exam history and learning progress…</StudioLoading>
      )}
      {mode === "cloud" && cloudSaveError && !cloudConflict && (
        <StudioError
          title="Saved work needs attention"
          message={cloudSaveError}
          onRetry={() => void retryCloudSave()}
          retryLabel={saving ? "Syncing…" : "Retry saving"}
          busy={saving}
        />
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
      {accountId&&accountRole==="instructor"&&page==="instructor-lessons"&&<ReviewedDraft key={"teaching-drafts:"+accountId} accountId={accountId} kind="lesson"/>}
      {accountId&&accountRole==="admin"&&page==="admin-analytics"&&<ReviewedDraft key={"quality-drafts:"+accountId} accountId={accountId} kind="quality"/>}
      {accountId && page === "help" && (
        <ServiceBulletin key={"service-status:" + accountId} accountId={accountId} />
      )}
      {page === "help" && (
        <HelpCenter role={accountRole} onNavigate={controller.openDestination}
          onOpenSupport={accountId ? () => openDesk(supportDesk.current) : undefined}
          onOpenReviews={canReviewHere ? () => openDesk(reviewDesk.current) : undefined} />
      )}
      {accountId && (page === "help" || (accountRole === "admin" && page === "admin-security")) && (
        <CaseDesk key={"cases:" + accountId} accountId={accountId}
          deskRef={supportDesk} admin={accountRole === "admin"} />
      )}
      {page === "dashboard" && accountRole !== "parent" &&
        (accountRole === "admin" ? (
          <AdminDashboard onOpenCases={controller.workspaceExperience === "ai" ? openAdminCases : undefined} navigate={navigate} accountId={accountId} ai={controller.workspaceExperience === "ai"} />
        ) : accountRole === "instructor" ? (
          <InstructorDashboard accountId={accountId} alerts={alerts}
            navigate={navigate}
            openClassroom={controller.openClassroom}
          />
        ) : accountRole === "center" ? (
          <CenterWorkspace
          accountId={accountId}
            screen="overview"
            name={controller.accountName}
            navigate={navigate}
            onToast={controller.showToast}
          />
        ) : (
          <StudentDashboard {...viewProps} settings={studentSettings} openPlanSetup={openPlanSetup} />
        ))}

      {/* ADMINISTRATOR WORKSPACE */}
      {accountRole === "admin" && page === "admin-users" && <AdminUsersPanel accountId={accountId} onOpenApprovals={() => navigate("admin-approvals")} />}
      {accountId&&((accountRole==="admin"&&page==="admin-roles")||(accountRole==="instructor"&&page==="instructor-centers"))&&<AdministrativeDuties key={"admin-coverage:"+accountId} accountId={accountId} admin={accountRole==="admin"}/>}
      {accountRole === "admin" && page === "admin-roles" && (
        <AdminOperationsPage screen="roles" accountId={accountId}/>
      )}
      {accountRole === "admin" && page === "admin-approvals" && (
        <AdminOperationsPage screen="approvals" />
      )}
      {accountRole === "admin" && page === "admin-centers" && (
        <AdminOperationsPage screen="centers" accountId={accountId}/>
      )}
      {accountRole === "admin" && page === "admin-classrooms" && (
        <AdminOperationsPage screen="classrooms" accountId={accountId} />
      )}
      {accountRole === "admin" && page === "admin-content" && (
        <>
          <AdminOperationsPage screen="content" accountId={accountId} />
          {accountId && <ResourceDesk accountId={accountId} role="admin" />}
          {accountId && <ReviewerGlossary accountId={accountId} />}
        </>
      )}
      {accountRole === "admin" && page === "admin-security" && (
        <AdminOperationsPage screen="security" />
      )}
      {accountRole === "admin" && page === "admin-activity" && (
        <AdminOperationsPage screen="activity" />
      )}
      {accountRole === "admin" && page === "admin-database" && (
        <AdminOperationsPage screen="database" accountId={controller.accountId} />
      )}
      {accountRole === "admin" && page === "admin-backups" && (
        <AdminOperationsPage screen="backups" accountId={accountId} />
      )}
      {accountRole === "admin" && page === "admin-analytics" && (
        <AdminOperationsPage screen="analytics" accountId={accountId} />
      )}
      {accountRole === "admin" && page === "admin-integrations" && (
        <AdminOperationsPage screen="integrations" accountId={controller.accountId} />
      )}
      {accountRole === "admin" && page === "admin-billing" && controller.accountId && <AdminBillingPanel accountId={controller.accountId} />}
      {page === "billing" && (accountRole === "student" || accountRole === "parent") && (
        mode === "cloud" ? <BillingWorkspace
          key={controller.accountId ?? accountRole}
          accountId={controller.accountId ?? ""}
          role={accountRole}
          accountName={controller.accountName}
          onOpenConnections={() => navigate(accountRole === "parent" ? "parent-children" : "student-parent-access")}
        /> : <section className="card"><h2>Plans & billing</h2><p className="muted">Sign in to your SAT Studio account to view available plans and payment history.</p></section>
      )}

      {!toolsAfterPage && lessonDesk}
      {!toolsAfterPage && academicCalendar}
      {/* INSTRUCTOR WORKSPACE */}
      {!toolsAfterPage && familyMeetings}
      {accountRole === "instructor" && page === "instructor-question-bank" && (
        <TeacherQuestionBankPage {...bankSelection} onToast={controller.showToast} onAssign={() => navigate("instructor-assignments")} />
      )}
      {accountRole === "instructor" && accountId && teachingScreen && (
        <ClassroomWorkspacePage key={accountId + ":" + teachingScreen} screen={teachingScreen} role="instructor" accountId={accountId}
          bankSelectionCount={bankQuestionIds.length}
          onOpenQuestionBank={() => controller.openDestination("instructor-question-bank")}
          selectedId={selectedId} onSelectRoom={onSelectRoom}
          openClassroom={controller.openClassroom} onToast={controller.showToast}
          onOpenClassroomList={() => navigate("classrooms")}/>
      )}
      {!toolsAfterPage && permissions}
      {accountRole==="instructor" && accountId && page==="instructor-centers" && <MyDuties key={"duties:"+accountId} accountId={accountId}/>}
      {accountRole === "instructor" && accountId && page === "instructor-centers" && (
        <IncomingConnections accountId={accountId} kind="center" onToast={controller.showToast} />
      )}

      {/* PARENT WORKSPACE */}
      {accountRole === "parent" && familyScreen && (
        <ParentWorkspace
          accountId={accountId}
          key={familyScreen}
          screen={familyScreen}
          selectedId={learnerId}
          setSelectedId={setLearnerId}
          navigate={controller.openDestination}
          onToast={controller.showToast}
        />
      )}

      {/* LEARNING CENTER WORKSPACE */}
      {accountRole === "center" && page === "center-instructors" && (
        <CenterWorkspace
          accountId={accountId}
          screen="instructors"
          name={controller.accountName}
          navigate={navigate}
          onToast={controller.showToast}
        />
      )}
      {accountRole === "center" && page === "center-students" && (
        <CenterWorkspace
          accountId={accountId}
          screen="students"
          name={controller.accountName}
          navigate={navigate}
          onToast={controller.showToast}
        />
      )}
      {accountRole === "center" && page === "center-classrooms" && (
        <CenterWorkspace
          accountId={accountId}
          screen="classrooms"
          name={controller.accountName}
          navigate={navigate}
          onToast={controller.showToast}
        />
      )}
      {accountRole === "center" && page === "center-performance" && (
        <CenterWorkspace
          accountId={accountId}
          screen="performance"
          name={controller.accountName}
          navigate={navigate}
          onToast={controller.showToast}
        />
      )}
      {accountRole === "center" && page === "center-calendar" && (
        <CenterWorkspace
          accountId={accountId}
          screen="calendar"
          name={controller.accountName}
          navigate={navigate}
          onToast={controller.showToast}
        />
      )}
      {accountRole === "center" && page === "center-reports" && (
        <CenterWorkspace
          accountId={accountId}
          screen="reports"
          name={controller.accountName}
          navigate={navigate}
          onToast={controller.showToast}
        />
      )}
      {accountRole === "center" && page === "center-notifications" && (
        <CenterWorkspace
          accountId={accountId}
          screen="notifications"
          name={controller.accountName}
          navigate={navigate}
          onToast={controller.showToast}
        />
      )}


      {/* STUDENT WORKSPACE */}
      {page === "student-assignments" && accountRole === "student" && (
        mode === "cloud" && controller.accountId ? <StudentAssignmentsPage
          key={controller.accountId}
          accountId={controller.accountId}
          openClassroom={controller.openClassroom}
          onOpenClassroomList={() => navigate("classrooms")}
          onOpenCalendar={() => navigate("calendar")}
        /> : <div className="student-analytics">
          <header className="analytics-header"><div><h2>My Assignments</h2><p>Find teacher-assigned SAT work and your private results.</p></div></header>
          <section className="card analytics-card"><h3>Sign in to view your assignments</h3><p className="muted">Classroom work is available to approved students.</p><button type="button" className="btn primary" onClick={onSignIn}>Sign in</button></section>
        </div>
      )}
      {page === "student-teachers" && accountRole === "student" && accountId && (
        <StudentTeachersView
          key={accountId}
          accountId={accountId}
          openClassroom={controller.openClassroom}
          onToast={controller.showToast}
        />
      )}
      {page === "student-messages" && accountRole === "student" && accountId && (
        <StudentMessagesView
          key={accountId}
          accountId={accountId}
          initialRoomId={messageRoomId}
          openClassroom={controller.openClassroom}
          onNavigate={navigate}
          onToast={controller.showToast}
        />
      )}
      {page === "student-notifications" && accountRole === "student" && accountId && (
        <StudentNotificationsView
          key={accountId}
          accountId={accountId}
          openMessages={(roomId) => {
            setMessageRoomId(roomId);
            controller.openDestination("student-messages");
          }}
          data={data}
          changeData={controller.changeData}
          onNavigate={navigate}
          openStudyTask={id => {
            setAlertTaskId(id);
            navigate("plan");
          }}
          openClassroom={controller.openClassroom}
        />
      )}
      {page === "student-parent-access" && accountRole === "student" && accountId && (
        <IncomingConnections accountId={accountId} kind="parent" onToast={controller.showToast} />
      )}
      {page === "question-bank" && (
        <QuestionBankView key={accountId} accountId={accountId}
          data={data}
          savedQuestionIds={data.bookmarks?.map((b) => b.question.id)}
          onBookmark={controller.saveBookmark}
          onFocusPractice={controller.focusPractice}
          onNavigate={navigate}
        />
      )}

      {/* COMMON / STUDENT SHARED TOOLS */}
      {page === "add-test" && <AddTestView {...viewProps} />}
      {page === "history" && <HistoryView {...viewProps} />}
      {page === "plan" && <PlanView {...viewProps} planSetup={planSetup} access={studentSettings.access?.features["study.adaptive"]} showExamTask={showExamTask} alertTaskId={alertTaskId} />}
      {accountRole==="student" && accountId && !data.activeExam && !controller.practice.kind && !controller.logoutBusy &&
        ["practice","daily","plan","concepts","vocabulary","mistakes","question-bank"].includes(page) &&
        <FocusAudio key={"focus-audio:"+accountId} data={data} changeData={controller.changeData}/>}
      {page === "practice" && <PracticeView {...viewProps} onOpenPlan={openPlanSetup} />}
      {page === "classrooms" && <ClassroomsView key={(accountId ?? "visitor") + ":" + controller.classroomsVisit} {...viewProps} {...bankSelection} onSelectRoom={onSelectRoom} onSignIn={onSignIn} />}
      {page === "mistakes" && <MistakesView {...viewProps} />}
      {page === "insights" && <InsightsView {...viewProps} />}
      {page === "daily" && <DailyView {...viewProps} />}
      {page === "tutor" && <TutorView {...viewProps} onOpenPlans={() => navigate("billing")} />}
      {page === "agent" && (
        <StudyAgentPanel
          key={controller.accountId}
          accountId={controller.accountId}
          initialMistake={controller.agentFocus}
          data={data}
          mode={mode}
          cloudConflict={cloudConflict}
          onChange={controller.changeData}
          onToast={controller.showToast}
          onOpenPlans={() => navigate("billing")}
          onFocus={controller.focusPractice}
        />
      )}
      {accountId && ((accountRole==="student" && !data.activeExam && (page==="settings" || page==="student-messages")) || (accountRole==="admin" && page==="admin-security")) &&
        <StudentChat key={"community:"+accountId} accountId={accountId} admin={accountRole==="admin"}/>}
      {page === "settings" && <SettingsView {...viewProps} appearanceSettings={appearanceSettings} />}
      {page === "calendar" && (
        <CalendarPanel
          accountId={accountId}
          onOpenLesson={controller.openLessonForMistake}
          data={data}
          mode={mode}
          cloudConflict={controller.cloudConflict}
          onOpenClassroom={controller.openClassroom}
          onOpenPlanner={() => navigate("plan")}
          onChange={controller.changeData}
          onToast={controller.showToast}
          onFocus={controller.focusPractice}
        />
      )}
      {page === "bookmarks" && (
        <BookmarksPanel
          cloudConflict={controller.cloudConflict}
          onOpenPractice={() => navigate("practice")}
          onOpenBank={() => navigate("question-bank")}
          onTutor={(id) => controller.openTutor("study", id)}
          data={data}
          onChange={controller.changeData}
          onToast={controller.showToast}
          onFocus={controller.focusPractice}
        />
      )}
      {page === "vocabulary" && (
        <VocabularyPanel
          accountId={accountId}
          data={data}
          onChange={controller.changeData}
          onToast={controller.showToast}
        />
      )}
      {toolsAfterPage && familyMeetings}
      {toolsAfterPage && permissions}
      {toolsAfterPage && lessonDesk}
      {toolsAfterPage && academicCalendar}
      {page === "concepts" && (
        <ConceptLibraryPanel accountId={accountId} cloudConflict={cloudConflict}
          askGeometry={prompt=>controller.openTutor("study",undefined,prompt)}
          initialFocus={controller.conceptFocus}
          data={data}
          onChange={controller.changeData}
          onToast={controller.showToast}
          onFocus={controller.focusPractice}
        />
      )}
      {page === "exams" && (
        <MockExamsPanel accountId={accountId}
          onDiagnostic={data.activePractice?.kind === "diagnostic" ? () => navigate("practice") : controller.openDiagnostic}
          historyIncomplete={controller.examHistoryLoading || Boolean(controller.examHistoryError)}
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
            setShowExamTask(true);
            navigate("plan");
          }}
        />
      )}
      {page === "methodology" && (
        <MethodologyPanel accountId={accountId} onAskTutor={controller.openTutor} onNavigate={navigate} />
      )}
      {accountRole === "student" && (page === "settings" || page === "plan" || page === "calendar") && (
        <StudentShortcuts page={page} navigate={navigate} />
      )}
      {accountId && accountRole === "instructor" && page === "instructor-question-bank" && (
        <QuestionQualityAlerts key={accountId} accountId={accountId} />
      )}
      {accountId && accountRole === "center" && page === "center-classrooms" && (
        <ResourceDesk accountId={accountId} role="center" />
      )}
      {accountId && ((accountRole === "student" && page === "bookmarks") ||
        (accountRole === "instructor" && page === "instructor-lessons")) && (
        <>
          <PersonalLibrary accountId={accountId} role={accountRole} />
          <ResourceDesk accountId={accountId} role={accountRole} />
        </>
      )}
      {accountId && ((accountRole === "student" && page === "student-assignments") ||
        (accountRole === "instructor" && page === "instructor-lessons")) && (
        <CourseStudio accountId={accountId} role={accountRole} />
      )}
      {accountId && canReviewHere && (
        <ReviewBoard key={accountId} accountId={accountId} deskRef={reviewDesk}
          ai={controller.workspaceExperience === "ai"} />
      )}
      </DynamicPage>
      {controller.workspaceExperience === "ai" && accountRole && page !== "dashboard" &&
        !data.activeExam && !(page === "practice" && controller.practice.questions) && (
          <PageAssistant key={page} page={page} role={accountRole} navigate={controller.openDestination} />
        )}
      </OverviewAI.Provider>
    </main>
  );
}
