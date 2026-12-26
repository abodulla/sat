import { ApplicationError } from "../server/errors.ts";

type Participant = "instructor" | "family";
export type MeetingAction = {
  id: string;
  text: string;
  proposer: Participant;
  owner: Participant;
  due: string;
  state: "proposed" | "accepted" | "complete";
};
type Booking = {
  guardian: string;
  learner: string;
  grant: string;
  joinedAt?: string;
  agenda?: string[];
  actions?: MeetingAction[];
};
export type Meeting = {
  id: string;
  roomId: string;
  start: number;
  end: number;
  revision: string;
  location?: string;
  office?: boolean;
  booking?: Booking;
  queue?: { learner: string; joinedAt: string }[];
};
export type MeetingView = Omit<Meeting, "booking" | "queue"> & {
  booked: boolean;
  participant?: string;
  waiting?: boolean;
  unavailable?: boolean;
  offered?: boolean;
  agenda?: string[];
  actions?: MeetingAction[];
};
export type Office = {
  id: string;
  name: string;
  teacher: string;
  slots: MeetingView[];
};
const conflict = () =>
  new ApplicationError(
    "This meeting changed. Reload the available times.",
    409,
  );
function note(value: unknown) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > 200 ||
    /[\x00-\x1f]/.test(value)
  )
    throw new ApplicationError("Enter one short item, up to 200 characters.");
  return value.trim();
}
export function changeMeetings(
  rows: Meeting[],
  input: Record<string, unknown>,
  roomId: string,
  revision: string,
  now: number,
  booking?: Booking,
): Meeting[] {
  const current = rows.filter(
    (row) => row.end > now || (row.booking && row.end > now - 30 * 86400000),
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
      current.filter((row) => row.end > now).length >= 80 ||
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
        ...(input.office === true ? { office: true } : {}),
        ...(location ? { location } : {}),
      },
    ].sort((a, b) => a.start - b.start);
  }
  const slot = current.find(
    (row) => row.id === input.id && row.roomId === roomId,
  );
  if (!slot || slot.revision !== input.revision) throw conflict();
  const b = slot.booking;
  const mine =
    !!booking &&
    b?.guardian === booking.guardian &&
    b.learner === booking.learner &&
    b.grant === booking.grant;
  const family = !!booking;
  const office = !!booking && booking.guardian === booking.learner;
  if (family && office !== !!slot.office) throw conflict();
  const side = family ? "family" : "instructor";
  if (
    ["agenda", "propose", "accept", "complete"].includes(String(input.action))
  ) {
    if (!b || (family && !mine)) throw conflict();
    if (input.action === "agenda") {
      if (slot.start <= now || (b.agenda?.length ?? 0) >= 10) throw conflict();
      (b.agenda ??= []).push(note(input.text));
    } else if (input.action === "propose") {
      const { due, owner } = input;
      if (
        (b.actions?.length ?? 0) >= 10 ||
        (owner !== "instructor" && owner !== "family") ||
        typeof due !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(due) ||
        !Number.isFinite(Date.parse(due)) ||
        new Date(due).toISOString().slice(0, 10) !== due ||
        Date.parse(due) + 86400000 <= now ||
        Date.parse(due) > slot.end + 30 * 86400000
      )
        throw new ApplicationError(
          "Select a participant and a due date within 30 days of the meeting.",
        );
      (b.actions ??= []).push({
        id: revision,
        text: note(input.text),
        proposer: side,
        owner,
        due,
        state: "proposed",
      });
    } else {
      const item = b.actions?.find((a) => a.id === input.item);
      if (!item) throw conflict();
      if (
        input.action === "accept" &&
        item.state === "proposed" &&
        item.proposer !== side
      )
        item.state = "accepted";
      else if (
        input.action === "complete" &&
        item.state === "accepted" &&
        item.owner === side
      )
        item.state = "complete";
      else throw conflict();
    }
  } else {
    if (slot.start <= now) throw conflict();
    if (!booking && input.action === "withdraw")
      return current.filter((row) => row !== slot);
    if (!booking) throw new ApplicationError("Unsupported meeting change.");
    const queue = slot.queue ?? [];
    if (input.action === "wait" && office && booking.joinedAt) {
      if (
        mine ||
        (!b && !queue.length) ||
        queue.some((q) => q.learner === booking.learner)
      )
        throw conflict();
      slot.queue = [
        ...queue,
        { learner: booking.learner, joinedAt: booking.joinedAt },
      ];
    } else if (input.action === "leave" && office) {
      if (!queue.some((q) => q.learner === booking.learner)) throw conflict();
      slot.queue = queue.filter((q) => q.learner !== booking.learner);
    } else if (input.action === "book") {
      if (
        b ||
        (office && input.confirm !== true) ||
        (queue.length && queue[0].learner !== booking.learner)
      )
        throw conflict();
      slot.booking = booking;
      if (office) slot.queue = queue.slice(1);
    } else if (input.action === "cancel" && mine) {
      delete slot.booking;
    } else if (input.action === "move" && mine) {
      const other = current.find(
        (row) => row.id === input.to && row.roomId === roomId,
      );
      if (
        !other ||
        other.revision !== input.toRevision ||
        other.start <= now ||
        other.booking ||
        !!other.office !== office ||
        other.queue?.length ||
        input.confirm !== true
      )
        throw conflict();
      other.booking = b;
      other.revision = revision;
      delete slot.booking;
    } else throw conflict();
  }
  slot.revision = revision;
  return current;
}
