"use client";
import type { ReactNode } from "react";
export { SectionHeading as Head } from "@/components/molecules/SectionHeading";
export const id = () => crypto.randomUUID();
export const fmtDate = (d: string) =>
  new Date(d).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
export const secs = (n: number) =>
  `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
export function Note({ children }: { children: ReactNode }) {
  return <div className="academy-note">{children}</div>;
}
