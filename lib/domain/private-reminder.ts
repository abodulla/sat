/** A standalone reminder, never a feed of learner records. No free-text fields or recipient addresses. */
export function calendarReminder(
  start: number,
  end: number,
  weekly: boolean,
  ar: boolean,
  now: number,
) {
  if (
    ![start, end, now].every(
      (v) => Number.isSafeInteger(v) && v >= 0 && v <= 8640000000000000,
    ) ||
    start <= now ||
    end <= start ||
    end - start > 3600000
  )
    throw new RangeError("Invalid reminder time.");
  const timestamp = (ms: number) =>
    new Date(ms).toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const summary = weekly
    ? ar
      ? "مراجعة أسبوعية"
      : "Weekly study review"
    : ar
      ? "موعد لقاء"
      : "Scheduled meeting";
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SAT Studio//Private reminder//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    "UID:" + start + "-" + (weekly ? "weekly" : "meeting") + "@sat-studio",
    "DTSTAMP:" + timestamp(now),
    "DTSTART:" + timestamp(start),
    "DTEND:" + timestamp(end),
    ...(weekly ? ["RRULE:FREQ=WEEKLY"] : []),
    "CLASS:PRIVATE",
    "SUMMARY:" + summary,
    "BEGIN:VALARM",
    "TRIGGER:-PT10M",
    "ACTION:DISPLAY",
    "DESCRIPTION:" + summary,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
