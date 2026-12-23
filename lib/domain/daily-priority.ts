import { suggestedSession } from "../academy.ts";
import { masteryRecoveryCycles } from "./mastery-cycle.ts";
import { localDateKey, studyPreferences } from "./study.ts";
import type { StudyCommitment } from "./study-commitments.ts";
import { smartRevision } from "./smart-revision.ts";
import { studyBudget } from "./study-recovery.ts";
import { SAT_SKILLS, type SatSkill } from "./sat-skills.ts";
import type { Data } from "./types.ts";

type Priority = {
  label: string;
  reason: string;
  action: "exams" | "practice" | "mistakes" | "plan" | "classroom" | "focus";
  commitment?: StudyCommitment;
  category?: string;
  skill?: SatSkill;
  lessonId?: string;
};

/** Clock is supplied by the caller so urgency and local study days agree. */
export function dailyPriority(
  data: Data,
  commitments: StudyCommitment[],
  now: Date,
) {
  const { targetDate } = studyPreferences(data);
  const [{ availability, free: minutes }] = studyBudget(data, commitments, now);
  const today = localDateKey(now);
  const horizon = new Date(now);
  horizon.setDate(horizon.getDate() + 7);
  const choices: Priority[] = [];
  const upcoming = commitments
    .filter(
      (c) =>
        c.startsAt &&
        Date.parse(c.startsAt) >= now.getTime() &&
        (c.status === "open" || c.status === "scheduled"),
    )
    .sort((a, b) => Date.parse(a.startsAt!) - Date.parse(b.startsAt!));
  const deadline = upcoming.find(
    (c) => c.source === "assignment" || c.kind === "deadline",
  );
  const exam = upcoming.find(
    (c) => c.kind === "exam" && Date.parse(c.startsAt!) <= horizon.getTime(),
  );
  const targetSoon =
    targetDate && targetDate >= today && targetDate <= localDateKey(horizon);
  if (data.activeExam)
    choices.push({
      label: "Resume exam",
      action: "exams",
      reason:
        "Your timed exam is unfinished. Check the timer and saved answers before starting another activity.",
    });
  const assignment: Priority | undefined = deadline && {
    action: "classroom",
    label: deadline.title,
    commitment: deadline,
    reason:
      deadline.roomName +
      " • Due " +
      new Date(deadline.startsAt!).toLocaleString("en-US", {
        dateStyle: "medium",
        timeStyle: "short",
      }) +
      (deadline.durationMinutes && deadline.durationMinutes > minutes
        ? ". Allow " +
          deadline.durationMinutes +
          " minutes for this assignment."
        : "."),
  };
  const urgent =
    deadline && Date.parse(deadline.startsAt!) - now.getTime() <= 86400000;
  if (assignment && urgent) choices.push(assignment);
  if (data.activePractice)
    choices.push({
      action: "practice",
      label: "Continue practice",
      reason:
        "Your saved set is on question " +
        (data.activePractice.index + 1) +
        " of " +
        data.activePractice.questionIds.length +
        ".",
    });
  if (exam && exam !== deadline) {
    choices.push({
      label: exam.title,
      action: "classroom",
      commitment: exam,
      reason:
        exam.roomName +
        " · Exam " +
        (exam.source === "assignment" ? "due " : "starts ") +
        new Date(exam.startsAt!).toLocaleString("en-US", {
          dateStyle: "medium",
          timeStyle: "short",
        }) +
        ". Review the details before planning extra practice.",
    });
  }
  const task = data.tasks
    .filter((t) => !t.done && t.scheduledFor && t.scheduledFor <= today)
    .sort((a, b) => a.scheduledFor!.localeCompare(b.scheduledFor!))[0];
  if (task) {
    const lessonId =
      task.studyLink?.kind === "lesson" ? task.studyLink.id : undefined;
    const skill =
      task.studyLink?.kind === "revision"
        ? SAT_SKILLS.find((s) => s.id === task.studyLink?.id)
        : undefined;
    choices.push({
      action: skill && !data.activePractice ? "focus" : "plan",
      lessonId,
      skill: skill?.id,
      category: skill?.domain,
      label: task.title,
      reason:
        task.scheduledFor === today
          ? "You scheduled this task for today" +
            (task.estimatedMinutes
              ? " · " + task.estimatedMinutes + " min."
              : ".")
          : "This task is overdue. Preview catch-up dates in Study Planner.",
    });
  }
  if (!minutes && !task)
    choices.push({
      action: "plan",
      label: "Review your schedule",
      reason: !availability
        ? "You set today aside for rest. No extra practice is scheduled."
        : targetDate === today
          ? "Your target test is today. Review your schedule."
          : "Your study time is already accounted for. Check your upcoming tasks.",
    });
  const cycles = masteryRecoveryCycles(data);
  const due = smartRevision(data, cycles, now.getTime()).find(
    (item) =>
      item.ready &&
      !data.tasks.some(
        (t) =>
          !t.done &&
          t.studyLink?.kind === "revision" &&
          t.studyLink.id === item.id,
      ),
  );
  if (minutes && due) {
    const cycle = cycles.find(
      (c) => c.skill === due.id && c.status !== "verified",
    );
    choices.push({
      action: cycle || data.activePractice ? "mistakes" : "focus",
      category: due.domain,
      skill: due.id,
      label: "Review " + due.label,
      reason:
        due.reason +
        " · " +
        (cycle
          ? "Check this skill with fresh questions after reviewing your mistakes."
          : "Your last practice puts this skill back on today's review list."),
    });
  } else if (minutes) {
    const legacy = cycles.find((c) => !c.skill && c.status !== "verified");
    if (legacy)
      choices.push({
        action: "mistakes",
        label: "Review " + legacy.category,
        reason: "A missed question in this topic still needs review.",
      });
  }
  if (
    assignment &&
    !urgent &&
    Date.parse(deadline!.startsAt!) <= horizon.getTime()
  )
    choices.push(assignment);
  if (minutes && !data.activePractice) {
    const { items, basis } = suggestedSession(data);
    const category = items[0].category;
    const skill = cycles.find(
      (c) => c.category === category && c.status !== "verified",
    )?.skill;
    if (!choices.some((c) => c.action === "focus" && c.category === category))
      choices.push({
        action: "focus",
        category,
        skill,
        label:
          "Practice " +
          (SAT_SKILLS.find((s) => s.id === skill)?.label ?? category),
        reason:
          (exam
            ? exam.title + " is coming up this week. "
            : targetSoon
              ? "Your target date is within a week. "
              : "") +
          (basis === "starter"
            ? "Build a baseline. "
            : basis === "mistakes"
              ? "Revisit a missed topic. "
              : "This is your lowest-accuracy topic. ") +
          "Try a " +
          Math.min(minutes, 20) +
          "-minute session.",
      });
  }
  if (
    assignment &&
    !urgent &&
    Date.parse(deadline!.startsAt!) > horizon.getTime()
  )
    choices.push(assignment);
  return { minutes, availability, choices };
}
