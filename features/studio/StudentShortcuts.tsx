"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { ArrowUpRight, BookOpen, Bookmark, CalendarDays, Clock, ListChecks, MessagesSquare, RotateCcw, ShieldCheck, Ticket, Languages, Bell, BrainCircuit } from "lucide-react";
import type { Page } from "./model";

const study = [
  ["practice", "Start a practice set", ListChecks],
  ["concepts", "Browse lessons", BookOpen],
  ["vocabulary", "Review vocabulary", Languages],
  ["mistakes", "Review mistakes", RotateCcw],
  ["bookmarks", "Revisit saved questions", Bookmark],
] as const;

const settings = [
  ["plan", "Study time & exam date", Clock],
  ["calendar", "Calendar & daily goal", CalendarDays],
  ["practice", "Question & timer options", ListChecks],
  ["student-notifications", "Notifications", Bell],
  ["agent", "AI study guidance", BrainCircuit],
  ["student-parent-access", "Parent sharing", ShieldCheck],
  ["billing", "Plan & usage", Ticket],
  ["help", "Help & support", MessagesSquare],
] as const;

/** Keep feature-specific actions in their original authorized views. */
export function StudentShortcuts({ page, navigate }: {
  page: "plan" | "calendar" | "settings";
  navigate: (page: Page) => void;
}) {
  const { t: ui } = useInterfaceLanguage();
  const links = page === "settings" ? settings : study;
  return (
    <nav className="student-shortcuts" aria-labelledby="student-shortcuts-heading">
      <h3 id="student-shortcuts-heading">{page === "settings" ? ui("Related tools & permissions") : ui("Start a study session")}</h3>
      <div>
        {links.map(([id, label, Icon]) => (
          <button key={id} type="button" onClick={() => navigate(id)}>
            <Icon size={18} aria-hidden />{label}<ArrowUpRight size={15} aria-hidden />
          </button>
        ))}
      </div>
    </nav>
  );
}
