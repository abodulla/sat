"use client";
import { DateInput } from "@/components/molecules/DateInput";
import { useState } from "react";
import { calendarReminder } from "@/lib/domain/private-reminder";

export function downloadReminder(start: number, end: number, weekly: boolean) {
  const body = calendarReminder(start, end, weekly, Date.now());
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
  const [error, setError] = useState(false);
  return (
    <details className="card family-insight">
      <summary>Set a weekly reminder</summary>
      <p>
        Choose a local time and import the file in your calendar. The reminder
        repeats weekly at the same UTC time. It contains no student data. Change
        or remove it in your calendar if sharing changes.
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
            downloadReminder(start, start + 15 * 60000, true);
          } catch {
            setError(true);
          }
        }}
      >
        <label className="field">
          First weekly review
          <DateInput withTime name="first" required />
        </label>
        <button className="btn secondary">Download calendar reminder</button>
      </form>
      {error && <p role="alert">Choose a future time and try again.</p>}
    </details>
  );
}
