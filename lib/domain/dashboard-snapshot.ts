import { CONCEPT_LESSONS } from "./concepts.ts";
import { dueVocabularyCards } from "./vocabulary.ts";
import { isDateKey, practiceMinutesOnDate, studyGoal } from "./study.ts";
import type { Data, StudyTask } from "./types.ts";

export type DashboardDay = {
  day: string;
  minutes: number;
  goalMet: boolean;
};

export interface DashboardSnapshot {
  goalMinutes: number;
  todayMinutes: number;
  weekMinutes: number;
  activeDays: number;
  week: DashboardDay[];
  dueWords: number;
  completedLessons: number;
  lessonCount: number;
  taskDueCount: number;
  nextTask: StudyTask | null;
  hasActiveExam: boolean;
}

/** Exact date-only arithmetic prevents the weekly strip from drifting across DST. */
export function trailingStudyDates(day: string): string[] {
  if (!isDateKey(day)) throw new Error("Invalid dashboard date.");
  const [year, month, date] = day.split("-").map(Number);
  return Array.from({length: 7}, (_, index) => {
    const value = new Date(Date.UTC(year, month - 1, date - 6 + index));
    return value.toISOString().slice(0,10);
  });
}

/** A data-derived overview. No generated scores or fabricated streaks. */
export function buildDashboardSnapshot(data: Data, day: string): DashboardSnapshot {
  const goalMinutes = studyGoal(data);
  const week = trailingStudyDates(day).map(date => {
    const minutes = practiceMinutesOnDate(data, date);
    return {day:date,minutes,goalMet:minutes >= goalMinutes};
  });
  const tasks = data.tasks.filter(task => !task.done && task.scheduledFor && task.scheduledFor <= day);
  tasks.sort((a,b) => (a.scheduledFor ?? "").localeCompare(b.scheduledFor ?? "") || a.createdAt.localeCompare(b.createdAt));
  const completedIds = new Set((data.conceptProgress ?? []).filter(record => Boolean(record.completedAt) &&
    CONCEPT_LESSONS.some(lesson => lesson.id === record.lessonId)).map(record => record.lessonId));
  return {
    goalMinutes,
    todayMinutes:week[6].minutes,
    weekMinutes:week.reduce((sum,d) => sum+d.minutes,0),
    activeDays:week.filter(d=>d.minutes > 0).length,
    week,
    dueWords:dueVocabularyCards(data.vocabulary ?? [],day).length,
    completedLessons:completedIds.size,
    lessonCount:CONCEPT_LESSONS.length,
    taskDueCount:tasks.length,
    nextTask:tasks[0] ?? null,
    hasActiveExam:Boolean(data.activeExam),
  };
}
