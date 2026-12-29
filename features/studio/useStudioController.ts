"use client";
import { useExamHistory } from "@/features/exams/useExamHistory";
import { practiceSetupFor, type Page } from "@/features/studio/model";
import { dateToday } from "@/lib/client/format";
import { toggleBookmark, setTaskCompletion } from "@/lib/domain/study";
import type { MistakeReason } from "@/lib/domain/mistakes";
import { CONCEPT_LESSONS } from "@/lib/domain/concepts";
import type { Data, PracticeRecord, TestRecord, ReviewItem } from "@/lib/core";
import {
  RW_CATEGORIES,
  nextRecommendation,
  progressTests,
  sumScore,
  totalsByCategory,
  validScore,
  weakestArea,
} from "@/lib/core";
import type { FormEvent } from "react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { silenceOtherPlayers } from "@/lib/client/focus-sound";
import { usePracticeSession } from "./usePracticeSession";
import { useWorkspace } from "./useWorkspace";
import { mayOpenPage, workspacePageFromUrl } from "./navigation";
import type { ClassroomSection } from "@/features/classrooms/types";
export function useStudioController(onSignedOut: () => void) {
  const [tutorDraft,setTutorDraft]=useState("");
  const [tutorQuestion, setTutorQuestion] = useState<string | null>(null);
  const [agentFocus, setAgentFocus] = useState<{questionId: string; version: number} | null>(null);
  const [conceptFocus,setConceptFocus]=useState<{lessonId:string;version:number}|null>(null);
  const [tutorContext, setTutorContext] = useState<
    "study" | "studio" | "methodology"
  >("study");

  const [page, setPage] = useState<Page>("dashboard");
  const [classroomsVisit, setClassroomsVisit] = useState(0);
  const currentPage = useRef<Page>("dashboard");
  const [classroomFocus,setClassroomFocus]=useState<{
    roomId:string;assignmentId?:string;section?:ClassroomSection;version:number;
  }|null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  // Restore focus only for explicit dismissal. Navigation focuses the new page,
  // and switching to a desktop layout has its own breakpoint handling.
  const returnToMenu = useRef(false);
  function dismissMobileMenu() {
    returnToMenu.current = true;
    setMobileOpen(false);
  }
  useLayoutEffect(() => {
    if (mobileOpen || !returnToMenu.current) return;
    returnToMenu.current = false;
    document.getElementById("workspace-mobile-toggle")?.focus({preventScroll: true});
  }, [mobileOpen]);
  const [toastMessage, setToastMessage] = useState<{
    message: string;
    error: boolean;
  } | null>(null);

  const [historyFilter, setHistoryFilter] = useState<
    "all" | "tests" | "practice"
  >("all");
  const [testInput, setTestInput] = useState({
    date: dateToday(),
    rw: "",
    math: "",
    source: "Bluebook practice",
    notes: "",
    mistakes: Object.fromEntries(RW_CATEGORIES.map((c) => [c, "0"])) as Record<
      string,
      string
    >,
  });
  const [taskText, setTaskText] = useState("");
  const [taskCategory, setTaskCategory] = useState<string>("General");

  const toastRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((message: string, error = false) => {
    setToastMessage({ message, error });
    if (toastRef.current) clearTimeout(toastRef.current);
    toastRef.current = setTimeout(() => setToastMessage(null), 4200);
  }, []);
  const {
    mode,
    retrySessionLoad,
    googleEnabled, googleLinked, emailVerified, accountSetup, advanceAccountSetup, sessionExpired,
    cloudEnabled,
    storageProvider,
    emailDelivery,
    accountRole,
    accountId,
    accountName,
    workspaceExperience,
    workspaceExperienceBusy,
    workspaceExperienceError,
    setWorkspaceExperience,
    isPracticeSaved,
    data: workspaceData,
    setData,
    authMode,
    setAuthMode,
    onboardingRole,
    setOnboardingRole,
    authInput,
    setAuthInput,
    authBusy,
    saving,
    cloudSaveError,
    retryCloudSave,
    cloudConflict,
    cloudRecoveryBusy,
    recoverLatestCloud,
    profileName,
    setProfileName,
    profileTarget,
    setProfileTarget,
    profileBusy,
    profileError,
    profileConflict,
    refreshProfile,
    historyRevision,
    changeData,
    signin,
    logout: logoutWorkspace,
    logoutBusy,
    updateProfile,
    loadBackup,
    restoreBusy,
    restoreDailyBackup,
  } = useWorkspace({
    showToast,
    onAccountReady: role => {
      const view = workspacePageFromUrl(new URLSearchParams(window.location.search), role);
      currentPage.current = view;
      setPage(view);
    },
    onLogout: () => {
      clearPracticeAccount();
      setPage("dashboard");
      currentPage.current = "dashboard";
      setClassroomFocus(null);
      setTutorQuestion(null);
      setAgentFocus(null);
      setConceptFocus(null);
      setMobileOpen(false);
      const url = new URL(window.location.href);
      window.history.replaceState(null, "", url.pathname);
      onSignedOut();
    },
  });
  useEffect(()=>{
    setTutorDraft("");
    setTutorQuestion(null);
    setTutorContext("study");
    setAgentFocus(null);
    setClassroomFocus(null);
    setConceptFocus(null);
    setTaskText("");
    setTaskCategory("General");
    setHistoryFilter("all");
    setTestInput({date:dateToday(),rw:"",math:"",source:"Bluebook practice",notes:"",
      mistakes:Object.fromEntries(RW_CATEGORIES.map(c=>[c,"0"]))});
    setToastMessage(null);
  },[accountId,accountRole,sessionExpired]);
  const examActive = Boolean(workspaceData?.activeExam || (page === "exams" && accountRole === "student"));
  useEffect(() => {
    if (examActive || sessionExpired || logoutBusy) silenceOtherPlayers();
  }, [examActive, sessionExpired, logoutBusy]);
  const history = useExamHistory(accountId, !sessionExpired && mode === "cloud" && accountRole === "student", workspaceData?.mockExams, historyRevision);
  const data = useMemo(() => workspaceData && history.records.length
    ? { ...workspaceData, mockExams: history.records } : workspaceData,
  [workspaceData, history.records]);
  const {
    offlinePractice,
    practice,
    setPractice,
    elapsed,
    practiceBusy,
    review,
    setReview,
    goToQuestion,
    resumePractice,
    beginPractice,
    beginDiagnostic,
    finishPractice,
    resetPractice,
    clearPracticeAccount,
  } = usePracticeSession({
    changeData, showToast, data,
    saving, isPracticeSaved,
    syncBlocked: Boolean(cloudConflict || restoreBusy || sessionExpired || logoutBusy),
    studentId: !sessionExpired && accountRole === "student" ? accountId : null,
  });
  useEffect(() => {
    if (sessionExpired) clearPracticeAccount();
  }, [sessionExpired, clearPracticeAccount]);

  useEffect(() => {
    if (mode !== "cloud" || !accountRole) return;
    const role = accountRole;
    function restoreView() {
      const url = new URL(window.location.href);
      const next = workspacePageFromUrl(url.searchParams, role);
      if (url.searchParams.has("view") && url.searchParams.get("view") !== next) {
        url.searchParams.set("view", next);
        window.history.replaceState(null, "", url);
      }
      const changed = currentPage.current !== next;
      currentPage.current = next;
      setPage(next);
      return changed;
    }
    function onPopState() {
      if (!restoreView()) return;
      setClassroomFocus(null);
      setMobileOpen(false);
      resetPractice();
    }
    restoreView();
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [accountRole, mode, resetPractice]);

  const visiblePage = mayOpenPage(accountRole, page) ? page : "dashboard";
  const logout = async () => {
    if (practiceBusy) {
      showToast("Wait for the practice request to finish before signing out.", true);
      return;
    }
    return logoutWorkspace();
  };
  const records = data?.tests;
  const tests = useMemo(() => (records ? progressTests(records) : []), [records]);
  const current = tests.at(-1),
    previous = tests.at(-2);
  const total = current ? sumScore(current) : null;
  const gap = data && total !== null ? Math.max(0, data.target - total) : null;
  const change =
    current && previous ? sumScore(current) - sumScore(previous) : null;
  const totals = useMemo(() => (data ? totalsByCategory(data) : null), [data]);
  const weakest = useMemo(() => (data ? weakestArea(data) : null), [data]);
  const recommendation = useMemo(
    () => (data ? nextRecommendation(data) : null),
    [data],
  );
  const completed = data?.tasks.filter((t) => t.done).length ?? 0;
  const navigate = (to: Page) => {
    if(!mayOpenPage(accountRole,to)){
      showToast("This screen is not available to your account role.",true);
      return;
    }
    const url = new URL(window.location.href);
    if (to !== visiblePage) {
      url.searchParams.delete("entry");
      url.searchParams.set("view", to);
      url.hash = "";
      window.history.pushState(null, "", url);
    }
    currentPage.current = to;
    setPage(to);
    setClassroomFocus(null);
    if(to === "classrooms") setClassroomsVisit(value => value + 1);
    setMobileOpen(false);
    if (to !== "practice") resetPractice();
    window.scrollTo({ top: 0 });
  };

  // Focus after the drawer releases its inert background, before the next
  // interaction. A deferred animation frame can steal focus from a search field.
  const focusOrigin = useRef<Element | null>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  useLayoutEffect(() => {
    if (focusRequest && (document.activeElement === focusOrigin.current || document.activeElement === document.body)) {
      document.getElementById("workspace-main-content")?.focus({ preventScroll: true });
    }
  }, [focusRequest]);
  const openDestination = (destination: Page) => {
    focusOrigin.current = document.activeElement;
    navigate(destination);
    setFocusRequest((request) => request + 1);
  };

  /** Only account-authorized classrooms can be opened; API checks membership. */
  const openClassroom=(roomId:string,assignmentId?:string,section?:ClassroomSection)=>{
    if(accountRole!=="student"&&accountRole!=="instructor")return;
    if(!/^[a-f0-9-]{36}$/i.test(roomId))return;
    navigate("classrooms");
    setClassroomFocus({roomId,assignmentId,section,version:Date.now()});
  };
  const saveTest = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const rw = Number(testInput.rw),
      math = Number(testInput.math);
    if (!validScore(rw) || !validScore(math)) {
      showToast("Section scores must be 200–800 in 10-point increments.", true);
      return;
    }
    if (
      testInput.date > dateToday() ||
      !/^\d{4}-\d{2}-\d{2}$/.test(testInput.date)
    ) {
      showToast("Choose a valid test date that is not in the future.", true);
      return;
    }
    const mistakes: Record<string, number> = {};
    for (const cat of RW_CATEGORIES) {
      const n = Number(testInput.mistakes[cat]);
      if (!Number.isInteger(n) || n < 0 || n > 27) {
        showToast("Each mistake count must be between 0 and 27.", true);
        return;
      }
      mistakes[cat] = n;
    }
    const record: TestRecord = {
      id: crypto.randomUUID(),
      date: testInput.date,
      rw,
      math,
      source: testInput.source.slice(0, 80),
      notes: testInput.notes.slice(0, 500),
      mistakes,
    };
    changeData((d) => ({ ...d, tests: [...d.tests, record] }));
    setTestInput({
      date: dateToday(),
      rw: "",
      math: "",
      source: "Bluebook practice",
      notes: "",
      mistakes: Object.fromEntries(RW_CATEGORIES.map((c) => [c, "0"])),
    });
    navigate("history");
    showToast("Score added to your history. Account save pending.");
  };
  const deleteTest = (id: string) => {
    if (!confirm("Delete this test result? This cannot be undone.")) return;
    changeData((d) => ({ ...d, tests: d.tests.filter((t) => t.id !== id) }));
    showToast("Test removed from this view. Account save pending.");
  };
  const addTask = (title: string, category = "General") => {
    const value = title.trim();
    if (value.length < 3) {
      showToast("Enter a task with at least 3 characters.", true);
      return;
    }
    if (value.length > 120) {
      showToast("Task title is too long.", true);
      return;
    }
    changeData((d) => ({
      ...d,
      tasks: [
        {
          id: crypto.randomUUID(),
          title: value,
          category,
          done: false,
          createdAt: new Date().toISOString(),
        },
        ...d.tasks,
      ],
    }));
    showToast("Task added to your study plan. Account save pending.");
  };
  const toggleTask = (id: string, done: boolean) =>
    changeData((d) => ({
      ...d,
      tasks: d.tasks.map((t) => (t.id === id ? setTaskCompletion(t, done) : t)),
    }));
  const deleteTask = (id: string) =>
    changeData((d) => ({ ...d, tasks: d.tasks.filter((t) => t.id !== id) }));

  const openReview = (record: PracticeRecord) => {
    if (record.review?.length) {
      resetPractice();
      navigate("practice");
      setReview(record);
    } else
      showToast(
        "This session was imported without detailed answer review.",
        true,
      );
  };
  const focusPractice = (...args: Parameters<typeof practiceSetupFor>) => {
    setPractice(practiceSetupFor(...args));
    setReview(null);
    navigate("practice");
  };

  const openDiagnostic = () => {
    navigate("practice");
    void beginDiagnostic();
  };

  const openTutor = (
    context: "study" | "studio" | "methodology" = "study",
    questionId?: string,
    draft="",
  ) => {
    setTutorDraft(draft);
    setTutorContext(context);
    setTutorQuestion(questionId ?? null);
    navigate("tutor");
  };
  const openLessonForMistake=(lessonId:string)=>{
    if(!CONCEPT_LESSONS.some(lesson=>lesson.id===lessonId)){
      showToast("A matching lesson is unavailable.",true);
      return;
    }
    setConceptFocus(previous=>({
      lessonId,version:(previous?.version??0)+1,
    }));
    navigate("concepts");
  };
  const openAgentForMistake = (questionId: string) => {
    if (!/^[a-zA-Z0-9_-]{1,120}$/.test(questionId)) {
      showToast("That reviewed question cannot be opened in the AI agent.", true);
      return;
    }
    setAgentFocus(previous => ({
      questionId, version:(previous?.version ?? 0) + 1,
    }));
    navigate("agent");
  };
  const tagMistake = (questionId: string, reason: MistakeReason) => {
    if (!data || ["__proto__","constructor","prototype"].includes(questionId) || !/^[\w-]{1,120}$/.test(questionId)) return;
    if (!["unknown","concept","evidence","calculation","timing","careless"].includes(reason)) return;
    if (!data.mistakeReasons?.[questionId] && Object.keys(data.mistakeReasons ?? {}).length >= 500) {
      showToast("Your reflection notebook is full. Export a backup before removing older tags.",true);
      return;
    }
    changeData(d=>({...d,mistakeReasons:{...(d.mistakeReasons ?? {}),[questionId]:reason}}));
  };
  const saveBookmark = (question: ReviewItem) => {
    if (!data) return;
    const alreadySaved = data.bookmarks?.some(
      (bookmark) => bookmark.question.id === question.id,
    );
    try {
      // Work on the bounded workspace; archived review data is read-only.
      toggleBookmark(data, question); // Validate before scheduling the updater.
      changeData(previous => toggleBookmark(previous, question));
      showToast(
        alreadySaved
          ? "Question removed from this view. Account save pending."
          : "Question added to Saved Questions. Account save pending.",
      );
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Unable to save question.",
        true,
      );
    }
  };
  return {
    activeTrack: accountRole === "student" ? "sat" as const : null,
    openAgentForMistake,
    agentFocus,
    openLessonForMistake,
    conceptFocus,
    openTutor,
    tutorContext,
    saveBookmark,
    tagMistake,
    mode,
    retrySessionLoad,
    googleEnabled, googleLinked, emailVerified, accountSetup, advanceAccountSetup, sessionExpired,
    data,
    examHistoryLoading: history.loading,
    examHistoryError: history.error,
    retryExamHistory: history.retry,
    authMode,
    setAuthMode,
    onboardingRole,
    setOnboardingRole,
    signin,
    authInput,
    setAuthInput,
    authBusy,
    cloudEnabled,
    storageProvider,
    emailDelivery,
    toastMessage,
    mobileOpen,
    setMobileOpen,
    dismissMobileMenu,
    page: visiblePage,
    navigate,
    openDestination,
    classroomsVisit,
    classroomFocus,
    openClassroom,
    total,
    gap,
    accountRole,
    accountId,
    accountName,
    workspaceExperience,
    workspaceExperienceBusy,
    workspaceExperienceError,
    setWorkspaceExperience,
    logout,
    logoutBusy,
    saving,
    cloudSaveError,
    retryCloudSave,
    cloudConflict,
    cloudRecoveryBusy,
    recoverLatestCloud,
    change,
    current,
    tests,
    totals,
    weakest,
    recommendation,
    focusPractice,
    completed,
    saveTest,
    testInput,
    setTestInput,
    setHistoryFilter,
    historyFilter,
    deleteTest,
    openReview,
    addTask,
    setPractice,
    taskText,
    taskCategory,
    setTaskText,
    setTaskCategory,
    toggleTask,
    deleteTask,
    review,
    setReview,
    offlinePractice,
    practice,
    elapsed,
    practiceBusy,
    finishPractice,
    goToQuestion,
    resumePractice,
    beginPractice,
    openDiagnostic,
    showToast,
    changeData,
    setTutorQuestion,
    tutorQuestion,tutorDraft,
    updateProfile,
    profileBusy,
    profileError,
    profileConflict,
    refreshProfile,
    profileName,
    setProfileName,
    profileTarget,
    setProfileTarget,
    loadBackup,
    restoreBusy,
    restoreDailyBackup,
  };
}
export type StudioViewProps = ReturnType<typeof useStudioController> & {
  data: Data;
};
