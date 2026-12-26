"use client";
import { BranchOwnership } from "./BranchOwnership";
import { useState } from "react";
import { useScopedResource } from "@/features/connections/useScopedResource";
import type {
  CenterProposalView,
  ManagedClassroomView,
} from "@/lib/domain/center-management";
import {
  sameSite,
  roomMatches,
  type SiteCalendar,
} from "@/lib/domain/room-reservations";

type Props = {
  accountId: string;
  state: SiteCalendar;
  busy: boolean;
  sync: (input: object) => Promise<boolean | undefined>;
};
export function ClassroomVenues(props: Props) {
  const { accountId, state, busy, sync } = props;
  const branches = state.branches ?? [];
  const [selected, select] = useState("");
  const list = useScopedResource<{ proposals: CenterProposalView[] }>(
    accountId,
    "/api/center/classrooms",
  );
  const classes =
    list.value?.proposals.filter(
      (c) =>
        c.connectionApproved &&
        c.management?.status === "active" &&
        (!c.management.scopes || c.management.scopes.includes("schedule")),
    ) ?? [];
  const room = classes.find((c) => c.id === selected);
  return (
    <section>
      <h3>Branches and classroom bookings</h3>
      <BranchOwnership accountId={accountId} />
      <details>
        <summary>Add a branch</summary>
        <form
          className="form-grid"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const data = new FormData(form);
            if (
              await sync({
                action: "addBranch",
                id: crypto.randomUUID(),
                name: data.get("name"),
                location: data.get("location"),
              })
            )
              form.reset();
          }}
        >
          <label className="field">
            Branch name
            <input name="name" required maxLength={80} />
          </label>
          <label className="field">
            Location as entered for rooms
            <input
              name="location"
              list="venue-locations"
              required
              maxLength={80}
            />
          </label>
          <datalist id="venue-locations">
            {[...new Set(state.rooms.map((r) => r.location))].map((l) => (
              <option key={l} value={l} />
            ))}
          </datalist>
          <button disabled={busy} className="btn primary">
            Save branch
          </button>
        </form>
      </details>
      {branches.map((b) => {
        const rooms = state.rooms.filter((r) =>
          sameSite(r.location, b.location),
        );
        const bookings = state.bookings.filter(
          (a) => a.end > Date.now() && rooms.some((r) => r.id === a.roomId),
        );
        return (
          <article key={b.id} style={{ marginBlock: 12 }}>
            <strong>
              {b.name} · {b.location}
            </strong>
            <p>
              Rooms {rooms.length} · Seats{" "}
              {rooms.reduce((n, r) => n + r.capacity, 0)} · Classes{" "}
              {b.classIds.length} · Bookings {bookings.length}
            </p>

            {b.classIds.map((id) => (
              <div key={id}>
                {classes.find((c) => c.id === id)?.name ?? "Unavailable class"}{" "}
                <button
                  type="button"
                  className="btn ghost small"
                  disabled={busy || !list.value}
                  onClick={() =>
                    void sync({ action: "place", id, branchId: null })
                  }
                >
                  Unassign
                </button>
              </div>
            ))}
            {!b.classIds.length && (
              <button
                type="button"
                className="btn ghost small"
                disabled={busy}
                onClick={() => {
                  if (confirm("Remove this branch?"))
                    void sync({ action: "removeBranch", id: b.id });
                }}
              >
                Remove branch
              </button>
            )}
          </article>
        );
      })}
      {list.error ? (
        <p role="alert">
          {list.error}{" "}
          <button type="button" onClick={() => void list.update()}>
            Retry
          </button>
        </p>
      ) : !list.value ? (
        <p role="status">Loading classrooms…</p>
      ) : !classes.length ? (
        <p>
          To book a session, obtain your instructor’s classroom management
          approval.
        </p>
      ) : (
        <label className="field">
          Managed classroom for booking
          <select
            value={room?.id ?? ""}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">Choose a classroom</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.instructorName}
              </option>
            ))}
          </select>
        </label>
      )}
      {room && <p role="status" style={{overflowWrap:"anywhere"}}>Selected classroom · {room.name} · {room.instructorName}</p>}
      {room && <Sessions {...props} id={room.id} key={room.id} />}
    </section>
  );
}
function Sessions({
  state,
  accountId,
  busy,
  sync,
  id,
}: Props & { id: string }) {
  const data = useScopedResource<{ classroom: ManagedClassroomView }>(
    accountId,
    "/api/center/classrooms/" + id,
  );
  const room = data.value?.classroom;
  const branch = state.branches?.find((b) => b.classIds.includes(id));
  const [which, pick] = useState("");
  const options =
    room?.events.filter(
      (e) =>
        e.endsAt &&
        Date.parse(e.startsAt) > Date.now() &&
        Date.parse(e.endsAt) - Date.parse(e.startsAt) <= 86400000 &&
        !state.bookings.some(
          (b) => b.link?.classId === id && b.link.eventId === e.id,
        ),
    ) ?? [];
  const event = options.find((e) => e.id === which);
  const [equipment, setEquipment] = useState("");
  const [accessible, setAccessible] = useState(false);
  const [venueId, chooseVenue] = useState("");
  const venues =
    event && room
      ? roomMatches(state, {
          location: branch?.location ?? "",
          seats: Math.max(1, room.members.length),
          equipment,
          accessible,
          freeOnly: true,
          start: Date.parse(event.startsAt),
          end: Date.parse(event.endsAt!),
        }).filter((v) => !branch || sameSite(branch.location, v.location))
      : [];
  const selected = venues.find((v) => v.id === venueId);
  if (!room)
    return data.error ? (
      <p role="alert">
        {data.error} <button onClick={() => void data.update()}>Refresh</button>
      </p>
    ) : (
      <p role="status">Loading…</p>
    );
  return (
    <>
      {!!state.branches?.length && (
        <form
          className="form-grid"
          key={branch?.id ?? "none"}
          onSubmit={(e) => {
            e.preventDefault();
            void sync({
              action: "place",
              id,
              branchId: new FormData(e.currentTarget).get("branch") || null,
            });
          }}
        >
          <label className="field">
            Branch
            <select name="branch" defaultValue={branch?.id ?? ""}>
              <option value="">No branch</option>
              {state.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <button className="btn secondary" disabled={busy}>
            Save classroom location
          </button>
        </form>
      )}
      {options.length ? (
        <label className="field">
          Scheduled session
          <select
            value={event?.id ?? ""}
            onChange={(e) => {
              pick(e.target.value);
              chooseVenue("");
            }}
          >
            <option value="">Choose a session</option>
            {options.map((e) => (
              <option key={e.id} value={e.id}>
                {e.title} · {new Date(e.startsAt).toLocaleString("en-US")} –{" "}
                {new Date(e.endsAt!).toLocaleString("en-US")}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p>
          Add an unreserved future session with start and end times, up to one
          day long.
        </p>
      )}
      {event && (
        <fieldset disabled={busy}>
          <legend>Session requirements</legend>
          <label className="field">
            Equipment for this session, separated by commas
            <input
              value={equipment}
              maxLength={200}
              onChange={(e) => {
                setEquipment(e.target.value);
                chooseVenue("");
              }}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={accessible}
              onChange={(e) => {
                setAccessible(e.target.checked);
                chooseVenue("");
              }}
            />{" "}
            Require step-free access for this session
          </label>
        </fieldset>
      )}
      {event &&
        (!venues.length ? (
          <p role="status">
            No free room matches the roster, branch and session requirements.
            Review the equipment or choose another time.
          </p>
        ) : (
          <form
            className="form-grid"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!selected) return;
              if (
                await sync({
                  action: "link",
                  accessible,
                  equipment: equipment.trim(),
                  expectedLocation: selected.location,
                  branchId:
                    state.branches?.find((b) =>
                      sameSite(b.location, selected.location),
                    )?.id ?? null,
                  classroomBranchId: branch?.id ?? null,
                  classId: id,
                  eventId: event.id,
                  startsAt: event.startsAt,
                  endsAt: event.endsAt,
                  roomId: selected.id,
                })
              ) {
                pick("");
                void data.update();
              }
            }}
          >
            <label className="field">
              Available rooms
              <select
                required
                name="venue"
                value={selected?.id ?? ""}
                onChange={(e) => chooseVenue(e.target.value)}
              >
                <option value="">Choose an available room</option>
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} · {v.location} · {v.capacity} · {v.equipment}{" "}
                    {v.accessible ? "Step-free" : ""}
                  </option>
                ))}
              </select>
            </label>
            <button disabled={busy || !selected} className="btn primary">
              Reserve and show on class calendar
            </button>
          </form>
        ))}
    </>
  );
}
