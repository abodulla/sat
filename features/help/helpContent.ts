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
          "Sign up as a Student for practice and classwork, a Parent to connect with a learner, or a Learning center to coordinate classes. If you choose Instructor, verify your email and sign in. Your first sign-in submits a request for administrator approval. Teaching tools unlock after approval.",
      },
      {
        question: "Where is my verification or password reset link?",
        answer:
          "Check the inbox and spam folder for your registered email. Verification links expire after 24 hours and password reset links after 15 minutes. Each works once. On Sign in, choose Resend verification email or Forgot password? If the message was saved locally, use the mailbox instructions on the computer running SAT Studio.",
      },
      {
        question: "Why can’t I sign in after registering?",
        answer:
          "Verify your email before signing in. If delivery is unavailable, a verification link cannot be sent. Check the sign-in screen again when delivery is restored, then choose Resend verification email. Keep your password and verification link private.",
      },
      {
        question: "Who reviews staff requests?",
        answer:
          "Students and instructors can check Request staff access in settings. Administrators review instructor requests in Staff Approvals. Only the primary administrator can review requests for administrator access.",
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
          "Choose a topic in Practice or take the untimed 16-question diagnostic. For timed work, open SAT Exams and choose Open practice tests. SAT Studio reports practice accuracy. Visit College Board for official practice materials.",
      },
      {
        question: "How long are full and compact exams?",
        answer:
          "The full simulation has 98 questions and 134 minutes of testing, plus a 10-minute break before Math. The compact exam has 32 questions in 44 minutes with no scheduled break. In adaptive mode, your first module in each section determines the difficulty of the second.",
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
          "Check the save status at the top of the student workspace and keep the tab open. If you see Save failed, check your connection and choose Retry saving. For a version conflict, choose Download unsaved copy before Load latest saved version. The copy may include a private exam resume token. Loading the saved version replaces edits in this tab.",
      },
      {
        question: "How do I keep a copy of my study records?",
        answer:
          "In Profile & Settings, open Backups & recovery. Choose Export JSON backup for study records and completed exam history, or export a CSV for recorded scores only. Keep both files private. Download a current backup before using Restore from JSON, which can replace newer progress.",
      },
      {
        question: "How do I restore a daily snapshot?",
        answer:
          "Finish any active exam and wait for saving to complete. In Backups & recovery, choose Preview backup and compare dates and records. Download a current JSON backup first. Type RESTORE only to replace your progress. Completed exam history stays in your account.",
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
          "Approval in Parent Connections shares the SAT target, latest score and exam result, practice statistics, study dates and task counts. Sharing class names, assignment titles, deadlines, submission times, status and numeric results requires separate permission. Answers and instructor comments stay private.",
      },
      {
        question: "How do I stop sharing with a parent?",
        answer:
          "Open Parent Connections and find the parent by email. Choose Stop sharing assignments to keep sharing progress, or Revoke access to end both types of sharing. Confirm the change for the correct parent.",
      },
      {
        question: "Why is Assignment Overview empty for my child?",
        answer:
          "In My Children, check that the student has approved your connection. Select that learner in Assignment Overview. If sharing is off, the student can enable it in Parent Connections. Sharing progress alone does not give you access to assignments.",
      },
      {
        question: "Where do instructors review center requests?",
        answer:
          "Open Center Invitations to review requests for class totals, attendance counts and scheduled events. A separate approval lets a center manage a new classroom. Choose Revoke classroom management to end access to that class’s controls, or Revoke access to end the connection and all management access.",
      },
      {
        question: "When can a learning center manage a class?",
        answer:
          "In Instructors, invite the instructor to connect. After they accept, propose a class in Center Classrooms. The instructor must approve it separately before the center can manage enrollment, scheduling and attendance. Students review the center’s access to names, enrollment and attendance before joining. Revocation stops management and preserves classroom and learner records.",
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
          "Live checkout is closed. Students can check Plans & Billing and parents can check Plans & Gifts. A prepaid pass requires one confirmed payment in Egyptian pounds (EGP) and never renews automatically. Test orders do not activate a pass.",
      },
      {
        question: "What if payment is still pending?",
        answer:
          "Find the order reference in Payment history. Choose Refresh payment status when available. If checkout was interrupted, use the saved attempt to check the order before trying to pay again.",
      },
      {
        question: "Where can I check a refund or billing review?",
        answer:
          "Open Payment history in the account that placed the order. A verified refund shows the amount returned. If the order needs review, keep the order reference for support. Never send card details, passwords or verification links.",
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
          "Use Lessons for SAT concepts and Vocabulary for flashcards. Open SAT Resources for the Graphing Calculator, study strategies and links to College Board practice.",
      },
      {
        question: "How do I practice a skill from Question Bank?",
        answer:
          "Choose a subject, topic, difficulty and skill, then choose Set up practice. Text search only filters the bank. A narrow filter can give you fewer questions than your limit. Submit before leaving Practice to save the result.",
      },
      {
        question: "How do I add a study plan to my calendar?",
        answer:
          "In Study Planner, choose Build study plan and set your availability. Select Generate my plan to save your available times and preview the tasks. Choose Apply study plan to schedule them. Marking a study task complete does not submit a classroom assignment.",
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
