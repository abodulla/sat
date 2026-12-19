import { isDateKey } from "../domain/study.ts";

export const twoDigits = (n: number) => String(n).padStart(2, "0");

// Keep local wall times as strings. The caller owns any conversion to an instant.
export function dateInputText(value: string) {
  if (!value) return "";
  const [day, time] = value.split("T");
  const [year, month, date] = day.split("-");
  const label = `${month}/${date}/${year}`;
  if (!time) return label;
  const [hour, minute] = time.split(":");
  return `${label} ${Number(hour) % 12 || 12}:${minute} ${Number(hour) < 12 ? "AM" : "PM"}`;
}

export function parseDateInput(text: string, withTime: boolean): string | null {
  if (!text) return "";
  // Also accept pasted ISO dates and local timestamps.
  const local =
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?: +(\d{1,2}):([0-5]\d) *(AM|PM))?$/i.exec(
      text,
    );
  if (local) {
    const [, month, day, year, hour, minute, period] = local;
    if (Boolean(hour) !== withTime) return null;
    text = `${year}-${twoDigits(+month)}-${twoDigits(+day)}`;
    if (withTime) {
      if (+hour < 1 || +hour > 12) return null;
      const clock = (+hour % 12) + (period.toUpperCase() === "PM" ? 12 : 0);
      text += `T${twoDigits(clock)}:${minute}`;
    }
  }
  if (withTime && !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d$/.test(text))
    return null;
  return isDateKey(withTime ? text.slice(0, 10) : text) ? text : null;
}
