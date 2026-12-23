"use client";
import { useTabDraft } from "@/features/studio/useTabDraft";
import { useLayoutEffect } from "react";
import { useCommittedCallback } from "@/lib/client/useCommittedCallback";
import type { AssignmentKind, Difficulty } from "@/lib/academy";
import { confirmedClassroomAnswerSave, type ClassroomAnswer, type ClassroomAnswerDraft } from "@/lib/domain/classroom-answer-drafts";
import { request } from "@/lib/client/api";
import { requestClassroomEnrollment } from "@/lib/client/classroom-join";
import {
  classroomSubmissionWindowClosed, classroomSubmitRetryDelay,
} from "@/lib/domain/classroom-attempt-timing";
import type { Data, ReviewItem } from "@/lib/core";
import type { AccountRole } from "@/lib/roles";
import type { Dispatch, FormEvent, SetStateAction } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ClassroomSection,
  ActivitySummary,
  Attempt,
  RoomDetail,
  RoomSummary,
  StudentSubmission,
} from "./types";
export type BankSelection = {
  bankQuestionIds: string[];
  setBankQuestionIds: Dispatch<SetStateAction<string[]>>;
};
export function toggleBankSelection(selection: BankSelection, id: string) {
  selection.setBankQuestionIds(current => current.includes(id)
    ? current.filter(item => item !== id)
    : current.length < 40 ? [...current, id] : current);
}
export type ClassroomsProps = BankSelection & {
  onSelectRoom: (id: string) => void;
  mode: string;
  classroomFocus?:{roomId:string;assignmentId?:string;section?:ClassroomSection;version:number}|null;
  accountRole: AccountRole | null;
  accountId: string | null;
  data: Data;
  onRecord: (record: {
    review: ReviewItem[];
    correct: number;
    total: number;
    seconds: number;
    assignmentTitle: string;
  }) => void;
  onToast: (text: string, error?: boolean) => void;
};
export function useClassroomsController({
  mode,
  accountRole,
  accountId,
  bankQuestionIds, setBankQuestionIds, onSelectRoom,
  onRecord,
  onToast,
}: ClassroomsProps) {
  const api = useCallback(<T,>(
    url: string, method?: string, payload?: unknown, options?: { timeoutMs?: number },
  ) => request<T>(url, method, payload, { ...options, accountId: accountId ?? undefined }), [accountId]);
  const [rooms, setRooms] = useState<RoomSummary[]>([]),
    [room, setRoom] = useState<RoomDetail | null>(null),
    [busy, setBusy] = useState(false),
    [listLoading, setListLoading] = useState(mode === "cloud"),
    [listError, setListError] = useState(""),
    [membershipBusyId, setMembershipBusyId] = useState<string | null>(null),
    [individual,setIndividual] = useState(false),
    [newName, setNewName] = useState(""),
    [newDescription, setNewDescription] = useState(""),
    [code, setCode] = useState(""),
    [activity, setActivity] = useState<Attempt | null>(null),
    [responses, setResponses] = useState<ClassroomAnswerDraft>({}),
    [answerSaveError, setAnswerSaveError] = useState(""),
    [answerSavesPending, setAnswerSavesPending] = useState(0),
    [timedSubmitError,setTimedSubmitError] = useState(""),
    [timedRetry,setTimedRetry] = useState({attempts:0,retryAt:0}),
    [now, setNow] = useState(Date.now()),
    [review, setReview] = useState<StudentSubmission | null>(null),
    [leaderboardOptIn, setLeaderboardOptIn] = useState(false),
    [alias, setAlias] = useState("Learner");
  const responseDraft = useRef<ClassroomAnswerDraft>({});
  const answerSaveQueue = useRef<Promise<unknown>>(Promise.resolve());
  const failedQuizAnswers = useRef(new Map<string, ClassroomAnswer>());
  const autoSubmitKey = useRef("");
  const submitting = useRef(false);
  const toggleBankQuestion = (id: string) => toggleBankSelection({bankQuestionIds, setBankQuestionIds}, id);
  const [title, setTitle] = useState(""),
    [description, setDescription] = useState(""),
    [kind, setKind] = useState<AssignmentKind>("quiz"),
    [section, setSection] = useState<"rw" | "math" | "all">("all"),
    [difficulty, setDifficulty] = useState<Difficulty>("all"),
    [count, setCount] = useState(10),
    [duration, setDuration] = useState(25),
    [withholdSolutions,setWithholdSolutions]=useState(false),
    [releaseAt,setReleaseAt]=useState(""),
    [dueAt, setDueAt] = useState(""),
    [customOpen, setCustomOpen] = useState(false),
    [customPrompt, setCustomPrompt] = useState(""),
    [customOptions, setCustomOptions] = useState(["", "", "", ""]),
    [customExplanation, setCustomExplanation] = useState(""),
    [customCorrect, setCustomCorrect] = useState(0),
    [customSection, setCustomSection] = useState<"rw" | "math">("rw"),
    [customCategory, setCustomCategory] = useState("Craft & Structure"),
    [rightsConfirmed, setRightsConfirmed] = useState(false),
    [customQuestions, setCustomQuestions] = useState<
      {
        prompt: string;
        passage: string;
        options: string[];
        correct: number;
        explanation: string;
        section: "rw" | "math";
        category: string;
      }[]
    >([]);
  const teaching = accountRole==="instructor";
  const createDraft = useTabDraft<{newName:string;newDescription:string;individual:boolean;operation:string}>(teaching?"new-classroom":"");
  const createId = useRef("");
  useLayoutEffect(()=>{
    const prior=createDraft.read();
    createId.current=prior?.operation??crypto.randomUUID();
    if (prior) {
      setNewName(prior.newName); setNewDescription(prior.newDescription);setIndividual(prior.individual);
      onToast("Classroom draft recovered in this tab.");
    }
  },[createDraft]);
  useLayoutEffect(()=>{
    createDraft.write(newName || newDescription || individual ? {newName,newDescription,individual,operation:createId.current} : undefined);
  },[createDraft,newName,newDescription,individual]);

  const activityFields = {title,description,kind,section,difficulty,count,duration,withholdSolutions,releaseAt,dueAt,
    customOpen,customPrompt,customOptions,customExplanation,customCorrect,customSection,customCategory,customQuestions};
  const defaults=useRef(activityFields);
  const activityDraft=useTabDraft<typeof activityFields & {operation:string;bankQuestionIds:string[]}>(
    teaching && room?.role==="teacher" ? "activity:"+room.id : "");
  const [preview,setPreview]=useState<import("./DeliveryFields").Preview>();
  const assignmentId=useRef("");
  const opened=useRef(false);
  const loadedDraft=useRef<typeof activityDraft|null>(null);
  const previous=useRef("");
  const serialized=JSON.stringify({...activityFields,bankQuestionIds});
  useLayoutEffect(()=>{
    if (!teaching || !room || room.role!=="teacher") { loadedDraft.current=null;return; }
    if (loadedDraft.current!==activityDraft) {
      loadedDraft.current=activityDraft;
      const prior=activityDraft.read();
      const saved=prior??defaults.current;
      assignmentId.current=prior?.operation??crypto.randomUUID();
      setTitle(saved.title); setDescription(saved.description); setKind(saved.kind); setSection(saved.section);
      setDifficulty(saved.difficulty); setCount(saved.count); setDuration(saved.duration);
      setWithholdSolutions(saved.withholdSolutions); setReleaseAt(saved.releaseAt); setDueAt(saved.dueAt);
      setCustomOpen(saved.customOpen); setCustomPrompt(saved.customPrompt); setCustomOptions(saved.customOptions);
      setCustomExplanation(saved.customExplanation); setCustomCorrect(saved.customCorrect);
      setCustomSection(saved.customSection); setCustomCategory(saved.customCategory); setCustomQuestions(saved.customQuestions);
      setRightsConfirmed(false);
      if (prior || opened.current) setBankQuestionIds(prior?.bankQuestionIds??[]);
      opened.current=true;
      previous.current=serialized;
      if(prior) onToast("Activity draft recovered. Review it before publishing.");
      return;
    }
    if (serialized===previous.current) return;
    previous.current=serialized;
    activityDraft.write(serialized===JSON.stringify({...defaults.current,bankQuestionIds:[]})?undefined:
      {...activityFields,bankQuestionIds,operation:assignmentId.current});
  },[activityDraft,serialized,teaching,room?.id]);
  useEffect(() => {
    if (mode !== "cloud") return;
    let active = true;
    setListLoading(true);
    setListError("");
    api<{ classrooms: RoomSummary[] }>("/api/classrooms")
      .then((result) => {
        if (active) setRooms(result.classrooms);
      })
      .catch((error: Error) => {
        if (active) setListError(error.message);
      })
      .finally(() => {
        if (active) setListLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode, accountRole, api]);
  useEffect(() => {
    if (!activity) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [activity]);
  const remaining = activity
    ? Math.max(
        0,
        activity.assignment.durationMinutes * 60 -
          Math.floor((now - Date.parse(activity.startedAt)) / 1000),
      )
    : 0;
  const timedSubmitClosed = activity
    ? classroomSubmissionWindowClosed(
      activity.startedAt,activity.assignment.durationMinutes,now,
    )
    : false;
  const syncList = async () => {
    setListLoading(true);
    setListError("");
    try {
      const res = await api<{ classrooms: RoomSummary[] }>("/api/classrooms");
      setRooms(res.classrooms);
    } catch (error) {
      const message = (error as Error).message;
      setListError(message);
      onToast(message, true);
    } finally {
      setListLoading(false);
    }
  };
  const openRoom = async (roomId: string) => {
    setBusy(true);
    try {
      const res = await api<{ room: RoomDetail }>(`/api/classrooms/${roomId}`);
      setRoom(res.room);
      onSelectRoom(roomId);
      setReview(null);
      setActivity(null);
    } catch (e) {
      onToast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  };
  const refreshRoom = async () => {
    if (!room) return;
    const result = await api<{ room: RoomDetail }>(
      `/api/classrooms/${room.id}`,
    );
    setRoom(current => current?.id === result.room.id ? result.room : current);
  };
  const resolveMember = async (
    studentId: string,
    action: "approve" | "reject" | "remove",
  ) => {
    if (!room || room.role !== "teacher") return;
    setMembershipBusyId(studentId);
    try {
      await api(`/api/classrooms/${room.id}/members`, "POST", {
        studentId,
        joinedAt: (action === "remove" ? room.members : room.pendingMembers)?.find(m => m.id === studentId)?.joinedAt,
        action,
      });
      await refreshRoom();
      await syncList();
      onToast(
        action === "approve"
          ? "Student approved. They can now access classroom materials."
          : action === "remove" ? "Classroom access removed." : "Enrollment request rejected.",
      );
    } catch (error) {
      onToast((error as Error).message, true);
    } finally {
      setMembershipBusyId(null);
    }
  };
  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (accountRole !== "instructor") {
      onToast("Only instructors can create classrooms.", true);
      return;
    }
    setBusy(true);
    try {
      const res = await api<{ id: string; code: string }>(
        "/api/classrooms",
        "POST",
        {
          action: "create",
          individual, operation:createId.current,
          name: newName.trim(),
          description: newDescription.trim(),
        },
      );
      createDraft.write();createId.current=crypto.randomUUID();setIndividual(false);
      setNewName("");
      setNewDescription("");
      await syncList();
      await openRoom(res.id);
      onToast("Classroom created. Share its join code privately.");
    } catch (e) {
      onToast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  };
  const join = async (e: FormEvent) => {
    e.preventDefault();
    if (accountRole !== "student") {
      onToast("Only student accounts can join classrooms.", true);
      return;
    }
    const joinCode = code.trim().replace(/[\s-]/g, "").toUpperCase();
    if (joinCode.length >= 20) {
      onToast(
        "That looks like an INSTRUCTOR invitation code, not a classroom code. Sign in and open Settings → Activate instructor access. Students need a separate 10-character code from their teacher.",
        true,
      );
      return;
    }
    if (!/^[A-F0-9]{10}$/.test(joinCode)) {
      onToast(
        "Enter the 10-character classroom join code provided by your instructor.",
        true,
      );
      return;
    }
    setBusy(true);
    try {
      const res = await requestClassroomEnrollment(joinCode, (message) => window.confirm(message), accountId ?? undefined);
      if (!res) return;
      setCode("");
      await syncList();
      if (res.status === "approved") {
        await openRoom(res.id);
        onToast("Welcome back to your classroom!");
      } else {
        onToast(
          "Enrollment requested. Classroom approval is required before you can enter.",
        );
      }
      return true;
    } catch (e) {
      onToast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  };
  const saveCustom = () => {
    if (
      customPrompt.trim().length < 8 ||
      customOptions.some((x) => !x.trim()) ||
      customExplanation.trim().length < 8
    ) {
      onToast(
        "Question needs a prompt, four options and an explanation.",
        true,
      );
      return;
    }
    setCustomQuestions((v) => [
      ...v,
      {
        prompt: customPrompt.trim(),
        passage: "",
        options: customOptions.map((x) => x.trim()),
        correct: customCorrect,
        explanation: customExplanation.trim(),
        section: customSection,
        category: customCategory,
      },
    ]);
    setCustomPrompt("");
    setCustomOptions(["", "", "", ""]);
    setCustomExplanation("");
    setCustomOpen(false);
  };
  const assign = async (e: FormEvent) => {
    e.preventDefault();
    if (!room) return;
    if (!rightsConfirmed) {
      onToast(
        "Please confirm you have permission to publish this material.",
        true,
      );
      return;
    }
    setBusy(true);
    try {
      const form=new FormData(e.currentTarget as HTMLFormElement);
      const delivery=form.get("delivery"),confirmation=form.get("confirmation");
      const checking=!!delivery&&!confirmation;
      const response=await api<import("./DeliveryFields").Preview>(`/api/classrooms/${room.id}/assignments`, "POST", {
        ...(delivery?{delivery:JSON.parse(String(delivery)),preview:checking,confirmation}:{}),
        title,
        description,
        kind,
        section,
        difficulty,
        count,
        durationMinutes: duration,
        withholdSolutions,
        releaseAt: withholdSolutions&&releaseAt?new Date(releaseAt).toISOString():null,
        dueAt: dueAt ? new Date(dueAt).toISOString() : null,
        customQuestions,
        bankQuestionIds,
        operation:assignmentId.current,
        materialsDeclaration: "original",
      });
      if(checking){setPreview(response);onToast("Review the learner preview before publishing.");return false}
      setPreview(undefined);
      activityDraft.write();
      assignmentId.current=crypto.randomUUID();
      setKind("quiz");setSection("all");setDifficulty("all");setCount(10);setDuration(25);
      setCustomOpen(false);setCustomPrompt("");setCustomOptions(["","","",""]);setCustomExplanation("");
      setCustomCorrect(0);setCustomSection("rw");setCustomCategory("Craft & Structure");
      setTitle("");
      setDescription("");
      setCustomQuestions([]);
      setBankQuestionIds([]);
      setRightsConfirmed(false);
      setDueAt("");setWithholdSolutions(false);setReleaseAt("");
      onToast("Activity published to your students.");
      await refreshRoom();
      return true;
    } catch (e) {
      onToast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  };
  const start = async (a: ActivitySummary) => {
    if (!room) return;
    setBusy(true);
    try {
      const res = await api<Attempt>(
        `/api/classrooms/${room.id}/attempt`,
        "POST",
        { action: "start", assignmentId: a.id },
      );
      setActivity(res);
      responseDraft.current = { ...(res.answers??{}) };
      setResponses(responseDraft.current);
      answerSaveQueue.current = Promise.resolve();
      failedQuizAnswers.current.clear();
      setAnswerSaveError("");
      setAnswerSavesPending(0);
      setTimedSubmitError("");
      setTimedRetry({attempts:0,retryAt:0});
      autoSubmitKey.current="";
      setNow(Date.now());
      setReview(null);
    } catch (e) {
      onToast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  };
  const chooseAnswer = (questionId:string, answer:ClassroomAnswer) => {
    if(!room || !activity || busy || remaining===0 ||
      !activity.questions.some(question=>question.id===questionId))return;
    // The local draft updates immediately, while server confirmation remains separate.
    responseDraft.current={...responseDraft.current,[questionId]:answer};
    setResponses(responseDraft.current);
    failedQuizAnswers.current.delete(questionId);
    setAnswerSaveError(failedQuizAnswers.current.size
      ? "Some answers are not yet saved. Retry these answers before the timer ends." : "");
    setAnswerSavesPending(n=>n+1);
    const roomId=room.id,assignmentId=activity.assignment.id;
    // Serialize writes; skip stale queued edits to the same question.
    const pending=answerSaveQueue.current.catch(()=>{}).then(async()=>{
      if(responseDraft.current[questionId]!==answer)return;
      const result=await api<unknown>(
        `/api/classrooms/${roomId}/attempt`,"POST",{
          action:"save",round:activity.round,assignmentId,questionId,answer,
        },{timeoutMs:10_000},
      );
      if(!confirmedClassroomAnswerSave(result,questionId,answer))
        throw Error("The quiz server did not confirm your latest answer.");
    });
    answerSaveQueue.current=pending;
    void pending.then(()=>{
      if(responseDraft.current[questionId]!==answer)return;
      failedQuizAnswers.current.delete(questionId);
      setAnswerSaveError(failedQuizAnswers.current.size
        ? "Some answers are not yet saved. Retry these answers before the timer ends." : "");
    }).catch((error:Error)=>{
      // An older failed save must not mark a newer answer as unsaved.
      if(responseDraft.current[questionId]!==answer)return;
      failedQuizAnswers.current.set(questionId,answer);
      setAnswerSaveError("Some answers are not yet saved. Retry these answers before the timer ends.");
      onToast(error.message,true);
    }).finally(()=>setAnswerSavesPending(n=>Math.max(0,n-1)));
  };
  const retryUnsavedQuizAnswers = () => {
    if (!activity || busy || remaining === 0 || failedQuizAnswers.current.size === 0)
      return;
    const failed = [...failedQuizAnswers.current];
    for (const [questionId, answer] of failed)
      if (responseDraft.current[questionId] === answer)
        chooseAnswer(questionId, answer);
  };
  const submit = async (automatic=false) => {
    if (!room || !activity || submitting.current) return;
    submitting.current=true;
    setBusy(true);
    try {
      // After the timer expires, submission must reach the server immediately.
      // It grades ONLY pre-deadline server autosaves, so waiting behind stalled
      // individual writes would burn the one-minute network grace period.
      if (!automatic && remaining > 0)
        await answerSaveQueue.current.catch(()=>{});
      const res = await api<{ submission: StudentSubmission }>(
        `/api/classrooms/${room.id}/attempt`,
        "POST",
        {
          action: "submit",round:activity.round,
          assignmentId: activity.assignment.id,
          answers: activity.questions.map((q) => ({
            id: q.id,
            answer: responseDraft.current[q.id] ?? -1,
          })),
          optInLeaderboard: leaderboardOptIn,
          alias,
        },
      );
      onRecord({
        ...res.submission,
        assignmentTitle: activity.assignment.title,
      });
      setActivity(null);
      responseDraft.current={};
      failedQuizAnswers.current.clear();
      autoSubmitKey.current="";
      setTimedSubmitError("");
      setTimedRetry({attempts:0,retryAt:0});
      setAnswerSaveError("");
      setReview(res.submission);
      await refreshRoom();
      setReview(res.submission);
      onToast(automatic
        ? "Time expired. Your saved quiz answers were graded."
        : "Your submission was graded and saved.");
    } catch (e) {
      const error=(e as Error).message;
      if (automatic) {
        autoSubmitKey.current="";
        setTimedSubmitError(
          "Automatic submission could not reach the server. SAT Studio will retry while the deadline grace period is open. Only answers saved before time expired can count. " + error,
        );
        setTimedRetry(previous=>{
          const attempts=previous.attempts+1;
          return {attempts,retryAt:Date.now()+classroomSubmitRetryDelay(attempts)};
        });
      } else {
        setTimedSubmitError(error);
        onToast(error,true);
      }
    } finally {
      submitting.current=false;
      setBusy(false);
    }
  };
  const submitExpired = useCommittedCallback(()=>submit(true));
  useEffect(()=>{
    if (!room || !activity || remaining>0 || busy ||
        timedSubmitClosed || submitting.current) return;
    const key=room.id+":"+activity.assignment.id;
    if (autoSubmitKey.current===key) return;
    if (timedRetry.retryAt>Date.now()) {
      const timer=setTimeout(
        ()=>setTimedRetry(previous=>({...previous,retryAt:0})),
        timedRetry.retryAt-Date.now(),
      );
      return ()=>clearTimeout(timer);
    }
    autoSubmitKey.current=key;
    void submitExpired();
  },[room,activity,remaining,busy,timedSubmitClosed,timedRetry,submitExpired]);
  return {
    bankQuestionIds,
    toggleBankQuestion,
    listLoading,
    listError,
    membershipBusyId,
    resolveMember,
    refreshRoom,
    title,
    description,
    section,
    activity,
    kind,
    responses,
    remaining,
    difficulty,
    setResponses,
    chooseAnswer,
    retryUnsavedQuizAnswers,
    answerSaveError,
    answerSavesPending,
    timedSubmitError,
    timedSubmitClosed,
    submit,
    busy,
    room,
    setRoom,
    setReview,
    code,
    review,
    count,
    withholdSolutions,setWithholdSolutions,releaseAt,setReleaseAt,
    dueAt,
    now,
    start,
    assign,preview,setPreview,
    setTitle,
    setDescription,
    setKind,
    setSection,
    setDifficulty,
    setCount,
    duration,
    setDuration,
    setDueAt,
    setCustomOpen,
    customOpen,
    customQuestions,
    customPrompt,
    setCustomPrompt,
    customOptions,
    setCustomOptions,
    customCorrect,
    setCustomCorrect,
    customExplanation,
    setCustomExplanation,
    customSection,
    setCustomSection,
    setCustomCategory,
    customCategory,
    saveCustom,
    rightsConfirmed,
    setRightsConfirmed,
    leaderboardOptIn,
    setLeaderboardOptIn,
    alias,
    setAlias,
    syncList,
    create,
    individual,setIndividual,
    newName,
    setNewName,
    newDescription,
    setNewDescription,
    join,
    setCode,
    rooms,
    openRoom,
  };
}
export type ClassroomsViewProps = ReturnType<typeof useClassroomsController> &
  ClassroomsProps;
