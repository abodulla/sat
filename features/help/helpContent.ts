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
          "Choose Student for SAT practice and classroom work, Parent to request access to a learner, or Learning center to coordinate instructors and classrooms. Instructors can request access when signing up. Verify your email and sign in to submit the request. An administrator must approve it before you can teach.",
      },
      {
        question: "Where is my verification or password reset link?",
        answer:
          "Check your registered inbox and spam folder. On Sign in, choose Resend verification email or Forgot password? Use the newest link once. If the screen says the link was saved locally, follow its mailbox instructions on the computer running the development server.",
      },
      {
        question: "Who reviews staff requests?",
        answer:
          "Administrators can review instructor requests in Staff Approvals. Only the primary administrator can approve administrator access.",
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
          "Choose a topic in Practice or take the untimed 16-question diagnostic to find a starting point. Choose SAT Exams to try the full 98-question simulation or a shorter compact exam. SAT Studio reports practice accuracy. Use College Board’s Bluebook for official practice scores.",
      },
      {
        question: "Where do I resume an exam or review a result?",
        answer:
          "Reopen SAT Exams within 24 hours of starting. Module timers keep running while you’re away. For exam history, find Previous mock exams and choose a completed attempt to review. Completed results remain available after the recovery window ends.",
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
          "In Profile & Settings, open Backups & recovery. Export a private JSON copy of your progress or a CSV of recorded scores. Download your current backup before importing another file. An import can replace newer study records.",
      },
      {
        question: "How do I restore a daily snapshot?",
        answer:
          "Finish any active exam and wait for saving to complete. In Backups & recovery, choose Preview backup, compare dates and records, then type RESTORE only if you want to replace your current progress. Completed exam history stays in your account.",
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
        question: "Where are my assignments and feedback?",
        answer:
          "Open Assignments to check deadlines across approved classes. Choose an activity to open it in its classroom. Submitted work and instructor feedback stay separate from your personal practice.",
      },
      {
        question: "What can a parent see?",
        answer:
          "A student approves a request in Parent Connections to share progress and study activity. Sharing assignment titles, deadlines, submission status and results requires separate permission. The student can turn off assignment sharing or revoke the connection. Answers and instructor comments stay private.",
      },
      {
        question: "Why is Assignment Overview empty for my child?",
        answer:
          "In My Children, check that the student has approved your connection. Select that learner in Assignment Overview. If sharing is off, the student can enable it in Parent Connections. Sharing progress alone does not give you access to assignments.",
      },
      {
        question: "Where do instructors review center requests?",
        answer:
          "Open Center Invitations to review a learning center connection. Check the classroom proposal separately before approving management access.",
      },
      {
        question: "When can a learning center manage a class?",
        answer:
          "In Instructors, invite the instructor to connect. After they accept, propose a class in Center Classrooms. The instructor must approve it separately before the center can manage enrollment, scheduling and attendance. Revocation stops management and preserves the classroom and learner records.",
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
          "Check Plans & Billing for availability. Prepaid passes use a single payment in Egyptian pounds (EGP) and never renew automatically. Access requires confirmed live payment. Test orders do not activate a pass.",
      },
      {
        question: "What if payment is still pending?",
        answer:
          "In Payment history, find your order reference and use Refresh payment status when available. If checkout was interrupted, retry the saved attempt before starting a new order.",
      },
      {
        question: "Can I give a pass to a student?",
        answer:
          "An approved parent can choose a connected student as the gift recipient when gift checkout is available. Check the recipient and order status in Plans & Gifts.",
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
        question: "How do I practice a skill from Question Bank?",
        answer:
          "Choose a section, topic, difficulty and skill, then open practice setup. The text search only filters the bank. For a graph, open SAT Resources and choose Graphing Calculator.",
      },
      {
        question: "Where can I review missed or saved questions?",
        answer:
          "Open Mistake-to-Mastery to revisit mistakes from personal practice. Use Saved Questions for questions you bookmarked. For an exam, open SAT Exams and select the completed attempt.",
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
    { label: "Find assignments", page: "student-assignments" },
    { label: "Manage parent connections", page: "student-parent-access" },
  ],
  instructor: [
    { label: "Open My Classrooms", page: "classrooms" },
    { label: "Create or review assignments", page: "instructor-assignments" },
  ],
  parent: [
    { label: "View My Children", page: "parent-children" },
    { label: "Open Plans & Gifts", page: "billing" },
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
