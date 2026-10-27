"use client";
import type { AssignmentKind, Difficulty } from "@/lib/academy";
import { request as api } from "@/lib/client/api";
import type { Data, ReviewItem } from "@/lib/core";
import type { AccountRole } from "@/lib/roles";
import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import type {
  ActivitySummary,
  Attempt,
  RoomDetail,
  RoomSummary,
  StudentSubmission,
} from "./types";
export type ClassroomsProps = {
  mode: string;
  accountRole: AccountRole | null;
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
  onRecord,
  onToast,
}: ClassroomsProps) {
  const [rooms, setRooms] = useState<RoomSummary[]>([]),
    [room, setRoom] = useState<RoomDetail | null>(null),
    [busy, setBusy] = useState(false),
    [listLoading, setListLoading] = useState(false),
    [listError, setListError] = useState(""),
    [membershipBusyId, setMembershipBusyId] = useState<string | null>(null),
    [newName, setNewName] = useState(""),
    [newDescription, setNewDescription] = useState(""),
    [code, setCode] = useState(""),
    [activity, setActivity] = useState<Attempt | null>(null),
    [responses, setResponses] = useState<Record<string, number>>({}),
    [now, setNow] = useState(Date.now()),
    [review, setReview] = useState<StudentSubmission | null>(null),
    [leaderboardOptIn, setLeaderboardOptIn] = useState(false),
    [alias, setAlias] = useState("Learner");
  const [bankQuestionIds, setBankQuestionIds] = useState<string[]>([]);
  const toggleBankQuestion = (id: string) => setBankQuestionIds(prev => prev.includes(id) ? prev.filter(x=>x!==id) : prev.length >= 40 ? prev : [...prev,id]);
  const [title, setTitle] = useState(""),
    [description, setDescription] = useState(""),
    [kind, setKind] = useState<AssignmentKind>("quiz"),
    [section, setSection] = useState<"rw" | "math" | "all">("all"),
    [difficulty, setDifficulty] = useState<Difficulty>("all"),
    [count, setCount] = useState(10),
    [duration, setDuration] = useState(25),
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
  }, [mode, accountRole]);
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
      setBankQuestionIds([]);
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
    setRoom(result.room);
  };
  const resolveMember = async (
    studentId: string,
    action: "approve" | "reject",
  ) => {
    if (!room || room.role !== "teacher") return;
    setMembershipBusyId(studentId);
    try {
      await api(`/api/classrooms/${room.id}/members`, "POST", {
        studentId,
        action,
      });
      await refreshRoom();
      await syncList();
      onToast(
        action === "approve"
          ? "Student approved. They can now access classroom materials."
          : "Enrollment request rejected.",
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
          name: newName.trim(),
          description: newDescription.trim(),
        },
      );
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
      const res = await api<{ id: string; status?: "pending" | "approved" }>(
        "/api/classrooms",
        "POST",
        {
          action: "join",
          code: joinCode,
        },
      );
      setCode("");
      await syncList();
      if (res.status === "approved") {
        await openRoom(res.id);
        onToast("Welcome back to your classroom!");
      } else {
        onToast(
          "Enrollment requested. Your instructor must approve it before you can enter.",
        );
      }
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
      await api(`/api/classrooms/${room.id}/assignments`, "POST", {
        title,
        description,
        kind,
        section,
        difficulty,
        count,
        durationMinutes: duration,
        dueAt: dueAt ? new Date(dueAt).toISOString() : null,
        customQuestions,
        bankQuestionIds,
        materialsDeclaration: "original",
      });
      setTitle("");
      setDescription("");
      setCustomQuestions([]);
      setBankQuestionIds([]);
      setRightsConfirmed(false);
      setDueAt("");
      onToast("Activity published to your students.");
      await refreshRoom();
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
      setResponses({});
      setNow(Date.now());
      setReview(null);
    } catch (e) {
      onToast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  };
  const submit = async () => {
    if (!room || !activity) return;
    setBusy(true);
    try {
      const res = await api<{ submission: StudentSubmission }>(
        `/api/classrooms/${room.id}/attempt`,
        "POST",
        {
          action: "submit",
          assignmentId: activity.assignment.id,
          answers: activity.questions.map((q) => ({
            id: q.id,
            answer: responses[q.id] ?? -1,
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
      setReview(res.submission);
      await refreshRoom();
      setReview(res.submission);
      onToast("Your submission was graded and saved.");
    } catch (e) {
      onToast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  };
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
    submit,
    busy,
    room,
    setRoom,
    setReview,
    code,
    review,
    count,
    dueAt,
    now,
    start,
    assign,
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
