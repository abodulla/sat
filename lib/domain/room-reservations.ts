import { ApplicationError } from "../server/errors.ts";
export type RoomResource = {
  id: string;
  name: string;
  location: string;
  capacity: number;
  equipment: string;
  accessible: boolean;
};
export type Booking = {
  id: string;
  link?: { classId: string; eventId: string };
  roomId: string;
  start: number;
  end: number;
  seats: number;
};
export type PlanningEditor = {
  staffId: string;
  connection: string;
  expiresAt: number;
  accepted: boolean;
};
export type Branch = {
  editors?: PlanningEditor[];
  planningHistory?: { actor: string; action: string; target?: string; at: number }[];
  horizon?: 7 | 14 | 30;
  preferencesRevision?: string;
  ownership?:import("./branch-review.ts").Ownership;
  id: string;
  name: string;
  location: string;
  classIds: string[];
};
export const sameSite = (a: string, b: string) =>
  a.trim().normalize("NFKC").toLowerCase() ===
  b.trim().normalize("NFKC").toLowerCase();
export type SiteCalendar = {
  program?:import("./academic-calendar.ts").Program;
  placements?:Record<string,string>;
  branches?: Branch[];
  archivedReviews?:Branch[];
  rooms: RoomResource[];
  bookings: Booking[];
};
export const vacant = (
  state: SiteCalendar,
  id: string,
  start: number,
  end: number,
) =>
  !state.bookings.some(
    (b) => b.roomId === id && b.start < end && start < b.end,
  );
