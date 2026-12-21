"use client";
import { practiceDraft } from "@/lib/domain/practice-draft";
import { request as req } from "@/lib/client/api";
import type { Data, PracticeRecord, ReviewItem } from "@/lib/core";
import type { PublicQuestion } from "@/lib/questions";
import { useCallback, useEffect, useRef, useState } from "react";
import { startSetup, type PracticeSetup } from "./model";
import { recentPracticeExclusions } from "@/lib/domain/agent-practice";
import { DIAGNOSTIC_QUESTION_COUNT } from "@/lib/domain/diagnostic";
type Dependencies = {
  changeData: (update: (previous: Data) => Data) => void;
  showToast: (message: string, error?: boolean) => void;
  data: Data | null;
  studentId: string | null;
};
export function usePracticeSession({ changeData, showToast, data, studentId }: Dependencies) {
  const [practice, setPractice] = useState<PracticeSetup>(startSetup);
  const [elapsed, setElapsed] = useState(0);
  const [practiceBusy, setPracticeBusy] = useState(false);
  const [review, setReview] = useState<PracticeRecord | null>(null);
  const submitting = useRef(false);
  const opened = useRef(0);
  useEffect(() => {
    opened.current = Date.now();
  }, [practice.id, practice.index]);
  function withTime(p: PracticeSetup, seconds: number) {
    const id = p.questions?.[p.index]?.id;
    if (!id) return p.reflections;
    const old = p.reflections?.[id];
    return {...p.reflections, [id]:{...old,seconds:(old?.seconds ?? 0)+seconds}};
  }
  function timeOnQuestion() {
    return Math.max(0, Math.round((Date.now()-opened.current)/1000));
  }
  const goToQuestion = (index:number) => {
    const seconds = timeOnQuestion();
    setPractice(p=>p.index===index?p:{...p,reflections:withTime(p,seconds),index});
  };
  const account = useRef(studentId);
  const viewRevision = useRef(0);
  const accountGeneration = useRef(0);
  account.current = studentId;
  const resetPractice = useCallback(() => {
    viewRevision.current++;
    setPractice(startSetup());
    setReview(null);
  }, []);
  const clearPracticeAccount = useCallback(() => {
    account.current = null;
    accountGeneration.current++;
    resetPractice();
    setPracticeBusy(false);
  }, [resetPractice]);
  useEffect(() => {
    if (!practice.questions) return;
    const update = () =>
      setElapsed(Math.max(0, Math.floor((Date.now() - practice.start) / 1000)));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [practice.questions, practice.start]);
  useEffect(() => {
    if (!studentId || !practice.id || !practice.questions) return;
    const {questions, count, ...preferences} = practice;
    const activePractice = {...preferences,id:practice.id,guesses:practice.guesses??[],questionIds:questions.map(q=>q.id)};
    changeData(d=>d.practices.some(p=>p.id===activePractice.id) ? d : {...d,activePractice});
  }, [practice, studentId, changeData]);
  const loadPractice = async (setup: PracticeSetup) => {
    if (!studentId || practiceBusy) return;
    if (data?.activePractice && !confirm("Replace your unfinished practice session?")) return;
    const revision = viewRevision.current;
    const generation = accountGeneration.current;
    const isCurrentAccount = () =>
      account.current === studentId && generation === accountGeneration.current;
    setPracticeBusy(true);
    try {
      const id=crypto.randomUUID();
      const query = new URLSearchParams(setup.kind === "diagnostic" ? { view: "diagnostic" } : {
        sessionId:id,section: setup.section,
        category: setup.category,
        skill: setup.skill ?? "all",
        count: String(setup.count),
        difficulty: setup.difficulty,
        freshOnly: setup.freshOnly ? "1" : "0",
      });
      // Prefer unseen questions so mastery is confirmed by fresh work, not memorized answers.
      const recentlySeen = data ? recentPracticeExclusions(data, setup.category) : [];
      if (recentlySeen.length) query.set("exclude",recentlySeen.join(","));
      const result = await req<{ questions: PublicQuestion[] }>(
        `/api/questions?${query}`, "GET", undefined, {accountId:studentId,timeoutMs:15000},
      );
      if (!isCurrentAccount() || revision !== viewRevision.current) return;
      if (!result.questions.length)
        throw new Error(setup.freshOnly
          ? "Not enough fresh questions remain for this skill. Choose another skill or regular practice."
          : "No questions found for those filters.");
      if (setup.freshOnly && result.questions.length < setup.count)
        showToast("Only "+result.questions.length+" fresh questions remain for this selection.");
      setReview(null);
      setPractice({
        ...setup, id,guesses:[],
        questions: result.questions,
        answers: {},
        index: 0,
        start: Date.now(),
      });
      setElapsed(0);
    } catch (e) {
      if (isCurrentAccount() && revision === viewRevision.current)
        showToast((e as Error).message, true);
    } finally {
      if (isCurrentAccount()) setPracticeBusy(false);
    }
  };
  const resumePractice = async () => {
    const draft = data?.activePractice;
    if (!studentId || !draft || practiceBusy) return;
    const revision = viewRevision.current;
    const generation = accountGeneration.current;
    setPracticeBusy(true);
    try {
      const {questions,savedDraft} = await req<{questions:PublicQuestion[]; savedDraft:typeof draft}>("/api/questions?view=resume&id="+draft.id,
        "GET",undefined,{accountId:studentId,timeoutMs:15000});
      if (generation!==accountGeneration.current || revision!==viewRevision.current || account.current!==studentId) return;
      if(JSON.stringify(practiceDraft(draft))!==JSON.stringify(practiceDraft(savedDraft)) || questions.length!==draft.questionIds.length || questions.some((q,i)=>q.id!==draft.questionIds[i]))
        throw Error("Practice has changed. Reload before resuming.");
      setReview(null);
      setPractice({...draft,questions,count:questions.length});
    } catch(error) {
      if (generation===accountGeneration.current) showToast((error as Error).message,true);
    } finally {
      if (generation===accountGeneration.current) setPracticeBusy(false);
    }
  };
  const beginPractice = () => loadPractice(practice);
  const beginDiagnostic = () => loadPractice({
    ...startSetup(), kind: "diagnostic", section: "all", count: DIAGNOSTIC_QUESTION_COUNT,
  });
  const finishPractice = async () => {
    if (!studentId || !practice.questions || !practice.id || practiceBusy || submitting.current) return;
    const revision = viewRevision.current;
    const generation = accountGeneration.current;
    const isCurrentAccount = () =>
      account.current === studentId && generation === accountGeneration.current;
    const unanswered =
      practice.questions.length - Object.keys(practice.answers).length;
    if (practice.kind === "diagnostic" && unanswered > 0) {
      const next = practice.questions.findIndex((question) => practice.answers[question.id] === undefined);
      goToQuestion(next);
      showToast(`Answer all diagnostic questions before submitting. ${unanswered} left.`, true);
      return;
    }
    if (
      unanswered > 0 &&
      !confirm(`${unanswered} questions are unanswered. Submit anyway?`)
    )
      return;
    submitting.current = true;
    const submittedAt = Date.now();
    const reflections = withTime(practice,timeOnQuestion());
    setPracticeBusy(true);
    try {
      const response = await req<{
        correct: number;
        total: number;
        submittedAt?:number;review: ReviewItem[];
        categoryStats: Record<string, { correct: number; total: number }>;
      }>("/api/practice/grade", "POST", {
        sessionId:practice.id,
        answers: practice.questions.map((q) => ({
          id: q.id,
          answer: practice.answers[q.id] ?? -1,
          assisted: !!reflections?.[q.id]?.hint || !!practice.assisted?.includes(q.id),
          reviewRequested: reflections?.[q.id]?.revisit === true,
          guessed: practice.guesses?.includes(q.id) ?? false,
        })),
      }, {accountId:studentId,timeoutMs:20000});
      if (!isCurrentAccount()) return;
      const categories = [
        ...new Set(practice.questions.map((q) => q.category)),
      ];
      const sections = [...new Set(practice.questions.map((q) => q.section))];
      const session: PracticeRecord = {
        ...(practice.kind ? { kind: practice.kind } : {}),
        id: practice.id,
        date: new Date(response.submittedAt??submittedAt).toISOString(),
        section: sections.length === 1 ? sections[0] : "all",
        category: categories.length === 1 ? categories[0] : "Mixed",
        correct: response.correct,
        total: response.total,
        seconds: Math.max(0, Math.floor(((response.submittedAt??submittedAt) - practice.start) / 1000)),
        categoryStats: response.categoryStats,
        answers: practice.answers,
        questionIds: practice.questions.map((q) => q.id),
        review: response.review,
        reflections,
      };
      changeData((d) => d.practices.some(p=>p.id===session.id) ? d : ({
        ...d, activePractice:d.activePractice?.id===session.id ? undefined : d.activePractice,
        practices: [session, ...d.practices],
      }));
      if (revision === viewRevision.current) {
        setReview(session);
        setPractice(startSetup());
      }
      showToast(
        `${response.correct} out of ${response.total} correct. Account save pending.`,
      );
    } catch (e) {
      if (isCurrentAccount()) showToast((e as Error).message, true);
    } finally {
      submitting.current = false;
      if (isCurrentAccount()) setPracticeBusy(false);
    }
  };
  return {
    resumePractice,
    goToQuestion,
    practice,
    setPractice,
    elapsed,
    practiceBusy,
    review,
    setReview,
    beginPractice,
    beginDiagnostic,
    finishPractice,
    resetPractice,
    clearPracticeAccount,
  };
}
