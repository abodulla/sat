"use client";
import { ClassroomsPanel } from "@/features/classrooms/ClassroomsPanel";
import type { BankSelection } from "@/features/classrooms/useClassroomsController";
import type { PracticeRecord } from "@/lib/core";

import type { StudioViewProps } from "../useStudioController";
export function ClassroomsView({
  mode,
  accountRole,
  accountId,
  data,
  showToast,
  changeData,
  classroomFocus,
  bankQuestionIds,
  setBankQuestionIds,
  onSelectRoom,
  onSignIn,
}: Pick<
  StudioViewProps,
  | "mode"
  | "accountRole"
  | "accountId"
  | "data"
  | "showToast"
  | "changeData"
  | "classroomFocus"
> &
  BankSelection & {
    onSelectRoom: (id: string) => void;
    onSignIn: () => void;
  }) {
  return (
    <ClassroomsPanel
      bankQuestionIds={bankQuestionIds}
      setBankQuestionIds={setBankQuestionIds}
      onSelectRoom={onSelectRoom}
      onSignIn={onSignIn}
      mode={mode}
      classroomFocus={classroomFocus}
      accountRole={accountRole}
      accountId={accountId}
      data={data}
      onToast={showToast}
      onRecord={(record) => {
        const stats: Record<string, { correct: number; total: number }> = {};
        for (const r of record.review) {
          if (!stats[r.category]) stats[r.category] = { correct: 0, total: 0 };
          stats[r.category].total++;
          if (r.isCorrect) stats[r.category].correct++;
        }
        const practiceRecord: PracticeRecord = {
          id: crypto.randomUUID(),
          date: new Date().toISOString(),
          section: record.review[0]?.section ?? "rw",
          category: "Classroom · " + record.assignmentTitle,
          correct: record.correct,
          total: record.total,
          seconds: record.seconds,
          categoryStats: stats,
          answers: Object.fromEntries(
            record.review.map((r) => [r.id, r.selected]),
          ),
          questionIds: record.review.map((r) => r.id),
          review: record.review,
        };
        changeData((d) => ({
          ...d,
          practices: [practiceRecord, ...d.practices],
        }));
      }}
    />
  );
}
