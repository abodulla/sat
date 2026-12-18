"use client";
import { useState } from "react";
import { useLanguage } from "@/features/studio/Language";
import { calendarReminder } from "@/lib/domain/private-reminder";

export function downloadReminder(
  start: number,
  end: number,
  weekly: boolean,
  ar: boolean,
) {
  const body = calendarReminder(start, end, weekly, ar, Date.now());
  const url = URL.createObjectURL(
    new Blob([body], { type: "text/calendar;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.download = "study-reminder.ics";
  a.href = url;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function WeeklyReminder() {
  const { ar } = useLanguage();
  const [error, setError] = useState(false);
  return (
    <details className="card family-insight">
      <summary>{ar ? "ضبط تذكير أسبوعي" : "Set a weekly reminder"}</summary>
      <p>
        {ar
          ? "اختر وقتًا بتوقيت جهازك واستورد الملف في تقويمك. يتكرر التذكير أسبوعيًا بالتوقيت العالمي. لا يشمل أي بيانات للطالب. عدّله أو أزله من التقويم إذا تغيّرت المشاركة."
          : "Choose a local time and import the file in your calendar. The reminder repeats weekly at the same UTC time. It contains no student data. Change or remove it in your calendar if sharing changes."}
      </p>
      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          const start = Date.parse(
            String(new FormData(e.currentTarget).get("first")),
          );
          setError(false);
          try {
            downloadReminder(start, start + 15 * 60000, true, ar);
          } catch {
            setError(true);
          }
        }}
      >
        <label className="field">
          {ar ? "أول مراجعة أسبوعية" : "First weekly review"}
          <input type="datetime-local" name="first" required />
        </label>
        <button className="btn secondary">
          {ar ? "تنزيل تذكير للتقويم" : "Download calendar reminder"}
        </button>
      </form>
      {error && (
        <p role="alert">
          {ar
            ? "اختر وقتًا لاحقًا وأعد المحاولة."
            : "Choose a future time and try again."}
        </p>
      )}
    </details>
  );
}
