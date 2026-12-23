import type { StudyCommitment } from "./study-commitments.ts";
import { eventReservation } from "./study-planning.ts";
import {
  isDateKey,
  localDateKey,
  practiceMinutesByDate,
  studyPreferences,
  setTaskCompletion,
} from "./study.ts";
import { reviewSkill } from "./review-skill.ts";
import type { Data, PracticeRecord, StudyTask } from "./types.ts";

function taskIdentity(task: StudyTask, date = task.scheduledFor) {
  if (task.studyLink)
    return JSON.stringify(["link", task.studyLink.kind, task.studyLink.id]);
  if (task.generatedPlan?.kind === "assignment")
    return JSON.stringify([
      "assignment",
      task.generatedPlan.roomId,
      task.generatedPlan.assignmentId,
    ]);
  return JSON.stringify([
    "task",
    date,
    task.category,
    task.title.trim().toLowerCase().replace(/\s+/g, " "),
  ]);
}

export function duplicateTask(tasks: StudyTask[], next: StudyTask) {
  const key = taskIdentity(next);
  return tasks.find((t) => !t.done && taskIdentity(t) === key);
}

export function insertStudyTask(data: Data, task: StudyTask) {
  if (data.tasks.length >= 5000 || duplicateTask(data.tasks, task)) return data;
  return { ...data, tasks: [task, ...data.tasks] };
}

export function movedTask(task: StudyTask, date: string): StudyTask {
  const { scheduledFor: _, ...rest } = task;
  return {
    ...rest,
    ...(task.generatedPlan
      ? {
          generatedPlan: {
            ...task.generatedPlan,
            userScheduled: true as const,
          },
        }
      : { userScheduled: true as const }),
    ...(date ? { scheduledFor: date } : {}),
  };
}

export function assignmentFor(
  task: StudyTask,
  commitments: readonly StudyCommitment[],
) {
  const plan = task.generatedPlan;
  if (plan?.kind !== "assignment") return;
  return commitments.find(
    (item) =>
      item.source === "assignment" &&
      item.roomId === plan.roomId &&
      item.id === plan.assignmentId,
  );
}

export function moveRestriction(
  task: StudyTask,
  date: string,
  commitments: readonly StudyCommitment[],
  now: Date,
) {
  if (task.generatedPlan?.kind !== "assignment") return "";
  const item = assignmentFor(task, commitments);
  if (!item || item.status !== "open")
    return "Only open, accessible assignments can be rescheduled.";
  if (!item.startsAt) return "";
  const due = Date.parse(item.startsAt);
  const start = Math.max(now.getTime(), new Date(date + "T00:00:00").getTime());
  if (!date || start + (task.estimatedMinutes ?? 20) * 60000 > due)
    return "Choose a date with enough time before the fixed classroom deadline.";
  return "";
}

/** One shared budget for catch-up proposals and daily recommendations. */
export function studyBudget(
  data: Data,
  commitments: readonly StudyCommitment[],
  now: Date,
) {
  const { weekdayMinutes, targetDate } = studyPreferences(data);
  const logged = practiceMinutesByDate(data);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now);
    date.setDate(now.getDate() + index);
    const day = localDateKey(date);
    const tasks = data.tasks.filter((t) => t.scheduledFor === day);
    const sum = (done: boolean) =>
      tasks.reduce(
        (n, t) => n + (t.done === done ? (t.estimatedMinutes ?? 20) : 0),
        0,
      );
    const availability = weekdayMinutes[date.getDay()];
    const reserved =
      Math.max(sum(true), logged.get(day) ?? 0) +
      sum(false) +
      commitments.reduce((n, c) => n + eventReservation(c, day), 0);
    const minutesLeft =
      index === 0
        ? Math.floor(
            (new Date(
              now.getFullYear(),
              now.getMonth(),
              now.getDate() + 1,
            ).getTime() -
              now.getTime()) /
              60000,
          )
        : 1440;
    const beforeExam =
      !targetDate || targetDate < localDateKey(now) || day < targetDate;
    return {
      day,
      availability,
      reserved,
      free:
        beforeExam && isDateKey(day)
          ? Math.max(0, Math.min(minutesLeft, availability - reserved))
          : 0,
    };
  });
}

