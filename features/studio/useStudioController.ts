"use client";
import { useExamHistory } from "@/features/exams/useExamHistory";
import { isBillingOrderId } from "@/lib/domain/billing";
import { isRW, startSetup, type Page, type PracticeSetup } from "@/features/studio/model";
import { dateToday } from "@/lib/client/format";
import { toggleBookmark, setTaskCompletion } from "@/lib/domain/study";
import type { MistakeReason } from "@/lib/domain/mistakes";
import { CONCEPT_LESSONS } from "@/lib/domain/concepts";
import type { Data, PracticeRecord, TestRecord, ReviewItem } from "@/lib/core";
import {
  MATH_CATEGORIES,
  RW_CATEGORIES,
  nextRecommendation,
  progressTests,
  sumScore,
  totalsByCategory,
  validScore,
  weakestArea,
} from "@/lib/core";
import type { FormEvent } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePracticeSession } from "./usePracticeSession";
import { useWorkspace } from "./useWorkspace";
import { mayOpenPage, type ExamWorkspace } from "./navigation";
import type { ClassroomSection } from "@/features/classrooms/types";
import type { AccountRole } from "@/lib/roles";
export function useStudioController() {
  const [tutorQuestion, setTutorQuestion] = useState<string | null>(null);
  const [agentFocus, setAgentFocus] = useState<{questionId: string; version: number} | null>(null);
  const [conceptFocus,setConceptFocus]=useState<{lessonId:string;version:number}|null>(null);
  const [tutorContext, setTutorContext] = useState<
    "study" | "studio" | "methodology"
  >("study");

  const [page, setPage] = useState<Page>("dashboard");
  const [classroomsVisit, setClassroomsVisit] = useState(0);
  const [classroomFocus,setClassroomFocus]=useState<{
    roomId:string;assignmentId?:string;section?:ClassroomSection;version:number;
  }|null>(null);
  const [activeTrack,setActiveTrack]=useState<ExamWorkspace|null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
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
    cloudEnabled,
    storageProvider,
    emailDelivery,
    accountRole,
    accountId,
    accountName,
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
    logout,
    updateProfile,
    loadBackup,
    restoreBusy,
    restoreDailyBackup,
  } = useWorkspace({
    showToast,
    onDashboard: (role: AccountRole | null) => {
      if (role === "admin" || role === "instructor" || role === "parent" || role === "center") {
        setActiveTrack(null);
        setPage("dashboard");
      } else {
        // Three-dashboard release focuses on SAT; historic exam data is retained.
        setActiveTrack("sat");
        setPage("dashboard");
      }
    },
    onLogout: () => {
      setReview(null);
      setPractice(startSetup());
      setActiveTrack(null);
      setPage("dashboard");
      setClassroomFocus(null);
    },
  });
  const history = useExamHistory(accountId, mode === "cloud" && accountRole === "student", workspaceData?.mockExams, historyRevision);
  const handledBillingReturn = useRef("");
  useEffect(() => {
    if (mode !== "cloud" || !accountId || (accountRole !== "student" && accountRole !== "parent")) return;
    const orderId = new URL(window.location.href).searchParams.get("billingOrder");
    if (!isBillingOrderId(orderId) || handledBillingReturn.current === `${accountId}:${orderId}`) return;
    handledBillingReturn.current = `${accountId}:${orderId}`;
    setPage("billing");
    setMobileOpen(false);
    // Only our persisted order is read. Provider redirect flags never grant access.
  }, [accountId, accountRole, mode]);
  const data = useMemo(() => workspaceData && history.records.length
    ? { ...workspaceData, mockExams: history.records } : workspaceData,
  [workspaceData, history.records]);
  const {
    practice,
    setPractice,
    elapsed,
    practiceBusy,
    review,
    setReview,
    beginPractice,
    finishPractice,
  } = usePracticeSession({ changeData, showToast, data });

  const tests = useMemo(() => (data ? progressTests(data.tests) : []), [data]);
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
    if(!["classrooms","settings","admin-users","help"].includes(to)){
      setActiveTrack("sat");
    }
    setPage(to);
    setClassroomFocus(null);
    if(to === "classrooms") setClassroomsVisit(value => value + 1);
    setMobileOpen(false);
    if (to !== "practice") {
      setPractice(startSetup());
      setReview(null);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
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
    showToast("Practice test added to your history.");
  };
  const deleteTest = (id: string) => {
    if (!confirm("Delete this test result? This cannot be undone.")) return;
    changeData((d) => ({ ...d, tests: d.tests.filter((t) => t.id !== id) }));
    showToast("Test removed.");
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
    showToast("Task added to your study plan.");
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
      setReview(record);
      setPractice(startSetup());
      navigate("practice");
      setReview(record);
    } else
      showToast(
        "This session was imported without detailed answer review.",
        true,
      );
  };
  const focusPractice = (
    cat: string,
    count = 8,
    freshOnly = false,
    filters?: Pick<PracticeSetup, "section" | "difficulty">,
  ) => {
    const section = isRW(cat) ? "rw" : MATH_CATEGORIES.some((c) => c === cat) ? "math" : "all";
    setPractice({
      ...startSetup(),
      section: filters?.section ?? section,
      difficulty: filters?.difficulty ?? "all",
      category: [...RW_CATEGORIES,...MATH_CATEGORIES].includes(cat as never) ? cat : "all",
      count: count === 5 ? 5 : 8,
      freshOnly,
    });
    setReview(null);
    navigate("practice");
  };

  const openTutor = (
    context: "study" | "studio" | "methodology" = "study",
    questionId?: string,
  ) => {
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
          ? "Question removed from saved questions."
          : "Question saved. Open Saved Questions to organize your review lists.",
      );
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Unable to save question.",
        true,
      );
    }
  };
  return {
    activeTrack,
    openAgentForMistake,
    agentFocus,
    openLessonForMistake,
    conceptFocus,
    openTutor,
    tutorContext,
    saveBookmark,
    tagMistake,
    mode,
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
    page,
    navigate,
    classroomsVisit,
    classroomFocus,
    openClassroom,
    total,
    gap,
    accountRole,
    accountId,
    accountName,
    logout,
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
    practice,
    elapsed,
    practiceBusy,
    finishPractice,
    beginPractice,
    showToast,
    changeData,
    setTutorQuestion,
    tutorQuestion,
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
