"use client";
import { useState } from "react";
import { useScopedResource } from "@/features/connections/useScopedResource";
import { useLanguage } from "@/features/studio/Language";
import type {
  CenterProposalView,
  ManagedClassroomView,
} from "@/lib/domain/center-management";
import {
  sameSite,
  vacant,
  type SiteCalendar,
} from "@/lib/domain/room-reservations";

type Props = {
  accountId: string;
  state: SiteCalendar;
  busy: boolean;
  sync: (input: object) => Promise<boolean | undefined>;
};
export function ClassroomVenues(props: Props) {
  const { ar, language } = useLanguage();
  const { accountId, state, busy, sync } = props;
  const branches = state.branches ?? [];
  const [selected, select] = useState("");
  const list = useScopedResource<{ proposals: CenterProposalView[] }>(
    accountId,
    "/api/center/classrooms",
  );
  const classes =
    list.value?.proposals.filter(
      (c) => c.connectionApproved && c.management?.status === "active",
    ) ?? [];
  const room = classes.find((c) => c.id === selected);
  return (
    <section {...language}>
      <h3>{ar ? "الفروع وحجوزات الحصص" : "Branches and classroom bookings"}</h3>
      <details>
        <summary>{ar ? "إضافة فرع" : "Add a branch"}</summary>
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
            {ar ? "اسم الفرع" : "Branch name"}
            <input name="name" required maxLength={80} />
          </label>
          <label className="field">
            {ar
              ? "الموقع كما يظهر في بيانات القاعة"
              : "Location as entered for rooms"}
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
            {ar ? "حفظ الفرع" : "Save branch"}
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
              {ar ? "القاعات" : "Rooms"} {rooms.length} ·{" "}
              {ar ? "المقاعد" : "Seats"}{" "}
              {rooms.reduce((n, r) => n + r.capacity, 0)} ·{" "}
              {ar ? "الفصول" : "Classes"} {b.classIds.length} ·{" "}
              {ar ? "الحجوزات" : "Bookings"} {bookings.length}
            </p>
            {b.classIds.map((id) => (
              <div key={id}>
                {classes.find((c) => c.id === id)?.name ??
                  (ar ? "فصل غير متاح" : "Unavailable class")}{" "}
                <button
                  type="button"
                  className="btn ghost small"
                  disabled={busy || !list.value}
                  onClick={() =>
                    void sync({ action: "place", id, branchId: null })
                  }
                >
                  {ar ? "فصل عن الفرع" : "Unassign"}
                </button>
              </div>
            ))}
            {!b.classIds.length && (
              <button
                type="button"
                className="btn ghost small"
                disabled={busy}
                onClick={() => {
                  if (confirm(ar ? "حذف هذا الفرع؟" : "Remove this branch?"))
                    void sync({ action: "removeBranch", id: b.id });
                }}
              >
                {ar ? "حذف الفرع" : "Remove branch"}
              </button>
            )}
          </article>
        );
      })}
      {list.error ? (
        <p role="alert">
          {list.error}{" "}
          <button type="button" onClick={() => void list.update()}>
            {ar ? "إعادة المحاولة" : "Retry"}
          </button>
        </p>
      ) : !list.value ? (
        <p role="status">{ar ? "جارٍ تحميل الفصول…" : "Loading classrooms…"}</p>
      ) : !classes.length ? (
        <p>
          {ar
            ? "يتطلب حجز حصة موافقة المدرّس على إدارة الفصل."
            : "To book a session, obtain your instructor’s classroom management approval."}
        </p>
      ) : (
        <label className="field">
          {ar ? "الفصل الذي يديره المركز" : "Managed classroom for booking"}
          <select
            value={room?.id ?? ""}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">{ar ? "اختر فصلًا" : "Choose a classroom"}</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.instructorName}
              </option>
            ))}
          </select>
        </label>
      )}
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
  const { ar } = useLanguage();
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
  const venues =
    event && room
      ? state.rooms
          .filter(
            (v) =>
              (!branch || sameSite(branch.location, v.location)) &&
              v.capacity >= room.members.length &&
              vacant(
                state,
                v.id,
                Date.parse(event.startsAt),
                Date.parse(event.endsAt!),
              ),
          )
          .sort((a, b) => a.capacity - b.capacity)
      : [];
  if (!room)
    return data.error ? (
      <p role="alert">
        {data.error}{" "}
        <button onClick={() => void data.update()}>
          {ar ? "تحديث" : "Refresh"}
        </button>
      </p>
    ) : (
      <p role="status">{ar ? "جارٍ التحميل…" : "Loading…"}</p>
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
            {ar ? "الفرع" : "Branch"}
            <select name="branch" defaultValue={branch?.id ?? ""}>
              <option value="">{ar ? "بدون فرع" : "No branch"}</option>
              {state.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <button className="btn secondary" disabled={busy}>
            {ar ? "تثبيت اختيار الفرع" : "Save classroom location"}
          </button>
        </form>
      )}
      {options.length ? (
        <label className="field">
          {ar ? "موعد الحصة" : "Scheduled session"}
          <select
            value={event?.id ?? ""}
            onChange={(e) => pick(e.target.value)}
          >
            <option value="">{ar ? "اختر حصة" : "Choose a session"}</option>
            {options.map((e) => (
              <option key={e.id} value={e.id}>
                {e.title} ·{" "}
                {new Date(e.startsAt).toLocaleString(ar ? "ar" : undefined)} –{" "}
                {new Date(e.endsAt!).toLocaleString(ar ? "ar" : undefined)}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p>
          {ar
            ? "أضف حصة قادمة بوقت بداية ونهاية لا تتجاوز مدتها يومًا."
            : "Add an unreserved future session with start and end times, up to one day long."}
        </p>
      )}
      {event &&
        (!venues.length ? (
          <p role="status">
            {ar
              ? "لا توجد قاعة متاحة تتّسع لجميع الطلاب في هذا الموعد."
              : "No available room fits the full roster at this time and location."}
          </p>
        ) : (
          <form
            className="form-grid"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await sync({
                  action: "link",
                  classId: id,
                  eventId: event.id,
                  startsAt: event.startsAt,
                  endsAt: event.endsAt,
                  roomId: new FormData(e.currentTarget).get("venue"),
                })
              ) {
                pick("");
                void data.update();
              }
            }}
          >
            <label className="field">
              {ar ? "القاعات المتاحة" : "Available rooms"}
              <select required name="venue">
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} · {v.location} · {v.capacity} · {v.equipment}{" "}
                    {v.accessible ? (ar ? "بدون درج" : "Step-free") : ""}
                  </option>
                ))}
              </select>
            </label>
            <button disabled={busy} className="btn primary">
              {ar
                ? "حجز القاعة وإظهارها في جدول الفصل"
                : "Reserve and show on class calendar"}
            </button>
          </form>
        ))}
    </>
  );
}
