export const reminderLabels = {
  task: "Personal study tasks",
  mistake: "Mistake reviews",
  announcement: "Class announcements",
  message: "Messages",
  parent: "Family updates",
  milestone: "Study milestones",
};
export type Reminder = keyof typeof reminderLabels;
export type StudyOptions = {
  quiet?: boolean;
  streaks?: boolean;
  hidden?: Reminder[];
  volume?: number;
  muted?: boolean;
};
export function studyOptions(value: unknown): StudyOptions {
  if (!value || typeof value !== "object") return {};
  const { quiet, hidden, volume, muted } = value as StudyOptions;
  return {
    quiet: quiet === true,
    ...((value as StudyOptions).streaks === false ? { streaks: false } : {}),
    muted: muted === true,
    volume:
      typeof volume === "number" &&
      Number.isInteger(volume) &&
      volume >= 0 &&
      volume <= 100
        ? volume
        : 25,
    hidden: Array.isArray(hidden)
      ? Object.keys(reminderLabels).filter((id): id is Reminder =>
          hidden.includes(id as Reminder),
        )
      : [],
  };
}
export function reminderEnabled(
  options: StudyOptions | undefined,
  type: Reminder | "assignment" | "exam",
) {
  if (type === "assignment" || type === "exam") return true;
  return !options?.quiet && !options?.hidden?.includes(type);
}

export function showStreaks(options?: StudyOptions) {
  return !options?.quiet && options?.streaks !== false;
}
