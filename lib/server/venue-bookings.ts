import "server-only";
import {recordChange,reconcilePermissions} from "../domain/permissions";
import { randomUUID } from "node:crypto";
import { editClassroom } from "../classrooms";
import { retryAtomicUpdate } from "../domain/atomic-update";
import { managementScopes,canManageCenterClassroom } from "../domain/center-management";
import {
  changeRooms,
  sameSite,
  type SiteCalendar,
  type Booking,
} from "../domain/room-reservations";
import type { Account } from "./auth/accounts";
import { authorizedManagedRoom } from "./center-management";
import { hasApprovedCenterConsent } from "./consent-links";
import { ApplicationError } from "./errors";
import { kvGet, kvSetNX, kvCompareAndSet } from "./storage";

export async function venueCalendar(
  actor: Account,
  input?: Record<string, unknown>,
) {
  const key = "center-rooms:v1:" + actor.id;
  const empty: SiteCalendar = { rooms: [], bookings: [] };
  const read = () => kvGet<SiteCalendar>(key);
  const write = (update: (state: SiteCalendar) => SiteCalendar) =>
    retryAtomicUpdate<SiteCalendar, SiteCalendar>(
      read,
      (old) => {
        const next = update(old ?? empty);
        return { next, result: next };
      },
      async (old, next) => {
        if(input?.action==="place" && !managementScopes(await authorizedManagedRoom(actor,input.id)).includes("schedule"))
          throw new ApplicationError("Scheduling access required.",403);
        return old ? kvCompareAndSet(key, old, next) : kvSetNX(key, next);
      },
    );
  const detach = async (booking: Booking) => {
    const link = booking.link;
    if (!link) return;
    await editClassroom(link.classId, (room) => {
      const event = room.events?.find((e) => e.id === link.eventId);
      if (
        event?.venue?.id !== booking.id ||
        room.centerManagement?.centerId !== actor.id
      )
        return { changed: false, result: null };
      delete event.venue;
      return { changed: true, result: null };
    }).catch((err) => {
      if (!(err instanceof ApplicationError && err.status === 404)) throw err;
    });
  };
  if (!input) return (await read()) ?? empty;
  const command = (state: SiteCalendar) =>
    changeRooms(state, input, Date.now());
  if(input.action==="place" && !managementScopes(await authorizedManagedRoom(actor,input.id)).includes("schedule"))
    throw new ApplicationError("Scheduling access required.",403);
  if(input.action==="place"&&typeof input.id==="string"){
    const id=input.id;
    const saved=await write(command);
    // Scope checks compare the calendar generation even before cleanup runs.
    // A simultaneous invitation for the new branch must survive this sweep.
    await editClassroom(id,async room=>{
      const placement=saved.placements?.[id];
      if(!placement||room.centerManagement?.centerId!==actor.id||!room.centerStaff?.length||
        (await read())?.placements?.[id]!==placement)return {changed:false,result:null};
      reconcilePermissions(room);
      const stale=room.centerStaff.filter(g=>g.placement!==placement);
      for(const g of stale)if(!g.expiredAt)recordChange(room,actor.id,g.id,"Staff duties","Revoked","Classroom branch changed");
      room.centerStaff=room.centerStaff.filter(g=>g.placement===placement);
      return {changed:stale.length>0,result:null};
    });
    return saved;
  }
  if (input.action === "cancel") {
    const prior = (await read())?.bookings.find((b) => b.id === input.id);
    if (prior?.link) await detach(prior);
    return write((state) => {
      const linked = state.bookings.find((b) => b.id === input.id)?.link;
      if (linked && !prior?.link)
        throw new ApplicationError("Refresh the room calendar.", 409);
      return command(state);
    });
  }
  if (input.action !== "link") return write(command);
  const classroom = await authorizedManagedRoom(actor, input.classId);
  if(!managementScopes(classroom).includes("schedule")) throw new ApplicationError("Scheduling access required.",403);
  const event = classroom.events?.find((e) => e.id === input.eventId);
  if (
    !event?.endsAt ||
    event.venue ||
    event.startsAt !== input.startsAt ||
    event.endsAt !== input.endsAt
  )
    throw new ApplicationError(
      "Choose an unreserved session with current start and end times.",
      409,
    );
  const id = randomUUID(),
    link = { classId: classroom.id, eventId: event.id };
  const reserve = {
    action: "reserve",
    id,
    roomId: input.roomId,
    accessible: input.accessible,
    equipment: input.equipment,
    location: input.location,
    expectedLocation: input.expectedLocation,
    branchId: input.branchId,
    start: Date.parse(event.startsAt),
    end: Date.parse(event.endsAt),
    seats: Math.max(1, classroom.members.length),
  };
  // Claim space before publishing a location. Only the server may mint a linked ID.
  const saved = await write((state) => {
    const next = changeRooms(state, reserve, Date.now());
    const branch = state.branches?.find((b) =>
      b.classIds.includes(classroom.id),
    );
    const room = next.rooms.find((r) => r.id === input.roomId)!;
    if (input.classroomBranchId !== undefined && input.classroomBranchId !== (branch?.id ?? null))
      throw new ApplicationError("Classroom branch changed. Choose a room again.", 409);
    if (branch && !sameSite(branch.location, room.location))
      throw new ApplicationError(
        "Choose a room at this classroom’s branch.",
        409,
      );
    if (
      next.bookings.some(
        (b) => b.link?.classId === classroom.id && b.link.eventId === event.id,
      )
    )
      throw new ApplicationError("This session is already reserved.", 409);
    next.bookings.find((b) => b.id === id)!.link = link;
    return next;
  });
  const venue = saved.rooms.find((r) => r.id === input.roomId)!;
  try {
    await editClassroom(classroom.id, async (latest) => {
      if (
        !canManageCenterClassroom(latest, actor) ||
        latest.centerManagement?.revision !==
          classroom.centerManagement?.revision ||
        !(await hasApprovedCenterConsent(actor.id, latest.teacherId))
      )
        throw new ApplicationError("Classroom access changed.", 403);
      const current = latest.events?.find((e) => e.id === event.id);
      if (
        !current ||
        current.venue ||
        current.startsAt !== event.startsAt ||
        current.endsAt !== event.endsAt ||
        latest.members.length !== classroom.members.length
      )
        throw new ApplicationError(
          "Enrollment or session changed. Refresh the calendar.",
          409,
        );
      current.venue = {
        id,
        name: venue.name,
        location: venue.location,
        capacity: venue.capacity,
      };
      return { changed: true, result: null };
    },async previous=>{
      if(!await hasApprovedCenterConsent(actor.id,previous.teacherId)||!managementScopes(previous).includes("schedule"))
        throw new ApplicationError("Scheduling access required.",403);
    });
    const current = await read();
    if (
      !current?.bookings.some(
        (b) => b.id === id && b.link?.classId === classroom.id,
      )
    )
      throw new ApplicationError("This reservation was cancelled.", 409);
    return current;
  } catch (err) {
    // Compensate only this claim. Never release another booking on a retry.
    await detach(saved.bookings.find((b) => b.id === id)!);
    await write((state) => ({
      ...state,
      bookings: state.bookings.filter((b) => b.id !== id),
    }));
    throw err;
  }
}
