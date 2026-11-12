"use client";
import { isRW, startSetup, type Page } from "@/features/studio/model";
import { dateToday } from "@/lib/client/format";
import { toggleBookmark, setTaskCompletion } from "@/lib/domain/study";
import type { MistakeReason } from "@/lib/domain/mistakes";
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
import type { ExtraExam, ExtraSection } from "@/lib/domain/extra-exam-practice";
import type { ExamWorkspace } from "./navigation";
import type { AccountRole, ExamTrack } from "@/lib/roles";
export function useStudioController() {
  const [tutorQuestion, setTutorQuestion] = useState<string | null>(null);
  const [agentFocus, setAgentFocus] = useState<{questionId: string; version: number} | null>(null);
  const [tutorContext, setTutorContext] = useState<
    "study" | "studio" | "methodology"
  >("study");

  const [page, setPage] = useState<Page>("choose-exam");
  const [activeTrack,setActiveTrack]=useState<ExamWorkspace|null>(null);
  const [extraExamFocus,setExtraExamFocus]=useState<{exam:ExtraExam;section:ExtraSection;version:number}|null>(null);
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
    accountRole,
    preferredExam,
    examChoiceBusy,
    saveExamPreference,
    completeOnboarding,
    data,
    setData,
    authMode,
    setAuthMode,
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
    changeData,
    initLocal,
    signin,
    logout,
    updateProfile,
    loadBackup,
  } = useWorkspace({
    showToast,
    onDashboard: (role: AccountRole | null, exam: ExamTrack | null) => {
      if (role === "admin" || role === "instructor") {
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
      setPage("choose-exam");
    },
  });
  useEffect(()=>{
    // Administrators keep their restricted overview, never the learner exam selector.
    if(accountRole==="admin"&&page==="choose-exam")setPage("dashboard");
  },[accountRole,page]);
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
  const navigate = (to: Page, preserveExamDrillFocus=false) => {
    if(to==="choose-exam"||to==="est-i"||to==="act") {
      showToast("SAT Studio currently supports the SAT workspace only.",true);
      return;
    }
    if(accountRole==="instructor" && !["dashboard","classrooms","settings"].includes(to)) {
      showToast("This is part of the private student SAT workspace.",true);
      return;
    }
    if(accountRole!=="admin" && to==="admin-users") {
      showToast("Administrator access required.",true);
      return;
    }
    if(accountRole==="admin" && to!=="dashboard" && to!=="admin-users" && to!=="settings") {
      showToast("This page belongs to the student or instructor workspace.",true);
      return;
    }
    if(to==="choose-exam") {
      setActiveTrack(null);
      setExtraExamFocus(null);
    } else if(to==="est-i"||to==="act") {
      setActiveTrack(to);
      if(!preserveExamDrillFocus)setExtraExamFocus(null);
    } else if(!["classrooms","settings"].includes(to)) {
      setActiveTrack("sat");
      setExtraExamFocus(null);
    }
    setPage(to);
    setMobileOpen(false);
    if (to !== "practice") {
      setPractice(startSetup());
      setReview(null);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const selectExamTrack=(exam:ExamWorkspace)=>{
    navigate(exam==="sat"?"dashboard":exam);
    if (mode === "cloud" && accountRole === "student")
      void saveExamPreference(exam);
  };
  const openExtraExam=(exam:ExtraExam,section:ExtraSection)=>{
    setExtraExamFocus(prev=>({exam,section,version:(prev?.version??0)+1}));
    // The agent recommendation opens the matching exam's own drill tab.
    // Legacy practice records and cloud data remain in their original keys.
    navigate(exam,true);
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
  const focusPractice = (cat: string, count = 8, freshOnly = false) => {
    setPractice({
      ...startSetup(),
      section: isRW(cat)
        ? "rw"
        : MATH_CATEGORIES.some((c) => c === cat)
          ? "math"
          : "all",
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
      const next = toggleBookmark(data, question);
      changeData(() => next);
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
    selectExamTrack,
    extraExamFocus,
    openExtraExam,
    openAgentForMistake,
    agentFocus,
    openTutor,
    tutorContext,
    saveBookmark,
    tagMistake,
    mode,
    data,
    preferredExam,
    examChoiceBusy,
    completeOnboarding,
    authMode,
    setAuthMode,
    signin,
    authInput,
    setAuthInput,
    authBusy,
    cloudEnabled,
    initLocal,
    toastMessage,
    mobileOpen,
    setMobileOpen,
    page,
    navigate,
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
    profileName,
    setProfileName,
    profileTarget,
    setProfileTarget,
    loadBackup,
  };
}
export type StudioViewProps = ReturnType<typeof useStudioController> & {
  data: Data;
};
