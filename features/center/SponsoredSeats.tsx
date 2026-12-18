"use client";
import { useState } from "react";
import { useLanguage } from "@/features/studio/Language";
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
  const { ar, language } = useLanguage();
  return (
    <details
      className="card"
      {...language}
      onToggle={(e) => set(e.currentTarget.open)}
      style={{ minWidth: 0, overflowWrap: "anywhere" }}
    >
      <summary style={{ cursor: "pointer" }}>
        {ar ? "مقاعد الدراسة المدعومة" : "Sponsored study seats"}
      </summary>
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
  const { ar } = useLanguage(),
    t = (en: string, arText: string) => (ar ? arText : en);
  const { value, error, busy, update } = useScopedResource<SeatView>(
    accountId,
    "/api/center/seats" +
      (center ? "?center=" + encodeURIComponent(center) : ""),
  );
  const [notice, set] = useState("");
  async function save(data: object) {
    if (
      !value ||
      !confirm(
        t(
          "Confirm this change to study access?",
          "هل تؤكد تعديل صلاحيات الدراسة؟",
        ),
      )
    )
      return;
    if (await update({ ...data, expected: value.revision }))
      set(t("Allocation updated.", "تم تحديث التخصيص."));
  }
  const refresh = (
    <button
      className="btn secondary small"
      onClick={() => void update()}
      disabled={busy}
    >
      {t("Reload seats", "تحديث المقاعد")}
    </button>
  );
  if (!value)
    return (
      <>
        {refresh}
        <p role="status">
          {error
            ? ar
              ? "تحقق من الصلاحيات ثم أعد المحاولة."
              : error
            : t("Loading seats…", "جارٍ تحميل المقاعد…")}
        </p>
      </>
    );
  const { count, until, limits } = value.budget;
  const current = until > Date.now();
  return (
    <div style={{ display: "grid", gap: 10, marginBlock: 12 }}>
      <p>
        {t(
          "Enhances hourly study limits without changing payment records or bypassing plan restrictions.",
          "ترفع المقاعد حدود الدراسة بالساعة دون تغيير سجلات الدفع أو تجاوز قيود الخطة.",
        )}
      </p>
      <p>
        {t("Seats in use", "المقاعد المستخدمة")}{" "}
        <bdi>
          {value.used}/{current ? count : 0}
        </bdi>{" "}
        ·{" "}
        {current
          ? new Date(until).toLocaleDateString(ar ? "ar" : "en")
          : t("No active allocation", "لا يوجد تخصيص ساري")}
      </p>
      {current && (
        <p>
          {t("Tutor", "المعلّم")} {limits.tutor} · {t("Agent", "الوكيل")}{" "}
          {limits.agent} · {t("Coach", "المدرّب")} {limits.coach}
        </p>
      )}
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
              !confirm(
                t(
                  "End every active seat at this center immediately?",
                  "هل تريد إنهاء جميع مقاعد المركز الآن؟",
                ),
              )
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
            {t("Seat limit (0 ends access)", "عدد المقاعد (صفر ينهي الدعم)")}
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
            {t("Days from today", "الأيام من اليوم")}
            <input name="days" type="number" min={1} max={366} required />
          </label>
          {(["tutor", "agent", "coach"] as const).map((k, i) => (
            <label key={k} className="field">
              {ar
                ? ["المعلّم بالساعة", "الوكيل بالساعة", "المدرّب بالساعة"][i]
                : k + " per hour"}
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
            {t("Set allocation", "حفظ التخصيص")}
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
                  t("Sponsored in another class", "مدعوم في صف آخر")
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
                    {seat
                      ? t("Release seat", "تحرير المقعد")
                      : t("Assign seat", "تخصيص مقعد")}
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
                {t("Release inactive seat", "تحرير مقعد غير نشط")}{" "}
                {s.id.slice(-6)}
              </button>
            ))}
        </>
      )}
      {notice && <p role="status">{notice}</p>}
      {refresh}
    </div>
  );
}
