import type { Page } from "@/features/studio/model";
import type { AccountRole } from "@/lib/roles";

export const HELP_TOPICS = [
  {
    id: "accounts",
    title: "Accounts and sign-in",
    guides: [
      {
        question: "Which account should I choose?",
        answer:
          "Choose Student for SAT practice and classroom work, Parent to request access to a learner, or Learning center to coordinate instructors and classrooms. Instructors can request access when signing up. An administrator must approve the request before teaching tools are available.",
      },
      {
        question: "Where is my verification or password reset link?",
        answer:
          "Check the address you registered with and look in your spam folder. From Sign in, you can resend a verification message or request a password reset. If the screen says the link was saved locally, follow its mailbox instructions on the computer running the development server.",
      },
    ],
  },
  {
    id: "practice",
    title: "Practice and exams",
    guides: [
      {
        question: "Should I start with Practice or SAT Exams?",
        answer:
          "Use Practice to work on a specific topic and review explanations. Choose SAT Exams to try the full 98-question simulation or a shorter compact exam. SAT Studio reports practice accuracy. Use College Board’s Bluebook for official practice scores.",
      },
      {
        question: "Where do I resume an exam or review a result?",
        answer:
          "Open SAT Exams to resume an unfinished attempt within 24 hours. Completed account attempts appear in exam history, where you can reopen answer review. The module clock continues according to the exam timer, so check remaining time when you return.",
      },
    ],
  },
  {
    id: "saved-work",
    title: "Saved work and recovery",
    guides: [
      {
        question: "What should I do if saving pauses?",
        answer:
          "Check the save status in the workspace header. When another version was saved, use the recovery panel to export your current work before loading the latest saved version. Follow the confirmation to avoid replacing work you want to keep.",
      },
      {
        question: "How do I keep a copy of my study records?",
        answer:
          "Use the export option in settings and keep your JSON backup private. Review the contents before importing a backup or restoring an account snapshot. A restore can replace learning records in your current workspace.",
      },
    ],
  },
  {
    id: "classrooms",
    title: "Classrooms and permissions",
    guides: [
      {
        question: "How do I join a classroom?",
        answer:
          "Open My Classrooms and enter the code from your instructor. Review any center enrollment disclosure before sending the request. Wait for approval before accessing classwork. Your personal SAT workspace is separate from classroom activity.",
      },
      {
        question: "What can a parent see?",
        answer:
          "A student must approve the connection before the parent can see the progress and study activity available in the parent workspace. The student must give separate permission to share classroom assignments and can revoke either permission.",
      },
      {
        question: "When can a learning center manage a class?",
        answer:
          "An instructor must accept the center connection and approve management for the particular classroom. In an approved class, the center can manage enrollment, scheduling and attendance. Revoking access removes the center’s access while retaining the records.",
      },
    ],
  },
  {
    id: "billing",
    title: "Plans and payments",
    guides: [
      {
        question: "How do prepaid passes work?",
        answer:
          "Plans & Billing shows available passes and payment status in Egyptian pounds (EGP). A pass is a one-time purchase for a defined period. Checkout availability is shown in the account, and access requires payment confirmation.",
      },
      {
        question: "Can I give a pass to a student?",
        answer:
          "An approved parent can choose a connected student as the gift recipient when gift checkout is available. Review the recipient and order status in Plans & Billing.",
      },
    ],
  },
  {
    id: "tools",
    title: "Study tools",
    guides: [
      {
        question: "Where can I find lessons and official practice?",
        answer:
          "Open Lessons to review SAT topics, Vocabulary to study words, or SAT Resources for test strategies and links to official practice. College Board and other providers manage their own resources.",
      },
      {
        question: "When are AI tools available?",
        answer:
          "Use the AI Study Tutor for explanations or the AI Study Agent for study suggestions if the relevant service is configured. Review any proposed changes to your study plan before applying them.",
      },
    ],
  },
] as const;

export const HELP_ACTIONS: Record<
  AccountRole,
  readonly { label: string; page: Page }[]
> = {
  student: [
    { label: "Open Practice", page: "practice" },
    { label: "View SAT Exams", page: "exams" },
    { label: "Manage parent connections", page: "student-parent-access" },
  ],
  instructor: [
    { label: "Open My Classrooms", page: "classrooms" },
    { label: "Create or review assignments", page: "instructor-assignments" },
  ],
  parent: [
    { label: "View My Children", page: "parent-children" },
    { label: "Open Plans & Billing", page: "billing" },
  ],
  center: [
    { label: "View instructors", page: "center-instructors" },
    { label: "Open Center Classrooms", page: "center-classrooms" },
  ],
  admin: [
    { label: "Manage accounts", page: "admin-users" },
    { label: "Review access requests", page: "admin-approvals" },
  ],
};
