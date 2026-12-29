import type {
  InstructorRoomSnapshot,
  InstructorFeedbackRoom,
} from "./instructor-priorities";

export type ReviewRoom = InstructorFeedbackRoom & {
  accuracy: number | null;
  trend: number | null;
  history?: number[];
  gap: string | null;
  source?: string;
};
export type LessonRoom = {
  id: string;
  role: string;
  events: {
    id: string;
    kind: string;
    start: string;
    end: string | null;
    title: string;
    venue?: { name: string };
  }[];
};

/** Join on owned classrooms only. An event without an end is never assumed to be live. */
export function instructorTimetable(
  rooms: InstructorRoomSnapshot[],
  schedule: LessonRoom[] | null,
  now: number,
) {
  const owned = new Map(
    rooms
      .filter((room) => room.role === "teacher")
      .map((room) => [room.id, room]),
  );
  const visible =
    schedule?.filter((room) => room.role === "teacher" && owned.has(room.id)) ??
    [];
  const upcoming = visible
    .flatMap(({ id, events }) =>
      events.flatMap((event) => {
        const start = Date.parse(event.start);
        if (
          event.kind !== "lesson" ||
          !Number.isFinite(start) ||
          (start < now && !(event.end && Date.parse(event.end) > now))
        )
          return [];
        return [{ room: owned.get(id)!, event, start }];
      }),
    )
    .sort((a, b) => a.start - b.start);
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  return {
    next: upcoming.at(0),
    later: upcoming.slice(1).filter((item) => item.start < +midnight),
    incomplete: visible.length < owned.size,
  };
}

export function warmupDraft(gap: string) {
  return `Review draft · Five minutes on ${gap}. Choose two original examples from your question bank. Give students two minutes to solve the first independently, then one minute to compare strategies. Change one detail in the second example and ask them to explain how it affects their reasoning. Collect one sticking point before the lesson.`;
}
