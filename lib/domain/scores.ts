import type { TestRecord } from "./types.ts";
export function sumScore(t: TestRecord) {
  return t.rw + t.math;
}
export function validScore(n: number) {
  return Number.isInteger(n) && n >= 200 && n <= 800 && n % 10 === 0;
}
export function validTarget(n: number) {
  return Number.isInteger(n) && n >= 400 && n <= 1600 && n % 10 === 0;
}
export function latestTest(tests: TestRecord[]) {
  return [...tests].sort((a, b) => b.date.localeCompare(a.date))[0];
}
export function progressTests(tests: TestRecord[]) {
  return [...tests].sort((a, b) => a.date.localeCompare(b.date));
}
export function formatMinutes(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
