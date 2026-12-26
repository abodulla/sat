// Only compare sessions already authorized for the selected viewer and branch.
// Instructor IDs come from approved links. Display names can be identical.
type Room = {
  instructor: string;
  name: string;
  events: readonly {
    kind: string;
    title: string;
    startsAt: string;
    endsAt: string | null;
  }[];
};
export function centerConflicts(rooms: readonly Room[], now = Date.now()) {
  const conflicts: string[] = [];
  const busy = new Map<string, { end: number; label: string }>();
  const sessions = rooms
    .flatMap(({ name, instructor, events }) =>
      events
        .filter((e) => e.kind === "lesson" || e.kind === "exam")
        .map((e) => ({
          instructor,
          start: Date.parse(e.startsAt),
          end: Date.parse(e.endsAt ?? ""),
          label: name + " · " + e.title,
        })),
    )
    .filter((e) => e.end > now && e.end > e.start)
    .sort((a, b) => a.start - b.start);
  for (const session of sessions) {
    const prior = busy.get(session.instructor);
    if (prior && prior.end > session.start)
      conflicts.push(prior.label + " overlaps " + session.label);
    if (!prior || prior.end < session.end)
      busy.set(session.instructor, session);
  }
  return conflicts;
}
