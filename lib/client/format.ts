export const dateToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
// Reuse the formatter across table rows and chart points. Parse date-only
// values in local time so a negative UTC offset cannot move them back a day.
const shortDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});
export const displayDate = (input: string) => {
  const d = new Date(input.length === 10 ? `${input}T12:00:00` : input);
  return Number.isNaN(d.getTime()) ? input : shortDate.format(d);
};
export const displayDateTime = (value: string | number, options?: Intl.DateTimeFormatOptions) =>
  new Date(value).toLocaleString("en-US", {
    ...options,
    calendar: "gregory",
    numberingSystem: "latn",
    hour12: true,
  });
export const fmt = (n: number) => n.toLocaleString("en-US");
