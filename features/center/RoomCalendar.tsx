"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { ClassroomVenues } from "./ClassroomVenues";
import { ReviewedDraft } from "@/features/academy/ReviewedDraft";
import { useCallback, useEffect, useRef, useState } from "react";
import { request } from "@/lib/client/api";
import { roomMatches, type SiteCalendar } from "@/lib/domain/room-reservations";

export function RoomCalendar({ accountId }: { accountId: string }) {
  const { t: ui } = useInterfaceLanguage();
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
  const valid = from >= Date.now() && to > from && to - from <= 86400000;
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
        return true;
      } catch (e) {
        setError((e as Error).message);
        return false;
      } finally {
        setBusy(false);
        inProgress.current = false;
      }
    },
    [accountId],
  );
  useEffect(() => {
    void sync();
  }, [sync]);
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
  return (
    <details
      className="card"
      style={{ marginBlock: 16, overflowWrap: "anywhere" }}
    >
      <summary style={{ cursor: "pointer", fontWeight: 700 }}>
        {ui("Rooms and reservations")}
      </summary>
      {state && state.rooms.length > 0 && (
        <ReviewedDraft
          key={JSON.stringify(state)}
          accountId={accountId}
          kind="rooms"
        />
      )}
      <p>
        {ui("Reserve a room independently or link it to a scheduled class. Times use this device’s time zone.")}
      </p>
      <button
        type="button"
        className="btn secondary small"
        disabled={busy}
        onClick={() => void sync()}
      >
        {ui("Refresh rooms")}
      </button>
      {busy && <p role="status">{ui("Updating rooms…")}</p>}
      {error && <p role="alert">{error}</p>}
      {state && (
        <>
          <details style={{ marginBlock: 12 }}>
            <summary>{ui("Add a room")}</summary>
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
                {ui("Room name")}
                <input name="name" required maxLength={80} />
              </label>
              <label className="field">
                {ui("Branch or location")}
                <input name="location" required maxLength={80} />
              </label>
              <label className="field">
                {ui("Capacity")}
                <input
                  name="capacity"
                  required
                  type="number"
                  min={1}
                  max={1000}
                />
              </label>
              <label className="field">
                {ui("Equipment, separated by commas")}
                <input name="equipment" maxLength={200} />
              </label>
              <label>
                <input name="accessible" type="checkbox" /> {ui("Step-free access")}
              </label>
              <button className="btn primary" disabled={busy}>
                {ui("Save room")}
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
            <p>{ui("Add a room to check availability.")}</p>
          ) : (
            <>
              <div className="form-grid">
                <label className="field">
                  {ui("Location")}
                  <input
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                  />
                </label>
                <label className="field">
                  {ui("Required equipment, separated by commas")}
                  <input
                    value={equipment}
                    onChange={(e) => setEquipment(e.target.value)}
                  />
                </label>
                <label className="field">
                  {ui("Seats needed")}
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={seats}
                    onChange={(e) => setSeats(e.target.value)}
                  />
                </label>
                <label className="field">
                  {ui("Reservation start")}
                  <input
                    type="datetime-local"
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                  />
                </label>
                <label className="field">
                  {ui("Reservation end")}
                  <input
                    type="datetime-local"
                    value={end}
                    onChange={(e) => setEnd(e.target.value)}
                  />
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={accessible}
                    onChange={(e) => setAccessible(e.target.checked)}
                  />{" "}
                  {ui("Step-free only")}
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={freeOnly}
                    disabled={!valid}
                    onChange={(e) => setFreeOnly(e.target.checked)}
                  />{" "}
                  {ui("Available only")}
                </label>
              </div>
              {!valid && (
                <p>
                  {ui("Choose a future interval of up to 24 hours to see availability.")}
                </p>
              )}
              <p role="status">
                {matches.length} {ui("matching rooms · Smallest available fit first")}
              </p>
              {matches.map((r) => (
                <article key={r.id} style={{ marginBlock: 14 }}>
                  <strong>
                    {r.name} · {r.location}
                  </strong>
                  <p>
                    {r.capacity} {ui("seats")} {r.accessible ? ui("· Step-free") : ""}{" "}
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
                              r.name +
                              " from " +
                              new Date(from).toLocaleString() +
                              " to " +
                              new Date(to).toLocaleString() +
                              "?",
                          )
                        )
                          void sync({
                            action: "reserve",
                            id: crypto.randomUUID(),
                            roomId: r.id,
                            start: from,
                            end: to,
                            seats: Number(seats),
                          });
                      }}
                    >
                      {valid && !r.free ? ui("Time conflict") : ui("Reserve room")}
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
                      {ui("Remove room")}
                    </button>
                  </div>
                </article>
              ))}
              <h4>{ui("Active and upcoming bookings")}</h4>
              {state.bookings
                .filter((b) => b.end > Date.now())
                .sort((a, b) => a.start - b.start)
                .map((b) => (
                  <div className="role-list-item" key={b.id}>
                    <span>
                      {state.rooms.find((r) => r.id === b.roomId)?.name} ·{" "}
                      {b.link && <strong>{ui("Class session ·")} </strong>}
                      {b.seats} {ui("seats ·")} {new Date(b.start).toLocaleString()} –{" "}
                      {new Date(b.end).toLocaleString()}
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
                      {ui("Cancel booking")}
                    </button>
                  </div>
                ))}
              {!state.bookings.some((b) => b.end > Date.now()) && (
                <p>{ui("No current reservations.")}</p>
              )}
            </>
          )}
        </>
      )}
    </details>
  );
}
