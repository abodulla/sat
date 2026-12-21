import { suggestedSession } from "../academy.ts";
import { masteryRecoveryCycles } from "./mastery-cycle.ts";
import { localDateKey, studyPreferences } from "./study.ts";
import type { StudyCommitment } from "./study-commitments.ts";
import type { Data } from "./types.ts";

type Priority = {
  label: string;
  reason: string;
  action: "exams" | "practice" | "mistakes" | "plan" | "classroom" | "focus";
  commitment?: StudyCommitment;
  category?: string;
};

/** Clock is supplied by the caller so urgency and local study days agree. */
export function dailyPriority(
  data: Data,
  commitments: StudyCommitment[],
  now: Date,
) {
  const { weekdayMinutes, targetDate } = studyPreferences(data);
  const minutes = weekdayMinutes[now.getDay()];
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
  const deadline = upcoming.find((c) => c.source === "assignment");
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
  const task = data.tasks
    .filter((t) => !t.done && t.scheduledFor && t.scheduledFor <= today)
    .sort((a, b) => a.scheduledFor!.localeCompare(b.scheduledFor!))[0];
  if (task)
    choices.push({
      action: "plan",
      label: task.title,
      reason:
        task.scheduledFor === today
          ? "You scheduled this task for today."
          : "This study task is overdue.",
    });
  if (!minutes)
    choices.push({
      action: "plan",
      label: "Review your schedule",
      reason: "You set today aside for rest. No extra practice is scheduled.",
    });
  const due = masteryRecoveryCycles(data).find(
    (c) =>
      c.status !== "verified" &&
      (!c.checkAfter || Date.parse(c.checkAfter) <= now.getTime()),
  );
  if (due)
    choices.push({
      action: "mistakes",
      label: "Review " + due.category,
      reason: due.checkAfter
        ? "Your delayed independent check is due."
        : "This skill still needs independent practice.",
    });
  if (assignment && !urgent) choices.push(assignment);
  if (minutes) {
    const { items, basis } = suggestedSession(data);
    const category = items[0].category;
    choices.push({
      action: "focus",
      category,
      label: "Practice " + category,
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
  return { minutes, choices };
}
