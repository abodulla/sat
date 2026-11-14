"use client";
import { ClassroomsPanel } from "@/features/classrooms/ClassroomsPanel";
import type { PracticeRecord } from "@/lib/core";

import type { StudioViewProps } from "../useStudioController";
export function ClassroomsView({
  mode,
  accountRole,
  data,
  showToast,
  changeData,
  classroomFocus,
}: Pick<
  StudioViewProps,
  "mode" | "accountRole" | "data" | "showToast" | "changeData" | "classroomFocus"
>) {
  return (
    <ClassroomsPanel
      mode={mode}
      classroomFocus={classroomFocus}
      accountRole={accountRole}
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
