"use client";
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
  const account = useRef(studentId);
  const viewRevision = useRef(0);
  const accountGeneration = useRef(0);
  account.current = studentId;
  const resetPractice = useCallback(() => {
    viewRevision.current++;
    setPractice(startSetup());
    setReview(null);
  }, []);
  function clearPracticeAccount() {
    account.current = null;
    accountGeneration.current++;
    resetPractice();
    setPracticeBusy(false);
  }
  useEffect(() => {
    if (!practice.questions) return;
    const update = () =>
      setElapsed(Math.max(0, Math.floor((Date.now() - practice.start) / 1000)));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [practice.questions, practice.start]);
  const loadPractice = async (setup: PracticeSetup) => {
    if (!studentId || practiceBusy) return;
    const revision = viewRevision.current;
    const generation = accountGeneration.current;
    const isCurrentAccount = () =>
      account.current === studentId && generation === accountGeneration.current;
    setPracticeBusy(true);
    try {
      const query = new URLSearchParams(setup.kind === "diagnostic" ? { view: "diagnostic" } : {
        section: setup.section,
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
        `/api/questions?${query}`,
      );
      if (!isCurrentAccount() || revision !== viewRevision.current) return;
      if (!result.questions.length || (setup.freshOnly && result.questions.length < setup.count))
        throw new Error(setup.freshOnly
          ? "Not enough fresh questions remain for this skill. Choose another skill or regular practice."
          : "No questions found for those filters.");
      setReview(null);
      setPractice({
        ...setup,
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
  const beginPractice = () => loadPractice(practice);
  const beginDiagnostic = () => loadPractice({
    ...startSetup(), kind: "diagnostic", section: "all", count: DIAGNOSTIC_QUESTION_COUNT,
  });
  const finishPractice = async () => {
    if (!studentId || !practice.questions || practiceBusy) return;
    const revision = viewRevision.current;
    const generation = accountGeneration.current;
    const isCurrentAccount = () =>
      account.current === studentId && generation === accountGeneration.current;
    const unanswered =
      practice.questions.length - Object.keys(practice.answers).length;
    if (practice.kind === "diagnostic" && unanswered > 0) {
      const next = practice.questions.findIndex((question) => practice.answers[question.id] === undefined);
      setPractice((current) => ({ ...current, index: next }));
      showToast(`Answer all diagnostic questions before submitting. ${unanswered} left.`, true);
      return;
    }
    if (
      unanswered > 0 &&
      !confirm(`${unanswered} questions are unanswered. Submit anyway?`)
    )
      return;
    const submittedAt = Date.now();
    setPracticeBusy(true);
    try {
      const response = await req<{
        correct: number;
        total: number;
        review: ReviewItem[];
        categoryStats: Record<string, { correct: number; total: number }>;
      }>("/api/practice/grade", "POST", {
        answers: practice.questions.map((q) => ({
          id: q.id,
          answer: practice.answers[q.id] ?? -1,
        })),
      });
      if (!isCurrentAccount()) return;
      const categories = [
        ...new Set(practice.questions.map((q) => q.category)),
      ];
      const sections = [...new Set(practice.questions.map((q) => q.section))];
      const session: PracticeRecord = {
        ...(practice.kind ? { kind: practice.kind } : {}),
        id: crypto.randomUUID(),
        date: new Date(submittedAt).toISOString(),
        section: sections.length === 1 ? sections[0] : "all",
        category: categories.length === 1 ? categories[0] : "Mixed",
        correct: response.correct,
        total: response.total,
        seconds: Math.max(0, Math.floor((submittedAt - practice.start) / 1000)),
        categoryStats: response.categoryStats,
        answers: practice.answers,
        questionIds: practice.questions.map((q) => q.id),
        review: response.review,
      };
      changeData((d) => ({ ...d, practices: [session, ...d.practices] }));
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
      if (isCurrentAccount()) setPracticeBusy(false);
    }
  };
  return {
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
