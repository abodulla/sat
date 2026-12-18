import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { changeRooms, roomMatches } from "../lib/domain/room-reservations.ts";

test("reservations use half-open intervals and filter equipment, location, accessibility and capacity", () => {
  const room = {
    id: randomUUID(),
    action: "add",
    name: "A",
    location: "North",
    capacity: 14,
    equipment: "screen, speakers",
    accessible: true,
  };
  const state = changeRooms({ rooms: [], bookings: [] }, room, 0);
  const booking = {
    action: "reserve",
    roomId: room.id,
    start: 100,
    end: 300,
    id: randomUUID(),
    seats: 14,
  };
  const booked = changeRooms(state, booking, 0);
  assert.equal(changeRooms(booked, booking, 0), booked);
  assert.throws(
    () => changeRooms(booked, { ...booking, id: randomUUID() }, 0),
    /conflict/,
  );
  assert.throws(
    () => changeRooms(state, { ...booking, seats: 15 }, 0),
    /capacity/,
  );
  const filters = {
    start: 300,
    end: 400,
    location: "north",
    equipment: "Screen, Speakers",
    seats: 14,
    accessible: true,
    freeOnly: true,
  };
  assert.equal(roomMatches(booked, filters).length, 1);
  for (const filter of [
    { start: 299 },
    { equipment: "screen, mic" },
    { location: "south" },
    { seats: 15 },
  ]) {
    assert.equal(roomMatches(booked, { ...filters, ...filter }).length, 0);
  }
  assert.equal(
    roomMatches({ ...booked, rooms: [{ ...room, accessible: false }] }, filters)
      .length,
    0,
  );
  assert.equal(
    changeRooms(booked, { action: "cancel", id: booking.id }, 0).bookings
      .length,
    0,
  );
});
