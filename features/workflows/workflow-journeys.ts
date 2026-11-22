import type { AccountRole } from "../../lib/roles";
import type { Page } from "../studio/model";
import type { Data } from "../../lib/core";

/**
 * One navigable set of steps per real workspace flow.
 * This defines page relationships, NOT fabricated progress or permissions.
 * Access is restricted separately by the existing server-side role checks.
 */
export type WorkflowStep = Readonly<{
  page: Page;
  label: string;
  purpose: string;
}>;

export type WorkflowJourney = Readonly<{
  id: string;
  name: string;
  caption: string;
  steps: readonly WorkflowStep[];
}>;

export const STUDENT_JOURNEYS: readonly WorkflowJourney[] = [
  {
    id: "learning",
    name: "Learn and improve",
    caption: "Practice real SAT skills, investigate missed questions, then apply what you learned.",
    steps: [
      { page: "practice", label: "Practice", purpose: "Build a targeted SAT Reading & Writing or Math session with your chosen difficulty." },
      { page: "mistakes", label: "Review", purpose: "Investigate incorrect answers saved from completed practice and exam attempts." },
      { page: "concepts", label: "Learn", purpose: "Open structured explanations and check understanding with lesson questions." },
      { page: "tutor", label: "Ask", purpose: "Request an explanation, then return to practice to check your learning." },
      { page: "agent", label: "Personalize", purpose: "Use your own saved learning history to request a guided next step." },
    ],
  },
  {
    id: "assessment",
    name: "Exam and progress",
    caption: "Take a dedicated SAT-style assessment and use the results to guide your next session.",
    steps: [
      { page: "exams", label: "Take exam", purpose: "Start or resume a timed SAT-style test in a distraction-reduced exam workspace." },
      { page: "history", label: "Review results", purpose: "Revisit saved mock exams, practice sessions and recorded test history." },
      { page: "insights", label: "Understand trends", purpose: "Examine your actual results, skill trends and areas needing attention." },
      { page: "add-test", label: "Record score", purpose: "Add a test score you received outside SAT Studio without pretending it was graded here." },
    ],
  },
  {
    id: "planning",
    name: "Plan your study",
    caption: "Make your next study session actionable, schedule it and connect it to your coursework.",
    steps: [
      { page: "daily", label: "Today", purpose: "Choose a practical next activity based on your existing study history." },
      { page: "plan", label: "My plan", purpose: "Set practice tasks, revisit skill readiness and track your SAT goal." },
      { page: "calendar", label: "Schedule", purpose: "Put real tasks on the calendar, move their dates and mark them complete." },
      { page: "classrooms", label: "Classrooms", purpose: "Join your teacher's SAT classes and manage assigned work." },
    ],
  },
  {
    id: "resources",
    name: "Study resources",
    caption: "Organize useful SAT learning materials without losing the connection to practice.",
    steps: [
      { page: "vocabulary", label: "Vocabulary", purpose: "Create and review vocabulary cards using your own learning schedule." },
      { page: "bookmarks", label: "Saved questions", purpose: "Find questions you saved and return to their explanations or topics." },
      { page: "methodology", label: "SAT resources", purpose: "Explore study guidance and independent preparation resources." },
      { page: "calculator", label: "Math tools", purpose: "Practice with a graphing calculator when a problem calls for it." },
    ],
  },
  {
    id: "profile",
    name: "Account and privacy",
    caption: "Manage your own SAT workspace, backups and account preferences.",
    steps: [{ page: "settings", label: "Settings", purpose: "Update your learning profile and safely manage saved work." }],
  },
];

export const INSTRUCTOR_JOURNEYS: readonly WorkflowJourney[] = [{
  id: "teaching",
  name: "Teach with SAT Studio",
  caption: "Review your teaching priorities, manage your own classes and control your account.",
  steps: [
    { page: "dashboard", label: "Teaching overview", purpose: "Check live classrooms, unanswered join requests and grading work." },
    { page: "classrooms", label: "Classrooms and assessments", purpose: "Build classroom materials, assign quizzes, grade work and review enrolled learners." },
    { page: "settings", label: "Account and access", purpose: "Manage your private instructor profile and role settings." },
  ],
}];

export const ADMIN_JOURNEYS: readonly WorkflowJourney[] = [{
  id: "administration",
  name: "Operate the platform",
  caption: "Monitor platform health, verify accounts and review permission requests.",
  steps: [
    { page: "dashboard", label: "Platform overview", purpose: "Check authenticated services and pending requests." },
    { page: "admin-users", label: "Accounts and approvals", purpose: "Review access changes with permissions enforced on the server." },
    { page: "settings", label: "Admin profile", purpose: "Review your administrator account and sign-out controls." },
  ],
}];

export function workflowsForRole(role: AccountRole | null): readonly WorkflowJourney[] {
  if (role === "admin") return ADMIN_JOURNEYS;
  if (role === "instructor") return INSTRUCTOR_JOURNEYS;
  return STUDENT_JOURNEYS;
}
export function workflowForPage(role: AccountRole | null, page: Page): WorkflowJourney | null {
  return workflowsForRole(role).find(journey => journey.steps.some(step => step.page === page)) ?? null;
}
export function workflowLocation(role: AccountRole | null, page: Page) {
  const journey = workflowForPage(role, page);
  if (!journey) return null;
  const index = journey.steps.findIndex(step => step.page === page);
  return {
    journey, index, current: journey.steps[index],
    previous: index > 0 ? journey.steps[index-1] : null,
    next: index+1 < journey.steps.length ? journey.steps[index+1] : null,
  };
}

/** Only verified stored activity can generate the displayed activity caption. */
export function workflowActivity(page: Page, data: Data, role: AccountRole | null): string | null {
  if (role !== "student") return null;
  switch (page) {
    case "practice": return data.practices.length+" saved practice "+(data.practices.length === 1?"session":"sessions");
    case "exams": return data.activeExam ? "Unfinished exam saved" : (data.mockExams?.length ?? 0)+" completed mock exams";
    case "history": return data.tests.length+" recorded test "+(data.tests.length === 1?"score":"scores");
    case "plan": return data.tasks.filter(task=>!task.done).length+" open study tasks";
    case "calendar": return data.tasks.filter(task=>Boolean(task.scheduledFor)).length+" scheduled tasks";
    case "vocabulary": return (data.vocabulary?.length ?? 0)+" saved vocabulary cards";
    case "bookmarks": return (data.bookmarks?.length ?? 0)+" saved questions";
    default: return null;
  }
}