export type RecoveryMove = {
  id: string;
  from: string;
  to: string;
  minutes: number;
};
export function recoveryPreview(
  data: Data,
  commitments: readonly StudyCommitment[],
  now: Date,
) {
  const days = studyBudget(data, commitments, now);
  const today = localDateKey(now);
  const missed = data.tasks
    .filter((t) => !t.done && t.scheduledFor && t.scheduledFor < today)
    .map((task) => ({ task, due: assignmentFor(task, commitments)?.startsAt }))
    .sort(
      (a, b) =>
        (a.due ?? "9999").localeCompare(b.due ?? "9999") ||
        a.task.scheduledFor!.localeCompare(b.task.scheduledFor!),
    );
  const occupied = new Set(
    data.tasks
      .filter((t) => !t.done && t.scheduledFor && t.scheduledFor >= today)
      .map((t) => taskIdentity(t)),
  );
  const rows = missed.map(({ task, due }) => {
    const minutes = task.estimatedMinutes ?? 20;
    const manual = task.userScheduled || task.generatedPlan?.userScheduled;
    const suggested = manual
      ? undefined
      : days.find(
          (d) =>
            d.free >= minutes &&
            !occupied.has(taskIdentity(task, d.day)) &&
            !moveRestriction(task, d.day, commitments, now),
        );
    if (suggested) {
      suggested.free -= minutes;
      occupied.add(taskIdentity(task, suggested.day));
    }
    return {
      task,
      due,
      manual,
      move: {
        id: task.id,
        from: task.scheduledFor!,
        to: suggested?.day ?? "",
        minutes,
      },
    };
  });
  return rows;
}

/** Revalidate every selected move against current state. Never insert copies. */
export function applyRecovery(
  data: Data,
  commitments: readonly StudyCommitment[],
  now: Date,
  moves: RecoveryMove[],
): Data {
  const days = studyBudget(data, commitments, now);
  const today = localDateKey(now);
  const pending = new Map<string, string>();
  const byId = new Map<string, StudyTask | null>();
  const occupied = new Set<string>();
  for (const task of data.tasks) {
    byId.set(task.id, byId.has(task.id) ? null : task);
    if (!task.done && task.scheduledFor && task.scheduledFor >= today)
      occupied.add(taskIdentity(task));
  }
  for (const move of moves) {
    if (!move.to) continue;
    const task = byId.get(move.id);
    if (!task || pending.has(move.id))
      throw new Error("Your checklist changed. Preview recovery again.");
    if (task.scheduledFor === move.to) continue;
    if (
      task.done ||
      task.scheduledFor !== move.from ||
      move.from >= today ||
      (task.estimatedMinutes ?? 20) !== move.minutes
    )
      throw new Error("Your checklist changed. Preview recovery again.");
    const day = days.find((d) => d.day === move.to);
    const issue = moveRestriction(task, move.to, commitments, now);
    if (issue) throw new Error(issue);
    if (!day || day.free < move.minutes)
      throw new Error(
        "The selected day has too little time. Choose a different day or leave a task in place.",
      );
    const key = taskIdentity(task, move.to);
    if (occupied.has(key))
      throw new Error(
        "That task is already scheduled. Choose another date or keep the original.",
      );
    occupied.add(key);
    day.free -= move.minutes;
    pending.set(task.id, move.to);
  }
  if (!pending.size) return data;
  return {
    ...data,
    tasks: data.tasks.map((task) =>
      pending.has(task.id) ? movedTask(task, pending.get(task.id)!) : task,
    ),
  };
}

/** A completed focused set records revision attendance, without claiming mastery. */
export function completeScheduledRevisions(
  tasks: StudyTask[],
  record: PracticeRecord,
) {
  const when = new Date(record.date);
  if (
    !Number.isFinite(when.getTime()) ||
    record.kind === "diagnostic" ||
    !record.review?.length
  )
    return tasks;
  const day = localDateKey(when);
  const skills = new Set<string | undefined>(
    record.review
      .filter((item) => item.selected >= 0 || item.numericResponse?.trim())
      .map(reviewSkill),
  );
  return tasks.map((task) =>
    !task.done &&
    task.scheduledFor &&
    task.scheduledFor <= day &&
    task.studyLink?.kind === "revision" &&
    skills.has(task.studyLink.id)
      ? setTaskCompletion(task, true, when)
      : task,
  );
}