type RoomRequirements = {
  location: string;
  equipment: string;
  accessible: boolean;
  seats: number;
};
function fitsRoom(filter: RoomRequirements) {
  const lower = (s: string) => s.trim().normalize("NFKC").toLowerCase();
  const location = lower(filter.location);
  const equipment = lower(filter.equipment).split(",").map(lower).filter(Boolean);
  return (room: RoomResource) => {
    if (
      room.capacity < filter.seats ||
      (filter.accessible && !room.accessible) ||
      !lower(room.location).includes(location)
    )
      return false;
    const provided = lower(room.equipment).split(",").map(lower);
    return equipment.every((term) => provided.includes(term));
  };
}
export function roomMatches(
  state: SiteCalendar,
  filter: RoomRequirements & {
    start: number;
    end: number;
    freeOnly: boolean;
  },
) {
  return state.rooms
    .filter(fitsRoom(filter))
    .map((room) => ({
      ...room,
      free: vacant(state, room.id, filter.start, filter.end),
    }))
    .filter((r) => !filter.freeOnly || r.free)
    .sort(
      (a, b) =>
        Number(b.free) - Number(a.free) ||
        a.capacity - b.capacity ||
        a.name.localeCompare(b.name),
    );
}
function text(s: unknown, max = 80) {
  if (
    typeof s !== "string" ||
    !s.trim() ||
    s.length > max ||
    /[\x00-\x1f]/.test(s)
  )
    throw new ApplicationError("Check the room details.");
  return s.trim();
}
const size = (n: unknown) => {
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > 1000)
    throw new ApplicationError("Use a whole number of seats from 1 to 1,000.");
  return n;
};
export function changeRooms(
  state: SiteCalendar,
  input: Record<string, unknown>,
  now: number,
): SiteCalendar {
  const id = input.id;
  if (typeof id !== "string" || !/^[a-f0-9]{8}-[a-f0-9-]{27}$/i.test(id))
    throw new ApplicationError("Invalid request ID.");
  const rooms = state.rooms;
  const bookings = state.bookings.filter((b) => b.end > now);
  const branches = state.branches ?? [];
  if (input.action === "addBranch") {
    const name = text(input.name),
      location = text(input.location);
    if (
      branches.length >= 100 ||
      branches.some(
        (b) =>
          b.id === id ||
          sameSite(name, b.name) ||
          sameSite(location, b.location),
      )
    )
      throw new ApplicationError(
        "Choose a unique branch name and location. The limit is 100.",
        409,
      );
    return {
      ...state,
      bookings,
      branches: [...branches, { id, name, location, classIds: [] }],
    };
  }
  if (input.action === "removeBranch") {
    if (branches.find((b) => b.id === id)?.classIds.length)
      throw new ApplicationError(
        "Unassign classrooms before removing a branch.",
        409,
      );
    return {
      ...state,
      bookings,
      ...(branches.some(b=>b.id===id&&b.ownership)?{archivedReviews:[...(state.archivedReviews??[]),...branches.filter(b=>b.id===id)]}:{}),
      branches: branches.filter((b) => b.id !== id),
    };
  }
  if(input.action==="place"&&state.program?.exams.some(e=>e.release>now&&e.seats.some(s=>s.classId===id)))throw new ApplicationError("Release exam seating before moving this class.",409);
  if (input.action === "place") {
    if (
      input.branchId !== null &&
      !branches.some((b) => b.id === input.branchId)
    )
      throw new ApplicationError("Choose a branch.");
    if (bookings.some((b) => b.link?.classId === id))
      throw new ApplicationError(
        "Cancel linked bookings before moving this classroom.",
        409,
      );
    return {
      ...state,
      bookings,
      placements:(branches.find(b=>b.classIds.includes(id))?.id??null)===input.branchId
        ? state.placements : {...state.placements,[id]:crypto.randomUUID()},
      branches: branches.map((b) => ({
        ...b,
        classIds: [
          ...b.classIds.filter((c) => c !== id),
          ...(input.branchId === b.id ? [id] : []),
        ],
      })),
    };
  }
  if (input.action === "add") {
    if (typeof input.accessible !== "boolean")
      throw new ApplicationError("Specify accessibility.");
    const room = {
      id,
      name: text(input.name),
      location: text(input.location),
      capacity: size(input.capacity),
      accessible: input.accessible,
      equipment: input.equipment === "" ? "" : text(input.equipment, 200),
    };
    const previous = rooms.find((r) => r.id === id);
    if (previous && JSON.stringify(previous) === JSON.stringify(room))
      return state;
    if (
      rooms.length >= 200 ||
      previous ||
      rooms.some(
        (r) =>
          r.name.toLowerCase() === room.name.toLowerCase() &&
          r.location.toLowerCase() === room.location.toLowerCase(),
      )
    )
      throw new ApplicationError(
        "Room already exists or room limit reached.",
        409,
      );
    return { ...state, rooms: [...rooms, room], bookings };
  }
  if(input.action==="cancel"&&state.program?.exams.some(e=>e.release>now&&e.seats.some(s=>s.booking===id)))throw new ApplicationError("Release exam seating before cancelling this booking.",409);

  if (input.action === "cancel")
    return { ...state, rooms, bookings: bookings.filter((b) => b.id !== id) };
  if (input.action === "remove") {
    if (bookings.some((b) => b.roomId === id))
      throw new ApplicationError("Cancel active bookings first.", 409);
    return { ...state, rooms: rooms.filter((r) => r.id !== id), bookings };
  }
  const room = rooms.find((r) => r.id === input.roomId);
  if (!room || input.action !== "reserve")
    throw new ApplicationError("Choose an existing room.");
  const { start, end } = input;
  const seats = size(input.seats);
  if (
    typeof start !== "number" ||
    typeof end !== "number" ||
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    end <= start ||
    end - start > 86400000 ||
    start > now + 366 * 86400000 ||
    seats > room.capacity
  )
    throw new ApplicationError("Choose a valid time and capacity.");
  // Validate inside every atomic retry, including when the search matched
  // multiple branches. A matching alternative still requires a new choice.
  const { accessible = false, equipment = "", location = "" } = input;
  if (typeof accessible !== "boolean")
    throw new ApplicationError("Specify accessibility.");
  const suitable = fitsRoom({
    seats,
    accessible,
    equipment: equipment === "" ? "" : text(equipment, 200),
    location: location === "" ? "" : text(location),
  });
  const branch = branches.find((b) => sameSite(b.location, room.location));
  if (
    !suitable(room) ||
    (input.expectedLocation !== undefined && !sameSite(text(input.expectedLocation), room.location)) ||
    (input.branchId !== undefined && input.branchId !== (branch?.id ?? null))
  )
    throw new ApplicationError(
      "The room no longer meets the location, accessibility or equipment requirements. Refresh rooms and choose again.",
      409,
    );
  const next = { id, roomId: room.id, start, end, seats };
  const existing = bookings.find((b) => b.id === id);
  if (existing && JSON.stringify(next) === JSON.stringify(existing))
    return state;
  if (start < now) throw new ApplicationError("Choose a future start.");
  if (
    existing ||
    bookings.length >= 2000 ||
    !vacant(state, room.id, start, end)
  )
    throw new ApplicationError(
      "Reservation conflict or booking limit reached. Refresh the calendar.",
      409,
    );
  return { ...state, rooms, bookings: [...bookings, next] };
}
