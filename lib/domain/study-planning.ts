import { completedLearningSessions } from "./learning-evidence.ts";
import { latestTest } from "./scores.ts";
import { commitmentDate, type StudyCommitment } from "./study-commitments.ts";
import { isDateKey, practiceMinutesOnDate, studyPreferences } from "./study.ts";
import {
  MATH_CATEGORIES,
  RW_CATEGORIES,
  type Data,
  type StudyTask,
} from "./types.ts";

export type ProposedStudyTask = {
  key: string;
  title: string;
  category: string;
  scheduledFor: string;
  estimatedMinutes: number;
  reason: string;
  kind: "practice" | "assignment";
  roomId?: string;
  assignmentId?: string;
};
export type StudyPlanProposal = {
  sourceRevision: string;
  startsOn: string;
  endsOn: string;
  targetScore: number;
  recordedScore: number | null;
  scoreGap: number | null;
  tasks: ProposedStudyTask[];
  days: {
    date: string;
    available: number;
    reserved: number;
    proposed: number;
  }[];
  warnings: string[];
};

const categories = [...RW_CATEGORIES, ...MATH_CATEGORIES];
const owned = (task: StudyTask) =>
  Boolean(task.generatedPlan && !task.generatedPlan.userScheduled);
function shiftDate(day: string, days: number): string {
  const value = new Date(day + "T12:00:00Z");
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
function within(task: StudyTask, start: string, end: string): boolean {
  return Boolean(
    task.scheduledFor && task.scheduledFor >= start && task.scheduledFor <= end,
  );
}

/** A stable change detector, not an authorization or cryptographic signature. */
function revisionOf(value: unknown): string {
  const text = JSON.stringify(value);
  let first = 2166136261,
    second = 3339675911;
  for (let index = 0; index < text.length; index++) {
    first = Math.imul(first ^ text.charCodeAt(index), 16777619);
    second = Math.imul(second ^ text.charCodeAt(index), 2246822507);
  }
  return (
    "plan-v1-" +
    (first >>> 0).toString(16).padStart(8, "0") +
    (second >>> 0).toString(16).padStart(8, "0")
  );
}

export function studyPlanSourceRevision(
  data: Data,
  commitments: readonly StudyCommitment[],
  today: string,
): string {
  return revisionOf({
    today,
    preferences: studyPreferences(data),
    target: data.target,
    baseline: latestTest(data.tests) ?? null,
    evidence: completedLearningSessions(data)
      .map((session) => ({
        id: session.id,
        source: session.source,
        date: session.date,
        categoryStats: session.categoryStats,
      }))
      .sort(
        (a, b) => a.id.localeCompare(b.id) || a.source.localeCompare(b.source),
      ),
    completedMinutes: Array.from({ length: 7 }, (_, index) => {
      const day = shiftDate(today, index);
      return [day, practiceMinutesOnDate(data, day)];
    }),
    preservedTasks: data.tasks
      .filter((task) => !owned(task) || task.done)
      .map((task) => ({
        id: task.id,
        title: task.title,
        done: task.done,
        category: task.category,
        date: task.scheduledFor ?? null,
        minutes: task.estimatedMinutes ?? null,
        generatedKey: task.generatedPlan?.key ?? null,
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
    commitments: [...commitments].sort(
      (a, b) =>
        a.roomId.localeCompare(b.roomId) ||
        a.source.localeCompare(b.source) ||
        a.id.localeCompare(b.id),
    ),
  });
}

function priorities(data: Data) {
  const sessions = completedLearningSessions(data).sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  const baseline = latestTest(data.tests);
  const gap = baseline
    ? Math.max(0, data.target - baseline.rw - baseline.math)
    : 0;
  return categories
    .map((category) => {
      const section = RW_CATEGORIES.some((item) => item === category)
        ? "rw"
        : "math";
      const tally = (from: number, to: number) =>
        sessions.slice(from, to).reduce(
          (total, session) => {
            const stat = session.categoryStats[category];
            return stat
              ? {
                  correct: total.correct + stat.correct,
                  total: total.total + stat.total,
                }
              : total;
          },
          { correct: 0, total: 0 },
        );
      const recent = tally(0, 5),
        previous = tally(5, 10);
      const observed = recent.total ? recent : tally(0, sessions.length);
      const rate = observed.total ? observed.correct / observed.total : null;
      const declining =
        recent.total >= 3 &&
        previous.total >= 3 &&
        recent.correct / recent.total < previous.correct / previous.total;
      const sectionNeed = baseline
        ? Math.max(
            0,
            (section === "rw"
              ? baseline.math - baseline.rw
              : baseline.rw - baseline.math) / 600,
          )
        : 0;
      return {
        category,
        priority:
          (rate === null ? 0.4 : 1 - rate) +
          (declining ? 0.15 : 0) +
          Math.min(1, gap / 400) * sectionNeed,
        reason:
          rate === null
            ? "No completed question evidence yet; use this session to establish a baseline."
            : `${Math.round(rate * 100)}% correct across ${observed.total} reviewed questions${declining ? "; recent accuracy is below your earlier sessions" : ""}.`,
        title: rate === null ? `Assess ${category}` : `Practice ${category}`,
      };
    })
    .sort(
      (a, b) => b.priority - a.priority || a.category.localeCompare(b.category),
    );
}

export function eventReservation(item: StudyCommitment, day: string): number {
  if (item.source !== "event" || !item.startsAt || item.kind === "deadline")
    return 0;
  if (!item.endsAt) return commitmentDate(item) === day ? 30 : 0;
  const start = new Date(day + "T00:00:00").getTime();
  const next = new Date(shiftDate(day, 1) + "T00:00:00").getTime();
  return Math.max(
    0,
    Math.ceil(
      (Math.min(Date.parse(item.endsAt), next) -
        Math.max(Date.parse(item.startsAt), start)) /
        60000,
    ),
  );
}

/** Deterministic, reviewable scheduling; it never predicts official score gains. */
export function proposeStudyPlan(
  data: Data,
  commitments: readonly StudyCommitment[],
  today: string,
): StudyPlanProposal {
  if (!isDateKey(today)) throw new Error("Choose a valid planning date.");
  const preferences = studyPreferences(data);
  const baseline = latestTest(data.tests);
  const endsOn = shiftDate(today, 6);
  const warnings = new Set<string>();
  const days = Array.from({ length: 7 }, (_, index) => shiftDate(today, index))
    .filter((day) => !preferences.targetDate || day < preferences.targetDate)
    .map((date) => {
      const preserved = data.tasks.filter(
        (task) => task.scheduledFor === date && (!owned(task) || task.done),
      );
      const completedMinutes = preserved
        .filter((task) => task.done)
        .reduce((sum, task) => sum + (task.estimatedMinutes ?? 20), 0);
      const pendingMinutes = preserved
        .filter((task) => !task.done)
        .reduce((sum, task) => sum + (task.estimatedMinutes ?? 20), 0);
      const reserved =
        pendingMinutes +
        Math.max(completedMinutes, practiceMinutesOnDate(data, date)) +
        commitments.reduce(
          (sum, item) => sum + eventReservation(item, date),
          0,
        );
      const available =
        preferences.weekdayMinutes[new Date(date + "T12:00:00Z").getUTCDay()];
      if (reserved > available)
        warnings.add(
          `${date}: existing commitments exceed your available minutes; no extra practice will be added.`,
        );
      if (preserved.some((task) => task.estimatedMinutes === undefined))
        warnings.add(
          "Personal tasks without a duration reserve 20 minutes each as a planning estimate.",
        );
      return { date, available, reserved, proposed: 0 };
    });
  if (!days.length)
    warnings.add(
      "Your target date has arrived. Choose a later target date to plan another preparation week.",
    );
  if (
    commitments.some(
      (item) =>
        item.source === "event" &&
        item.kind !== "deadline" &&
        !item.endsAt &&
        days.some((day) => commitmentDate(item) === day.date),
    )
  )
    warnings.add(
      "Class sessions without an end time reserve 30 minutes as a planning estimate. Check their duration before applying.",
    );
  const preservedKeys = new Set(
    data.tasks
      .filter((task) => task.done || task.generatedPlan?.userScheduled)
      .flatMap((task) => (task.generatedPlan ? [task.generatedPlan.key] : [])),
  );
  const tasks: ProposedStudyTask[] = [];
  const free = (day: (typeof days)[number]) =>
    Math.max(0, day.available - day.reserved - day.proposed);
  for (const item of commitments
    .filter(
      (item) =>
        item.source === "assignment" && item.status === "open" && item.startsAt,
    )
    .sort(
      (a, b) =>
        a.startsAt!.localeCompare(b.startsAt!) || a.id.localeCompare(b.id),
    )) {
    const dueOn = commitmentDate(item)!;
    if (
      dueOn < today ||
      dueOn > endsOn ||
      !days.some((day) => day.date <= dueOn)
    )
      continue;
    const key = `assignment:${item.roomId}:${item.id}`;
    if (preservedKeys.has(key)) continue;
    const duration = Math.ceil(item.durationMinutes ?? 30);
    const day = days.find((day) => day.date <= dueOn && free(day) >= duration);
    if (!day || duration > 240) {
      warnings.add(
        `No available study block fits “${item.title}” before its deadline. Adjust availability or schedule it yourself.`,
      );
      continue;
    }
    if (tasks.length >= 28) break;
    tasks.push({
      key,
      kind: "assignment",
      title: `Work on ${item.title}`.slice(0, 120),
      category: "General",
      scheduledFor: day.date,
      estimatedMinutes: duration,
      roomId: item.roomId,
      assignmentId: item.id,
      reason: `Due ${new Date(item.startsAt!).toLocaleString("en-US")} · ${item.roomName}${item.durationMinutes === null ? "; 30-minute planning estimate" : ""}.`,
    });
    day.proposed += duration;
  }
  const skills = priorities(data);
  const uses = new Map<string, number>();
  for (const day of days) {
    const scheduledSkills = new Set(data.tasks.filter((task) =>
      task.scheduledFor === day.date && task.generatedPlan?.kind === "practice" &&
      (task.done || !owned(task)),
    ).map((task) => task.category));
    for (
      let slot = 0;
      slot < 2 && free(day) >= 5 && tasks.length < 28;
      slot++
    ) {
      const key = `practice:${day.date}:${slot}`;
      if (preservedKeys.has(key)) continue;
      const skill = skills.filter(({ category }) => !scheduledSkills.has(category)).sort(
        (a, b) =>
          b.priority -
            (uses.get(b.category) ?? 0) * 0.2 -
            (a.priority - (uses.get(a.category) ?? 0) * 0.2) ||
          a.category.localeCompare(b.category),
      )[0];
      if (!skill) break;
      const minutes = Math.min(30, free(day));
      tasks.push({
        key,
        kind: "practice",
        title: skill.title,
        category: skill.category,
        scheduledFor: day.date,
        estimatedMinutes: minutes,
        reason: skill.reason,
      });
      uses.set(skill.category, (uses.get(skill.category) ?? 0) + 1);
      scheduledSkills.add(skill.category);
      day.proposed += minutes;
    }
  }
  if (!tasks.length && days.length)
    warnings.add(
      "No additional tasks fit your current availability. Your existing work is preserved.",
    );
  return {
    sourceRevision: studyPlanSourceRevision(data, commitments, today),
    startsOn: today,
    endsOn,
    targetScore: data.target,
    recordedScore: baseline ? baseline.rw + baseline.math : null,
    scoreGap: baseline
      ? Math.max(0, data.target - baseline.rw - baseline.math)
      : null,
    tasks: tasks.sort(
      (a, b) =>
        a.scheduledFor.localeCompare(b.scheduledFor) ||
        a.key.localeCompare(b.key),
    ),
    days,
    warnings: [...warnings],
  };
}

export function studyPlanChanges(data: Data, proposal: StudyPlanProposal) {
  const nextKeys = new Set(proposal.tasks.map((task) => task.key));
  const previous = new Map(
    data.tasks
      .filter(
        (task) =>
          owned(task) &&
          !task.done &&
          (within(task, proposal.startsOn, proposal.endsOn) ||
            nextKeys.has(task.generatedPlan!.key)),
      )
      .map((task) => [task.generatedPlan!.key, task]),
  );
  return {
    added: proposal.tasks.filter((task) => !previous.has(task.key)).length,
    updated: proposal.tasks.filter((task) => previous.has(task.key)).length,
    removed: [...previous.keys()].filter((key) => !nextKeys.has(key)).length,
  };
}

export function applyStudyPlan(
  data: Data,
  proposal: StudyPlanProposal,
  commitments: readonly StudyCommitment[],
  today: string,
  now = new Date().toISOString(),
  newId = () => crypto.randomUUID(),
): Data {
  if (
    proposal.sourceRevision !==
    studyPlanSourceRevision(data, commitments, today)
  )
    throw new Error(
      "Your results, availability, or coursework changed. Preview the updated plan before applying it.",
    );
  const nextKeys = new Set(proposal.tasks.map((task) => task.key));
  const retained = data.tasks.filter(
    (task) =>
      !owned(task) ||
      task.done ||
      (!within(task, proposal.startsOn, proposal.endsOn) &&
        !nextKeys.has(task.generatedPlan!.key)),
  );
  const previous = new Map(
    data.tasks
      .filter((task) => owned(task) && !task.done)
      .map((task) => [task.generatedPlan!.key, task]),
  );
  const next = proposal.tasks.map(
    (task) =>
      ({
        id: previous.get(task.key)?.id ?? newId(),
        title: task.title,
        category: task.category,
        done: false,
        createdAt: previous.get(task.key)?.createdAt ?? now,
        scheduledFor: task.scheduledFor,
        estimatedMinutes: task.estimatedMinutes,
        generatedPlan: {
          key: task.key,
          sourceRevision: proposal.sourceRevision,
          kind: task.kind,
          ...(task.kind === "assignment"
            ? { roomId: task.roomId, assignmentId: task.assignmentId }
            : {}),
        },
      }) satisfies StudyTask,
  );
  if (retained.length + next.length > 5000)
    throw new Error(
      "Your checklist is full. Remove an old task before applying this plan.",
    );
  return { ...data, tasks: [...retained, ...next] };
}

export function studyPlanIsApplied(
  data: Data,
  proposal: StudyPlanProposal,
): boolean {
  const current = data.tasks.filter(
    (task) =>
      owned(task) &&
      !task.done &&
      within(task, proposal.startsOn, proposal.endsOn),
  );
  return (
    current.length === proposal.tasks.length &&
    proposal.tasks.every((task) =>
      current.some(
        (item) =>
          item.generatedPlan?.key === task.key &&
          item.generatedPlan.sourceRevision === proposal.sourceRevision &&
          item.generatedPlan.kind === task.kind &&
          item.generatedPlan.roomId === task.roomId &&
          item.generatedPlan.assignmentId === task.assignmentId &&
          item.category === task.category &&
          item.scheduledFor === task.scheduledFor &&
          item.title === task.title &&
          item.estimatedMinutes === task.estimatedMinutes,
      ),
    )
  );
}

// Existing tasks remain usable when access changes. Completion, deletion
// and moving a task by hand do not request another adaptive schedule.
export function addsGeneratedStudyPlan(previous: StudyTask[], next: StudyTask[]) {
  const byId = new Map(previous.map(task => [task.id, task]));
  return next.some(task => {
    const plan = task.generatedPlan;
    if (!plan) return false;
    const old = byId.get(task.id);
    byId.delete(task.id);
    const source = old?.generatedPlan;
    return !old || !source || source.key !== plan.key ||
      source.sourceRevision !== plan.sourceRevision || source.kind !== plan.kind ||
      source.roomId !== plan.roomId || source.assignmentId !== plan.assignmentId ||
      old.category !== task.category || old.title !== task.title ||
      old.estimatedMinutes !== task.estimatedMinutes ||
      (old.scheduledFor !== task.scheduledFor && !plan.userScheduled);
  });
}
