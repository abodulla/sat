export const reminderLabels = {
  task: "Personal study tasks",
  mistake: "Mistake reviews",
  announcement: "Class announcements",
  message: "Messages",
  parent: "Family updates",
};
export type Reminder = keyof typeof reminderLabels;
export type StudyOptions = {
  quiet?: boolean;
  hidden?: Reminder[];
  volume?: number;
  muted?: boolean;
};
export function studyOptions(value: unknown): StudyOptions {
  if (!value || typeof value !== "object") return {};
  const { quiet, hidden, volume, muted } = value as StudyOptions;
  return {
    quiet: quiet === true,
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
  return (
    type === "assignment" || type === "exam" || !options?.hidden?.includes(type)
  );
}
