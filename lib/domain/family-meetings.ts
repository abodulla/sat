import { ApplicationError } from "../server/errors.ts";

export type Meeting = {
  id: string;
  roomId: string;
  start: number;
  end: number;
  revision: string;
  location?: string;
  booking?: { guardian: string; learner: string; grant: string };
};
export type MeetingView = Omit<Meeting, "booking"> & {
  booked: boolean;
  participant?: string;
};
export type Office = {
  id: string;
  name: string;
  teacher: string;
  slots: MeetingView[];
};

export function changeMeetings(
  rows: Meeting[],
  input: Record<string, unknown>,
  roomId: string,
  revision: string,
  now: number,
  booking?: Meeting["booking"],
): Meeting[] {
  const current = rows.filter((row) => row.end > now);
  const conflict = () =>
    new ApplicationError(
      "This meeting changed. Reload the available times.",
      409,
    );
  if (input.action === "offer" && !booking) {
    const { start, minutes } = input;
    if (
      typeof start !== "number" ||
      !Number.isSafeInteger(start) ||
      start <= now ||
      start > now + 90 * 86400000 ||
      typeof minutes !== "number" ||
      ![15, 30, 45, 60].includes(minutes)
    )
      throw new ApplicationError(
        "Choose a future meeting within 90 days and a valid duration.",
      );
    const location =
      typeof input.location === "string" ? input.location.trim() : "";
    if (location.length > 100 || /[\x00-\x1f]|https?:|www\.|@/i.test(location))
      throw new ApplicationError(
        "Use a short room or location name without links.",
      );
    const end = start + minutes * 60000;
    if (
      current.length >= 80 ||
      current.some((row) => row.start < end && start < row.end)
    )
      throw new ApplicationError(
        "Time unavailable or the instructor has reached the meeting limit.",
        409,
      );
    return [
      ...current,
      {
        id: revision,
        revision,
        start,
        end,
        roomId,
        ...(location ? { location } : {}),
      },
    ].sort((a, b) => a.start - b.start);
  }
  const slot = current.find(
    (row) => row.id === input.id && row.roomId === roomId,
  );
  if (!slot || slot.revision !== input.revision || slot.start <= now)
    throw conflict();
  if (!booking && input.action === "withdraw")
    return current.filter((row) => row !== slot);
  if (!booking) throw new ApplicationError("Unsupported meeting change.", 400);
  if (input.action === "book") {
    if (slot.booking) throw conflict();
    slot.booking = booking;
  } else if (input.action === "cancel") {
    if (
      slot.booking?.guardian !== booking.guardian ||
      slot.booking.learner !== booking.learner ||
      slot.booking.grant !== booking.grant
    )
      throw conflict();
    delete slot.booking;
  } else throw new ApplicationError("Unsupported booking request.", 400);
  slot.revision = revision;
  return current;
}
