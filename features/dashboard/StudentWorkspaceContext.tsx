"use client";
import { ArrowUpRight, Compass } from "lucide-react";
import { NAVIGATION_GROUPS, PAGE_LABELS } from "@/features/studio/navigation";
import type { Page } from "@/features/studio/model";

type Recommendation = {
  description: string;
  next: readonly { page: Page; label: string }[];
};
const CONTEXT: Partial<Record<Page, Recommendation>> = {
  daily: {
    description:
      "Build today's priorities from your own saved practice and study tasks.",
    next: [
      { page: "practice", label: "Practice questions" },
      { page: "plan", label: "Open study planner" },
    ],
  },
  practice: {
    description:
      "Choose Reading & Writing or Math, answer original questions and save each review.",
    next: [
      { page: "mistakes", label: "Review mistakes" },
      { page: "bookmarks", label: "Saved questions" },
    ],
  },
  "question-bank": {
    description:
      "Explore, filter and solve practice questions across all SAT domains and difficulty tiers.",
    next: [
      { page: "practice", label: "Practice session" },
      { page: "bookmarks", label: "Saved questions" },
    ],
  },
  mistakes: {
    description:
      "Turn missed questions into focused review, reattempts and stronger skill readiness.",
    next: [
      { page: "practice", label: "Practice a skill" },
      { page: "concepts", label: "Study the lesson" },
    ],
  },
  bookmarks: {
    description:
      "Your saved questions are organized for revisiting difficult explanations and skills.",
    next: [
      { page: "practice", label: "Practice lab" },
      { page: "mistakes", label: "Mistake notebook" },
    ],
  },
  calculator: {
    description:
      "Explore functions and graphs for SAT Math learning outside your timed exam.",
    next: [
      { page: "practice", label: "Math practice" },
      { page: "concepts", label: "Math lessons" },
    ],
  },
  concepts: {
    description:
      "Build foundations with SAT-focused lessons and practice the topic you just studied.",
    next: [
      { page: "vocabulary", label: "Vocabulary studio" },
      { page: "practice", label: "Try questions" },
    ],
  },
  vocabulary: {
    description:
      "Review vocabulary in context and revisit words that need another attempt.",
    next: [
      { page: "concepts", label: "More lessons" },
      { page: "practice", label: "RW practice" },
    ],
  },
  tutor: {
    description:
      "Ask about skills, explanations and methods while keeping your own study record in view.",
    next: [
      { page: "mistakes", label: "Review mistakes" },
      { page: "concepts", label: "Lesson library" },
    ],
  },
  agent: {
    description:
      "Explore personalized study guidance and review proposed actions before saving changes.",
    next: [
      { page: "plan", label: "Study planner" },
      { page: "insights", label: "Learning analytics" },
    ],
  },
  plan: {
    description:
      "Turn your next SAT focus into manageable tasks and track completion over time.",
    next: [
      { page: "calendar", label: "View calendar" },
      { page: "daily", label: "Today's priorities" },
    ],
  },
  calendar: {
    description:
      "See your saved study schedule, tasks and upcoming learning commitments together.",
    next: [
      { page: "plan", label: "Manage tasks" },
      { page: "student-assignments", label: "Class assignments" },
    ],
  },
  classrooms: {
    description:
      "Connect with an approved instructor, access coursework and revisit class feedback.",
    next: [
      { page: "student-assignments", label: "My assignments" },
      { page: "calendar", label: "Study calendar" },
    ],
  },
  "student-assignments": {
    description:
      "Complete published class activities and review feedback from your instructor.",
    next: [
      { page: "classrooms", label: "My classrooms" },
      { page: "calendar", label: "Calendar" },
    ],
  },
  "student-teachers": {
    description:
      "View your active instructors, class listings, office hours, and announcements.",
    next: [
      { page: "classrooms", label: "My classrooms" },
      { page: "student-assignments", label: "Assignments" },
    ],
  },
  "student-messages": {
    description:
      "View messages, announcements, and feedback notices from your teachers.",
    next: [
      { page: "student-assignments", label: "Assignments" },
      { page: "classrooms", label: "My classrooms" },
    ],
  },
  "student-notifications": {
    description:
      "Stay updated on assignment due dates, quiz feedback, parent requests, and study milestones.",
    next: [
      { page: "dashboard", label: "Overview" },
      { page: "plan", label: "Study planner" },
    ],
  },
  insights: {
    description:
      "Review observed SAT practice accuracy, topic coverage and progress from saved results.",
    next: [
      { page: "history", label: "Test history" },
      { page: "mistakes", label: "Recovery practice" },
    ],
  },
  history: {
    description:
      "Revisit recorded practice tests and exam results, without implying official SAT scoring.",
    next: [
      { page: "add-test", label: "Record score" },
      { page: "insights", label: "View analytics" },
    ],
  },
  "add-test": {
    description:
      "Log a genuine practice-test result and its date to include it in your private score history.",
    next: [
      { page: "history", label: "Test history" },
      { page: "insights", label: "Progress analytics" },
    ],
  },
  methodology: {
    description:
      "Review SAT strategies and official references alongside your independent Studio practice.",
    next: [
      { page: "exams", label: "SAT exams" },
      { page: "concepts", label: "Lessons" },
    ],
  },
  "student-parent-access": {
    description:
      "You control which parents may view aggregated study progress. No answers or private notes are shared.",
    next: [
      { page: "dashboard", label: "Overview" },
      { page: "settings", label: "Account settings" },
    ],
  },
  settings: {
    description:
      "Manage your account settings, SAT target, private backups and recovery safeguards.",
    next: [
      { page: "dashboard", label: "Overview" },
      { page: "history", label: "Study history" },
    ],
  },
};
/** Contextual shortcuts, not a numbered journey. Each destination is a real,
 * role-allowed student page and is declared in the shared navigation model.
 */
export function StudentWorkspaceContext({
  page,
  onNavigate,
}: {
  page: Page;
  onNavigate: (page: Page) => void;
}) {
  const meta = CONTEXT[page];
  if (!meta) return null;
  const group = NAVIGATION_GROUPS.find((group) =>
    group.items.some((item) => item.id === page),
  );
  const groupLabel = group?.label ?? "SAT STUDIO";
  return (
    <section
      className="student-page-context"
      aria-label="Explore this learning workspace"
    >
      <div className="student-page-context__copy">
        <span>
          <Compass size={13} aria-hidden="true" />
          {groupLabel}
        </span>
        <strong>{PAGE_LABELS[page]}</strong>
        <p>{meta.description}</p>
      </div>
      <nav
        className="student-page-context__links"
        aria-label="Related student features"
      >
        {meta.next.map((item) => (
          <button
            type="button"
            key={item.page}
            onClick={() => onNavigate(item.page)}
          >
            {item.label}
            <ArrowUpRight size={14} />
          </button>
        ))}
      </nav>
    </section>
  );
}
