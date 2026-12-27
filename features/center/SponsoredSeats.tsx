"use client";
import { SeatPlanning } from "./SeatPlanning";
import { useState } from "react";
import { useScopedResource } from "@/features/connections/useScopedResource";
import type { ManagedClassroomView } from "@/lib/domain/center-management";
import type { SeatView } from "@/lib/domain/sponsored-seats";

export function SponsoredSeats({
  accountId,
  center,
  room,
}: {
  accountId: string;
  center?: string;
  room?: ManagedClassroomView;
}) {
  const [open, set] = useState(false);

  return (
    <details
      className="card"
      onToggle={(e) => set(e.currentTarget.open)}
      style={{ minWidth: 0, overflowWrap: "anywhere" }}
    >
      <summary style={{ cursor: "pointer" }}>Sponsored study seats</summary>
      {open && <SeatEditor accountId={accountId} center={center} room={room} />}
    </details>
  );
}
function SeatEditor({
  accountId,
  center,
  room,
}: {
  accountId: string;
  center?: string;
  room?: ManagedClassroomView;
}) {
  const { value, error, busy, update } = useScopedResource<SeatView>(
    accountId,
    "/api/center/seats" +
      (center ? "?center=" + encodeURIComponent(center) : ""),
  );
  const [reason,setReason]=useState("");
  const [notice, set] = useState("");
  async function save(data: object) {
    if(reason.trim().length<4){set("Enter the reason before changing study access.");return;}
    if (!value || !confirm("Confirm this change to study access?")) return;
    if (await update({ ...data, expected: value.revision, reason })) {
      setReason("");
      set("Allocation updated.");
    }
  }
  const refresh = (
    <button
      className="btn secondary small"
      onClick={() => void update()}
      disabled={busy}
    >
      Reload seats
    </button>
  );
  if (!value)
    return (
      <>
        {refresh}
        <p role="status">{error || "Loading seats…"}</p>
      </>
    );
  const { count, until, limits } = value.budget;
  const current = until > Date.now();
  return (
    <div style={{ display: "grid", gap: 10, marginBlock: 12 }}>
      <p>
        Enhances hourly study limits without changing payment records or
        bypassing plan restrictions.
      </p>
      <p>
        Seats in use{" "}
        <bdi>
          {value.used}/{current ? count : 0}
        </bdi>{" "}
        ·{" "}
        {current
          ? new Date(until).toLocaleString("en-US",{dateStyle:"medium",timeStyle:"long"})
          : "No active allocation"}
      </p>
      {current && (
        <p>
          Tutor {limits.tutor} · Agent {limits.agent} · Coach {limits.coach}
        </p>
      )}
      {room && !value.primary && <SeatPlanning ledgerRevision={value.revision} account={accountId} refresh={update} />}
      <details>
        <summary>Seat change history</summary>
        {!value.history.length && <p>No changes yet.</p>}
        {value.history.slice().reverse().map((entry,i)=><p key={i}>
          {new Date(entry.at).toLocaleString("en-US")} · {entry.actor} · {entry.action} · {entry.reason??"Earlier allocation"}
        </p>)}
      </details>
      <label className="field">Reason for seat change (4–250 characters, no personal data)
        <input maxLength={250} value={reason} onChange={e=>setReason(e.target.value)}/>
      </label>
      {value.primary && (
        <form
          key={value.revision}
          className="form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            const n = (k: string) => Number(form.get(k));
            if (
              !n("count") &&
              value.used &&
              !confirm("End every active seat at this center immediately?")
            )
              return;
            void save({
              action: "provision",
              days: n("days"),
              count: n("count"),
              limits: {
                tutor: n("tutor"),
                agent: n("agent"),
                coach: n("coach"),
              },
            });
          }}
        >
          <label className="field">
            Seat limit (0 ends access)
            <input
              name="count"
              type="number"
              required
              min={0}
              max={1000}
              defaultValue={current ? count : 0}
            />
          </label>
          <label className="field">
            Days from today
            <input name="days" type="number" min={1} max={366} required />
          </label>
          {(["tutor", "agent", "coach"] as const).map((k, i) => (
            <label key={k} className="field">
              {k + " per hour"}
              <input
                type="number"
                name={k}
                required
                min={0}
                max={120}
                defaultValue={limits[k]}
              />
            </label>
          ))}
          <button type="submit" disabled={busy} className="btn primary small">
            Set allocation
          </button>
        </form>
      )}
      {room && current && (
        <>
          {room.members.map((m) => {
            const seat = value.seats.find((s) => s.learner === m.id);
            return (
              <div key={m.id}>
                <bdi>{m.name}</bdi>{" "}
                {seat && seat.classroom !== room.id ? (
                  "Sponsored in another class"
                ) : (
                  <button
                    className="btn secondary small"
                    disabled={busy || (!seat && value.used >= count)}
                    onClick={() =>
                      void save(
                        seat
                          ? { action: "release", seat: seat.id }
                          : {
                              action: "grant",
                              learner: m.id,
                              classroom: room.id,
                            },
                      )
                    }
                  >
                    {seat ? "Release seat" : "Assign seat"}
                  </button>
                )}
              </div>
            );
          })}
          {value.seats
            .filter((s) => !s.learner)
            .map((s) => (
              <button
                key={s.id}
                disabled={busy}
                className="btn secondary small"
                onClick={() => void save({ action: "release", seat: s.id })}
              >
                Release inactive seat {s.id.slice(-6)}
              </button>
            ))}
        </>
      )}
      {notice && <p role="status">{notice}</p>}
      {refresh}
    </div>
  );
}
