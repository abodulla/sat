"use client";
import { DateInput } from "@/components/molecules/DateInput";
import { ClassroomVenues } from "./ClassroomVenues";
import { ReviewedDraft } from "@/features/academy/ReviewedDraft";
import { useCallback, useEffect, useRef, useState } from "react";
import { takeRoomIntent } from "./room-intent";
import { request } from "@/lib/client/api";
import { roomMatches, sameSite, vacant, type SiteCalendar } from "@/lib/domain/room-reservations";

export function RoomCalendar({
  accountId,
  onScheduleChange,
}: {
  accountId: string;
  onScheduleChange: () => void;
}) {
  const [state, setState] = useState<SiteCalendar | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [location, setLocation] = useState(""),
    [equipment, setEquipment] = useState("");
  const [start, setStart] = useState(""),
    [end, setEnd] = useState("");
  const [seats, setSeats] = useState("1");
  const [accessible, setAccessible] = useState(false),
    [freeOnly, setFreeOnly] = useState(false);
  const from = Date.parse(start),
    to = Date.parse(end);
  const [invalidStart, setInvalidStart] = useState(false);
  const [invalidEnd, setInvalidEnd] = useState(false);
  const valid = !invalidStart && !invalidEnd && from >= Date.now() && to > from && to - from <= 86400000;
  const inProgress = useRef(false);
  const url = "/api/center/rooms";
  const sync = useCallback(
    async (input?: object) => {
      if (inProgress.current) return;
      inProgress.current = true;
      setBusy(true);
      setError("");
      try {
        setState(
          await request<SiteCalendar>(url, input ? "POST" : "GET", input, {
            accountId,
            timeoutMs: 15000,
          }),
        );
        if (input && "action" in input && (input.action === "link" || input.action === "cancel"))
          onScheduleChange();
        return true;
      } catch (e) {
        setError((e as Error).message);
        return false;
      } finally {
        setBusy(false);
        inProgress.current = false;
      }
    },
    [accountId, onScheduleChange],
  );
  useEffect(() => {
    void sync();
  }, [sync]);
  const panel = useRef<HTMLDetailsElement>(null);
  const [preferredRoom, prefer] = useState("");
  useEffect(() => {
    if (!state || !panel.current) return;
    const target = takeRoomIntent(accountId);
    if (!target) return;
    panel.current.open = true;
    panel.current.querySelector("summary")?.focus();
    const branch = state.branches?.find(b => b.id === target.branch);
    if (target.branch && !branch) {
      setError("The selected branch is no longer available. Check the current locations.");
      return;
    }
    const room = state.rooms.find(r => r.id === target.room);
    if (target.room && (!room || (branch && !sameSite(branch.location, room.location)))) {
      setError("The selected room is no longer at this location. Check the latest room list.");
      return;
    }
    setLocation(room?.location ?? branch?.location ?? "");
    if (!target.start || target.start <= Date.now()) return;
    if (room && !vacant(state, room.id, target.start, target.start + 3_600_000)) {
      setError("This room is no longer available for that hour. Review the remaining options.");
    } else if (room) {
      prefer(room.id);
    }
    const localInput = (ms: number) =>
      new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
    setStart(localInput(target.start));
    setEnd(localInput(target.start + 3_600_000));
    setFreeOnly(true);
  }, [state, accountId]);
  const matches = state
    ? roomMatches(state, {
        location,
        equipment,
        accessible,
        seats: Number(seats),
        start: from,
        end: to,
        freeOnly: valid && freeOnly,
      })
    : [];
  if (preferredRoom) matches.sort((a, b) => Number(b.id === preferredRoom) - Number(a.id === preferredRoom));
  return (
    <details
      ref={panel}
      className="card"
      style={{ marginBlock: 16, overflowWrap: "anywhere" }}
    >
      <summary style={{ cursor: "pointer", fontWeight: 700 }}>
        Rooms and reservations
      </summary>
      {state && state.rooms.length > 0 && (
        <ReviewedDraft
          key={JSON.stringify(state)}
          accountId={accountId}
          kind="rooms"
        />
      )}
      <p>
        Reserve a room independently or link it to a scheduled class. Times use this device’s time zone.
      </p>
      <button
        type="button"
        className="btn secondary small"
        disabled={busy}
        onClick={() => void sync()}
      >
        Refresh rooms
      </button>
      {busy && <p role="status">Updating rooms…</p>}
      {error && <p role="alert">{error}</p>}
      {state && (
        <>
          <details style={{ marginBlock: 12 }}>
            <summary>Add a room</summary>
            <form
              className="form-grid"
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const values = new FormData(form);
                if (
                  await sync({
                    action: "add",
                    id: crypto.randomUUID(),
                    name: values.get("name"),
                    location: values.get("location"),
                    capacity: Number(values.get("capacity")),
                    equipment: values.get("equipment"),
                    accessible: values.has("accessible"),
                  })
                )
                  form.reset();
              }}
            >
              <label className="field">
                Room name
                <input name="name" required maxLength={80} />
              </label>
              <label className="field">
                Branch or location
                <input name="location" required maxLength={80} />
              </label>
              <label className="field">
                Capacity
                <input
                  name="capacity"
                  required
                  type="number"
                  min={1}
                  max={1000}
                />
              </label>
              <label className="field">
                Equipment, separated by commas
                <input name="equipment" maxLength={200} />
              </label>
              <label>
                <input name="accessible" type="checkbox" /> Step-free access
              </label>
              <button className="btn primary" disabled={busy}>
                Save room
              </button>
            </form>
          </details>
          <ClassroomVenues
            accountId={accountId}
            state={state}
            busy={busy}
            sync={sync}
          />
          {state.rooms.length === 0 ? (
            <p>Add a room to check availability.</p>
          ) : (
            <>
              <div className="form-grid">
                <label className="field">
                  Location
                  <input
                    maxLength={80}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                  />
                </label>
                <label className="field">
                  Required equipment, separated by commas
                  <input
                    maxLength={200}
                    value={equipment}
                    onChange={(e) => setEquipment(e.target.value)}
                  />
                </label>
                <label className="field">
                  Seats needed
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={seats}
                    onChange={(e) => setSeats(e.target.value)}
                  />
                </label>
                <label className="field">
                  Reservation start
                  <DateInput
                    withTime
                    value={start} onInvalidChange={setInvalidStart}
                    onChange={setStart}
                  />
                </label>
                <label className="field">
                  Reservation end
                  <DateInput
                    withTime
                    value={end} onInvalidChange={setInvalidEnd}
                    onChange={setEnd}
                  />
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={accessible}
                    onChange={(e) => setAccessible(e.target.checked)}
                  />{" "}
                  Step-free only
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={freeOnly}
                    disabled={!valid}
                    onChange={(e) => setFreeOnly(e.target.checked)}
                  />{" "}
                  Available only
                </label>
              </div>
              {!valid && (
                <p>
                  Choose a future interval of up to 24 hours to see availability.
                </p>
              )}
              <p role="status">
                {matches.length} matching rooms · {matches[0]?.id === preferredRoom ? "Selected room first" : "Smallest available fit first"}
              </p>
              {!matches.length&&<p role="status">{!state.rooms.length?"Add a room to start searching.":!state.rooms.some(r=>r.capacity>=Number(seats))?"The requested group is larger than every room. Reduce the seat count.":!state.rooms.some(r=>r.capacity>=Number(seats)&&(!accessible||r.accessible))?"No step-free room has enough seats. Try another site.":freeOnly&&roomMatches(state,{location,equipment,seats:Number(seats),accessible,freeOnly:false,start:from,end:to}).length?"Matching rooms are booked. Try a different time.":"No room matches this combination of location, equipment and capacity. Broaden the location or remove an equipment filter."}</p>}
              {matches.map((r) => (
                <article key={r.id} style={{ marginBlock: 14 }}>
                  <strong>
                    {r.name} · {r.location}
                  </strong>
                  <p>
                    {r.capacity} seats {r.accessible ? "· Step-free" : ""}{" "}
                    {r.equipment && "· " + r.equipment}
                  </p>
                  <div className="role-actions">
                    <button
                      className="btn secondary small"
                      disabled={
                        busy ||
                        !valid ||
                        !r.free ||
                        !Number.isInteger(Number(seats)) ||
                        Number(seats) < 1
                      }
                      onClick={() => {
                        if (
                          confirm(
                            "Reserve " +
                              r.name + " at " + r.location +
                              " for " + seats + " seat(s)" +
                              (accessible ? " with step-free access" : "") +
                              (equipment.trim() ? " and equipment (" + equipment.trim() + ")" : "") +
                              " from " +
                              new Date(from).toLocaleString("en-US") +
                              " to " +
                              new Date(to).toLocaleString("en-US") +
                              "?",
                          )
                        )
                          void sync({
                            action: "reserve",
                            id: crypto.randomUUID(),
                            roomId: r.id,
                            accessible,
                            equipment: equipment.trim(),
                            location: location.trim(),
                            expectedLocation: r.location,
                            branchId: state.branches?.find((b) =>
                              sameSite(b.location, r.location),
                            )?.id ?? null,
                            start: from,
                            end: to,
                            seats: Number(seats),
                          });
                      }}
                    >
                      {valid && !r.free ? "Time conflict" : "Reserve room"}
                    </button>
                    <button
                      className="btn ghost small"
                      disabled={busy}
                      onClick={() => {
                        if (
                          confirm("Remove " + r.name + " from the room list?")
                        )
                          void sync({ action: "remove", id: r.id });
                      }}
                    >
                      Remove room
                    </button>
                  </div>
                </article>
              ))}
              <h4>Active and upcoming bookings</h4>
              {state.bookings
                .filter((b) => b.end > Date.now())
                .sort((a, b) => a.start - b.start)
                .map((b) => (
                  <div className="role-list-item" key={b.id}>
                    <span>
                      {state.rooms.find((r) => r.id === b.roomId)?.name} ·{" "}
                      {b.link && <strong>Class session · </strong>}
                      {b.seats} seats · {new Date(b.start).toLocaleString("en-US")} –{" "}
                      {new Date(b.end).toLocaleString("en-US")}
                    </span>
                    <button
                      type="button"
                      className="btn ghost small"
                      disabled={busy}
                      onClick={() => {
                        if (confirm("Cancel this room reservation?"))
                          void sync({ action: "cancel", id: b.id });
                      }}
                    >
                      Cancel booking
                    </button>
                  </div>
                ))}
              {!state.bookings.some((b) => b.end > Date.now()) && (
                <p>No current reservations.</p>
              )}
            </>
          )}
        </>
      )}
    </details>
  );
}
