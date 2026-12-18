"use client";
import { downloadReminder } from "./CalendarReminder";
import { request } from "@/lib/client/api";
import { useState } from "react";
import { useLanguage } from "@/features/studio/Language";
import { useScopedResource } from "@/features/connections/useScopedResource";
import type { Office } from "@/lib/domain/family-meetings";

export function FamilyMeetings({
  accountId,
  learner,
}: {
  accountId: string;
  learner?: string;
}) {
  const { ar, language } = useLanguage();
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  async function remind(roomId: string, slot: Office["slots"][number]) {
    tell("");
    try {
      const latest = await request<{ offices: Office[] }>(
        "/api/family-meetings" +
          (learner ? "?learner=" + encodeURIComponent(learner) : ""),
        "GET",
        undefined,
        { accountId },
      );
      const current = latest.offices
        .find((r) => r.id === roomId)
        ?.slots.find(
          (s) => s.id === slot.id && s.revision === slot.revision && s.booked,
        );
      if (!current) throw new Error();
      downloadReminder(current.start, current.end, false, ar);
      tell(
        t(
          "Import the file in your calendar. Remove it there if the meeting changes.",
          "استورد الملف في تقويمك واحذفه منه إذا تغيّر الموعد.",
        ),
      );
    } catch {
      tell(
        t(
          "Refresh and check the booking before downloading.",
          "حدّث الصفحة وتحقّق من الحجز قبل التنزيل.",
        ),
      );
    }
  }
  const { value, error, update, busy } = useScopedResource<{
    offices: Office[];
  }>(
    accountId,
    "/api/family-meetings" +
      (learner ? "?learner=" + encodeURIComponent(learner) : ""),
  );
  const [notice, tell] = useState("");
  async function save(input: object) {
    tell("");
    if (await update(input))
      tell(t("Meeting calendar updated.", "تم تحديث مواعيد اللقاءات."));
  }
  return (
    <section
      className="card family-insight"
      {...language}
      style={{ overflowWrap: "anywhere" }}
    >
      <h3>{t("Family meetings", "لقاءات أولياء الأمور")}</h3>
      <p>
        {learner
          ? t(
              "Choose a private time with the instructor. Booking shares your name and the learner’s name with that instructor.",
              "اختر موعدًا خاصًا مع المعلّم. سيظهر له اسمك واسم الطالب عند الحجز.",
            )
          : t(
              "Offer one appointment per time slot. Only authorized guardians in that class can book.",
              "أتح موعدًا واحدًا لكل فترة. لا يستطيع الحجز إلا أولياء الأمور المخوّلون في الصف.",
            )}
      </p>
      <p className="muted">
        {t(
          "Times use your device’s time zone. Calendar reminders contain the time only.",
          "تظهر الأوقات حسب توقيت جهازك. تتضمن تذكيرات التقويم الموعد فقط.",
        )}
      </p>
      <button
        className="btn secondary small"
        disabled={busy}
        onClick={() => void update()}
      >
        {t("Reload meetings", "تحديث اللقاءات")}
      </button>
      {error ? (
        <p role="alert">
          {ar
            ? "تعذّر تحديث الموعد. تحقق من الأذونات والوقت ثم أعد التحميل."
            : error}
        </p>
      ) : !value ? (
        <p role="status">
          {t("Waiting for a connection…", "بانتظار الاتصال…")}
        </p>
      ) : null}
      {notice && value && <p role="status">{notice}</p>}
      {value && !value.offices.length && (
        <p>{t("No eligible classrooms yet.", "لا توجد صفوف مؤهلة حاليًا.")}</p>
      )}
      {value?.offices.map((room) => (
        <details key={room.id} style={{ paddingBlock: 10 }}>
          <summary style={{ cursor: "pointer" }}>
            <bdi>{room.name}</bdi> · <bdi>{room.teacher}</bdi> ·{" "}
            {room.slots.length}
          </summary>
          {!learner && (
            <form
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 10,
                alignItems: "end",
              }}
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                const start = Date.parse(String(data.get("start")));
                if (
                  window.confirm(
                    t(
                      "Offer this time to guardians in this class?",
                      "هل تريد إتاحة هذا الموعد لأولياء الأمور في هذا الصف؟",
                    ),
                  )
                )
                  void save({
                    action: "offer",
                    roomId: room.id,
                    start,
                    location: data.get("location"),
                    minutes: Number(data.get("minutes")),
                  });
              }}
            >
              <label className="field">
                {t("Meeting start", "بداية اللقاء")}
                <input type="datetime-local" required name="start" />
              </label>
              <label className="field">
                {t("Meeting length in minutes", "مدة اللقاء بالدقائق")}
                <select name="minutes">
                  {[15, 30, 45, 60].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                {t(
                  "Meeting place shared with eligible guardians (optional)",
                  "مكان اللقاء الظاهر لأولياء الأمور المخوّلين (اختياري)",
                )}
                <input name="location" maxLength={100} />
              </label>
              <button className="btn secondary small" disabled={busy}>
                {t("Offer meeting", "إتاحة موعد")}
              </button>
            </form>
          )}
          {!room.slots.length && (
            <p>{t("No upcoming times.", "لا توجد مواعيد قادمة.")}</p>
          )}
          {room.slots.map((s) => {
            const label = learner
              ? s.booked
                ? t("Cancel booking", "إلغاء الحجز")
                : t("Book meeting", "حجز اللقاء")
              : t("Withdraw time", "سحب الموعد");
            return (
              <div key={s.id} style={{ paddingBlock: 8 }}>
                <time dateTime={new Date(s.start).toISOString()}>
                  {new Date(s.start).toLocaleString(ar ? "ar" : "en")}
                </time>{" "}
                · {(s.end - s.start) / 60000} {t("min", "دقيقة")} ·{" "}
                {s.booked ? t("Booked", "محجوز") : t("Open", "متاح")}{" "}
                {s.location && <bdi>{s.location} · </bdi>}
                <bdi>{s.participant}</bdi>
                {s.booked && (
                  <button
                    type="button"
                    className="btn ghost small"
                    disabled={busy}
                    onClick={() => void remind(room.id, s)}
                  >
                    {t("Download meeting reminder", "تنزيل تذكير اللقاء")}
                  </button>
                )}{" "}
                <button
                  className="btn secondary small"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(label + "?"))
                      void save({
                        action: learner
                          ? s.booked
                            ? "cancel"
                            : "book"
                          : "withdraw",
                        id: s.id,
                        revision: s.revision,
                        roomId: room.id,
                      });
                  }}
                >
                  {label}
                </button>
              </div>
            );
          })}
        </details>
      ))}
    </section>
  );
}
