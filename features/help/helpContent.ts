import { dynamicWorkspaceEnabled } from "../../lib/domain/workspace-experience.ts";
import type { Page } from "@/features/studio/model";
import type { AccountRole } from "@/lib/roles";

type Guide = {
  keywords?: string;
  question: string;
  answer: string;
  publicLink?: { label: string; href: string };
  destination?: Page;
  role?: AccountRole;
};

const signIn = { label: "Go to sign in", href: "/?entry=login" };

export const HELP_TOPICS: readonly {
  id: string;
  title: string;
  guides: readonly Guide[];
}[] = [
  {
    id: "accounts",
    title: "Accounts and sign-in",
    guides: [
      {
        question: "Which account should I choose?",
        answer:
          "Open your private invitation link and use the invited email and role. Students practice and join classes, parents request access to a learner, and learning centers coordinate classes. With an instructor invitation, verify your email and sign in to submit your request. You can use the student workspace while waiting for administrator approval.",
      },
      {
        publicLink: signIn,
        question: "Where is my verification or password reset link?",
        keywords: "recovery forgotten password missing email",
        answer:
          "Check your inbox and spam folder. Verification links expire after 24 hours and password reset links after 15 minutes. Each works once. On the sign-in screen, choose Resend verification email or Forgot password? If the link was saved locally, follow the mailbox instructions on the computer running SAT Studio.",
      },
      {
        publicLink: signIn,
        question: "Why can’t I sign in after registering?",
        keywords: "login log in signup sign up",
        answer:
          "Verify your email before signing in. If delivery is unavailable, a verification link cannot be sent. Check the sign-in screen again when delivery is restored, then choose Resend verification email. Keep your password and verification link private.",
      },
      {
        destination: "settings",
        question: "How do I change my password or email address?",
        keywords: "update credentials security new email change code",
        answer:
          "Save your work first. In Settings, open Manage sign-in details and enter your current password. Choose a different password with 8–128 characters or verify your new email with the latest code within 15 minutes. Disconnect Google before changing a linked address. A successful change signs you out on every device.",
      },
      ...(dynamicWorkspaceEnabled ? [{
        question: "How do I switch workspace layouts?",
        keywords: "design appearance theme dynamic grouped menu section tabs",
        answer:
          "Students can open Profile & Settings, choose a design under Student workspace and select Apply workspace design. Other roles can use Workspace layout in the navigation menu. Switching layouts keeps the same account, permissions and saved work.",
      }] : []),
      {
        question: "How do I report a problem or check a request?",
        keywords: "contact support case ticket academic correction safety privacy incident",
        answer:
          "In your workspace, open Help & guides and select Support requests. Choose a category and describe what happened. Include the page or item ID. Leave out passwords, payment details, personal information and test content. Return to Support requests to check the status and any reply.",
      },
      {
        destination: "admin-approvals",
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
        destination: "practice",
        question: "Should I start with Practice or SAT Exams?",
        answer:
          "Choose a topic in Practice or take the untimed 16-question diagnostic. For timed work, open SAT Exams and choose Open practice tests. SAT Studio reports practice accuracy. Visit College Board for official practice materials.",
      },
      {
        destination: "exams",
        publicLink: { label: "Explore the exam format", href: "/digital-sat" },
        question: "How long are full and compact exams?",
        keywords: "timing duration fixed adaptive",
        answer:
          "The standard full simulation has 98 questions and 134 minutes of testing, plus a 10-minute break before Math. The compact exam has 32 questions in 44 minutes with no scheduled break. In adaptive mode, your first module in each section determines the difficulty of the second.",
      },
      {
        destination: "exams",
        question: "How do I practice one section or take a mini exam?",
        keywords: "shorter test single module personalized short timed",
        publicLink: { label: "Compare shorter exams", href: "/digital-sat#frequently-asked-questions" },
        answer:
          "In SAT Exams, choose Browse latest SAT exams and open an available form to practice a two-module section or a single module. For a shorter session, look under Personalized mini exams. Each mini exam has 5 questions in 7 minutes. It needs five unused questions in one section on skills you missed recently.",
      },
      {
        question: "How do I use approved extra time?",
        keywords: "timing accommodation extension",
        answer:
          "If you have extra time approval in SAT Studio, choose Extend practice time before the module ends and confirm. This adds 50% to that module’s standard time. Repeat for each module where you need it. The practice setting applies only in SAT Studio.",
      },
      {
        destination: "exams",
        question: "Where do I resume an exam or review a result?",
        keywords: "timer session interrupted",
        answer:
          "Reopen SAT Exams within 24 hours of starting. Module timers keep running while you’re away. For exam history, find Previous mock exams and choose a completed attempt to review. Completed results remain available after the recovery window ends.",
      },
      {
        question: "What if an exam answer fails to save?",
        answer:
          "Keep the exam open, check your connection and choose Retry unsaved answers if available. If you see a recovery prompt, Restore browser answers can replace or clear saved responses. Choose Keep server answers to discard the unsaved edits. Only answers confirmed before the module deadline count.",
      },
      {
        destination: "history",
        question: "How do I add a test score to Score Progress?",
        answer:
          "Choose Log a score in Score Progress. Enter the date, source and both section scores from your score report. SAT Studio shows practice accuracy separately and does not convert it into a predicted SAT score.",
      },
    ],
  },
  {
    id: "saved-work",
    title: "Saved work and recovery",
    guides: [
      {
        question: "What should I do if saving pauses?",
        keywords: "cloud sync conflict paused lost changes",
        answer:
          "Check the save status at the top of the student workspace and keep the tab open. If you see Save failed, check your connection and choose Retry saving. For a version conflict, choose Download unsaved copy before Load latest saved version. The copy may include a private exam resume token. Never share it. Loading the saved version replaces edits in this tab.",
      },
      {
        destination: "settings",
        role: "student",
        question: "How do I keep a copy of my study records?",
        answer:
          "In Profile & Settings, open Data & recovery. Choose Export JSON backup for study records and completed exam history, or Export score history for a CSV of recorded scores. Keep both files private. A JSON export excludes access to unfinished exams.",
      },
      {
        destination: "settings",
        role: "student",
        question: "What happens to an unfinished exam if I import a JSON backup?",
        answer:
          "Restore from JSON keeps the unfinished exam already in your account. It can replace newer scores and study tasks. Export your current JSON backup before choosing a file and confirming replacement. For a daily snapshot, finish the exam first.",
      },
      {
        destination: "settings",
        role: "student",
        question: "How do I restore a daily snapshot?",
        answer:
          "Finish any active exam and wait for saving to complete. In Data & recovery, choose Preview backup and compare dates and records. Download a current JSON backup first. Type RESTORE only to replace your progress. Completed exam history stays in your account.",
      },
    ],
  },
  {
    id: "classrooms",
    title: "Classrooms and permissions",
    guides: [
      {
        destination: "classrooms",
        role: "student",
        question: "How do I join a classroom?",
        keywords: "class code enrollment",
        answer:
          "In My Classrooms, choose Join classroom. Enter your teacher’s join code and select Request to join. Review any center enrollment disclosure before confirming. Check My Teachers for approval. Your personal practice stays separate from classroom activity.",
      },
      {
        destination: "student-assignments",
        question: "Where are my assignments and feedback?",
        answer:
          "Open Assignments to check deadlines across approved classes. Choose an activity to open it in its classroom. Submitted work and instructor feedback stay separate from your personal practice.",
      },
      {
        destination: "student-messages",
        question: "How do I reply to a private message?",
        answer:
          "Open Messages and choose the classroom. Check the instructor and class name before sending. A message alert opens that conversation while your enrollment is approved. Mark all read in Notifications clears the alerts only. Open the conversation to read the messages.",
      },
      {
        destination: "student-teachers",
        question: "How do I book student office hours?",
        keywords: "appointment waitlist",
        answer:
          "Open My Teachers and find Office hours. Expand your class to see available times in your device’s time zone. If a time is full, choose Join waiting list. Check back and choose Confirm released place if a spot opens for you.",
      },
      {
        destination: "instructor-calendar",
        question: "How do I offer a guardian meeting?",
        keywords: "appointment family meetings",
        answer:
          "In Sessions & Calendar, find Family meetings and expand the class. Set the start time and length. Leave Student office hours unchecked for a guardian appointment. Check it to offer the time to students instead. Review the audience before choosing Offer meeting.",
      },
      {
        destination: "parent-calendar",
        question: "How do I book a family meeting?",
        keywords: "appointment teacher conference",
        answer:
          "In Study Calendar, select the learner. Family meetings require both calendar and assignment sharing. Expand the class, check the local time and choose Book meeting. The instructor sees your name and the learner’s name. Return here to cancel a booking.",
      },
      {
        destination: "center-calendar",
        question: "How do I reserve a room for a class?",
        keywords: "room bookings reservations",
        answer:
          "In Calendar, open Rooms and reservations. Choose a managed classroom and a scheduled session. Select an available room and choose Reserve and show on class calendar. For a separate booking, enter the time and seats needed, then choose Reserve room.",
      },
      {
        destination: "instructor-gradebook",
        question: "How do I export a filtered gradebook?",
        answer:
          "Open Gradebook and choose a classroom. Filter by student, activity, submission status or feedback. Export filtered CSV includes every matching record, even beyond the rows on screen. Use Clear filters to return to the full class. Keep the file private.",
      },
      {
        destination: "parent-progress",
        question: "How do I download a progress report for one learner?",
        answer:
          "In Child Progress, select the learner and choose Export progress report. The student must share scores or study activity. If sharing changes, refresh and check the selected learner before trying again. Keep downloaded files private.",
      },
      {
        destination: "center-reports",
        question: "How do I read a classroom report?",
        keywords: "branch totals seats",
        answer:
          "In Reports, filter by branch or classroom. Instructors approve reporting separately for each class. The table groups totals by instructor. Export CSV gives one row per classroom. A student enrolled in two classes counts as two seats. Grade summaries require at least three graded learners in a class.",
      },
      {
        destination: "admin-analytics",
        question: "What does daily activity count?",
        keywords: "platform usage events",
        answer:
          "In Platform Analytics, choose the last 7 or 30 days and expand Daily activity. Each row breaks down the three event totals by UTC day. A person can generate several events. Today is still in progress.",
      },
      {
        destination: "admin-users",
        question: "How do I find an account by email?",
        answer:
          "In User Management, enter the exact registered email and choose Find user. Older accounts may be missing from the recent list. Confirm the email and current role before changing access.",
      },
      {
        destination: "admin-activity",
        question: "Where can I check a permission change?",
        keywords: "audit log actor history",
        answer:
          "Open Permission Activity and check Recent permission changes. Match the account, time and actor reference. Review the reason and outcome when listed. If more accounts exist beyond those reviewed, a missing entry does not rule out a change.",
      },
      {
        destination: "instructor-analytics",
        question: "Which students have overdue work?",
        answer:
          "In Class Analytics, choose a class. Under Student support overview, select Overdue work only. Clear the name filter or choose Reset overview to see the whole roster again. Check individual deadlines before following up.",
      },
      {
        destination: "instructor-analytics",
        question: "How do I check which topics my class needs to review?",
        answer:
          "In Class Analytics, choose a classroom. Topics appear after three graded answers in that topic, with the lowest accuracy first. Check individual submissions in Gradebook before choosing a follow-up activity. Missing work stays separate from answer accuracy.",
      },
      {
        destination: "center-calendar",
        question: "How do I export a teaching schedule?",
        answer:
          "In Calendar, choose a classroom and dates. Select Sessions only for lessons and exams, or All events to include deadlines. Export calendar downloads a file for your calendar app. Export again after schedule changes.",
      },
      {
        destination: "admin-centers",
        question: "Why is a learning center missing from the directory?",
        answer:
          "Look up the exact account email in User Management to include an older account in Learning Centers. A directory entry gives no access to private classroom work.",
      },
      {
        destination: "parent-children",
        question: "How do I connect with my child?",
        answer:
          "In the parent workspace, open My Children. Enter the student’s SAT Studio email and choose Request connection. The student reviews the request in Parent Connections. Wait for their approval before opening Child Progress.",
      },
      {
        destination: "parent-children",
        publicLink: { label: "Review family access", href: "/families#parent-linking" },
        question: "What can a parent see?",
        keywords: "privacy consent",
        answer:
          "In Parent Connections, a student approves each guardian and independently controls scores, study activity, assignments, attendance and calendar access. Assignment titles, deadlines, status and released feedback summaries require assignment sharing. Numeric results also require score sharing. The student can turn off assignment sharing or revoke the connection. Answers and private instructor comments stay private.",
      },
      {
        destination: "student-parent-access",
        question: "How do I stop sharing with a parent?",
        answer:
          "In Parent Connections, check the guardian’s email. Turn off a category to stop sharing it now. To stop later, enter a local end time for that category and choose Set expiry. Revoke the connection to end all sharing with this guardian. Other guardians keep their own permissions.",
      },
      {
        destination: "parent-assignments",
        question: "Why are assignments without deadlines missing?",
        answer:
          "In Assignment Overview, the Due by filter hides work without a deadline. Remove the date to keep your other filters, or choose Clear filters to see all shared work for the selected learner.",
      },
      {
        destination: "parent-assignments",
        question: "Why is Assignment Overview empty for my child?",
        answer:
          "In My Children, check that the student has approved your connection. Select that learner in Assignment Overview. If sharing is off, the student can enable it in Parent Connections. Check My Children for expired permissions. Numeric results also require score sharing.",
      },
      {
        destination: "instructor-centers",
        question: "Where do instructors review center requests?",
        answer:
          "Open Center Invitations to review requests. Connecting alone shares no classroom data. Approve Aggregate reports separately to share class totals, attendance counts and scheduled events. Only grant the classroom controls you want the center to manage. Choose Revoke classroom management to end access to that class’s controls, or Revoke access to end the connection and all management access.",
      },
      {
        destination: "center-classrooms",
        question: "How do I correct an attendance mark?",
        answer:
          "In Center Classrooms, open a class with attendance permission. Choose Attendance, select the student and date, then compare the saved mark. Choose a different status or Clear mark, enter a correction reason and select Save attendance. An unmarked day is not an absence.",
      },
      {
        destination: "center-classrooms",
        publicLink: { label: "Review center access", href: "/families#center-operations" },
        question: "When can a learning center manage a class?",
        answer:
          "In Instructors, invite the instructor to connect. After they accept, propose a class in Center Classrooms. The instructor chooses which controls to approve for that classroom. Check enrollment, scheduling and attendance separately. Report access alone does not grant management rights. Students review the center’s access to names, enrollment and attendance before joining. Revocation stops management and preserves classroom and learner records.",
      },
    ],
  },
  {
    id: "answer-reviews",
    title: "Answer reviews",
    guides: [
      {
        destination: "mistakes",
        question: "How do I dispute a marked answer?",
        keywords: "answer dispute wrong key grading challenge",
        answer:
          "Open Answer disputes and corrections in Mistake-to-Mastery or Help. Choose a review source, then Report a disputed answer. Select the released response and explain what needs review. Check the outcome here. Submitting a dispute leaves your grade unchanged.",
      },
      {
        destination: "instructor-feedback",
        question: "Where do I review a classroom answer dispute?",
        keywords: "review dispute grading decision",
        answer:
          "Open Feedback and expand Answer disputes and corrections. Choose the classroom under Review source. Compare the released response with the question version used for that attempt. Check the saved decision before discussing a grade change with the learner.",
      },
      {
        destination: "admin-security",
        question: "How do I check a grade revision before approval?",
        keywords: "grade revision disputed answer key preview",
        answer:
          "For personal practice and exam disputes, the primary administrator opens Answer disputes and corrections in Security Center. Check the question version, proposed key and affected results. A preview changes no grades. If the underlying work changes, review a fresh preview before approving.",
      },
      {
        destination: "instructor-analytics",
        question: "How do I check whether reteaching helped?",
        keywords: "reteaching outcomes corrective lesson independent checks",
        answer:
          "In Class Analytics, choose the class and open Reteaching, distractors & calibration. Compare results for learners with both checks. A fresh independent response and a delayed check can show mastery without changing the original homework grade.",
      },
    ],
  },
  {
    id: "progress-reports",
    title: "Progress reports",
    guides: [
      {
        destination: "insights",
        question: "Where is my weekly practice recap?",
        keywords: "practice estimate confidence",
        answer:
          "In Analytics, compare this week with the previous week. Use the suggested skill to plan more practice. Check Skill evidence for independent attempts. Use your practice estimate to plan study time. Only College Board issues official SAT scores.",
      },
      {
        destination: "student-parent-access",
        question: "How do I approve a monthly report for a parent?",
        keywords: "monthly report approval guardian",
        answer:
          "In Parent Connections, check the guardian and the sharing permissions. Open Monthly reports, choose the month and read the exact text before approving or rejecting it. Changes to permissions, results or the recipient require a new review. Approval does not send email.",
      },
      {
        destination: "parent-progress",
        question: "Why is my child’s monthly report missing?",
        keywords: "monthly report inbox",
        answer:
          "In Child Progress, select the learner and open Monthly reports. Check the month and year in UTC. A report needs the student’s approval for you and current sharing permission. Delivery is limited to a local test inbox. You can still check shared results on this page.",
      },
      {
        destination: "center-reports",
        question: "How do I compare academic periods for a class?",
        keywords: "academic follow-up demand forecast anonymous course feedback review meetings",
        answer:
          "In Reports, choose one classroom with reporting approval. Under Academic follow-up, enter the UTC dates and choose Compare periods. Results for small groups are withheld. An unavailable result is different from a zero. Expand Anonymous course feedback or Academic review meetings for that class.",
      },
      {
        destination: "admin-analytics",
        question: "What do learning outcomes count?",
        keywords: "learning outcomes activity cohort",
        answer:
          "In Platform Analytics, find Learning outcomes. Choose a reporting period and activity cohort to compare distinct learners across two periods. Event totals can be higher because one person may take several actions.",
      },
      {
        destination: "dashboard",
        role: "admin",
        question: "Where do I find the daily owner briefing?",
        keywords: "owner briefing overdue queue",
        answer:
          "Open Overview and refresh the Daily owner briefing. Filter the queue and open the record to act on it. The briefing only shows items you can review. Refresh after a decision to check what remains.",
      },
    ],
  },
  {
    id: "billing",
    title: "Plans and payments",
    guides: [
      {
        destination: "billing",
        publicLink: { label: "View planned passes", href: "/pricing" },
        question: "How do prepaid passes work?",
        keywords: "prices pricing cost",
        answer:
          "Live checkout is closed. Students can check Plans & Billing and parents can check Plans & Gifts. A prepaid pass requires one confirmed payment in Egyptian pounds (EGP) and never renews automatically. Test orders do not activate a pass.",
      },
      {
        destination: "billing",
        question: "What if payment is still pending?",
        answer:
          "Find the order reference in Payment history. Choose Refresh payment status when available. If checkout was interrupted, use the saved attempt to check the order before trying to pay again.",
      },
      {
        destination: "billing",
        publicLink: { label: "Review payment support", href: "/refunds" },
        question: "Where can I check a refund or billing review?",
        answer:
          "Open Payment history in the account that placed the order. A verified refund shows the amount returned. If the order needs review, choose Support requests in Help & guides. Include the order reference. Never send card details, passwords or verification links.",
      },
      {
        destination: "billing",
        role: "parent",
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
        destination: "methodology",
        publicLink: { label: "Browse external resources", href: "/resources#public-official-links" },
        question: "Where can I find lessons and official practice?",
        answer:
          "Use Lessons for SAT concepts and Vocabulary for flashcards. Open SAT Resources for the Graphing Calculator, study strategies and links to College Board practice.",
      },
      {
        destination: "question-bank",
        question: "How do I practice a skill from Question Bank?",
        answer:
          "Use Set up practice for the current filters or Practice skill for the skill on one question. Both keep the difficulty you chose. Text search only filters the bank. Your set can be shorter than the limit if fewer questions match.",
      },
      {
        destination: "methodology",
        question: "Where can I use a calculator?",
        answer:
          "Open Graphing Calculator in SAT Resources, or choose Calculator on a Math question. Use Desmos graphing, Desmos scientific or the offline calculator. The exam timer keeps running.",
      },
      {
        destination: "plan",
        question: "Does completing a reminder submit my assignment?",
        answer:
          "Marking a study task complete updates your personal checklist only. In Study Planner, choose Completed and select Open classroom activity on the reminder. Check the assignment status and submit your work in the classroom.",
      },
      {
        destination: "plan",
        question: "How do I add one task or find an unscheduled task?",
        answer:
          "In Study Planner, use New task to skip an existing list. Enter a title and choose a topic. Clear the date to keep the task off your calendar, then select Add study task. Choose Unscheduled in the study task filter to find it later.",
      },
      {
        destination: "plan",
        question: "How do I add a study plan to my calendar?",
        answer:
          "In Study Planner, choose Build study plan and set your availability. Select Generate my plan to save your available times and preview the tasks. Choose Apply study plan to schedule them.",
      },
      {
        destination: "mistakes",
        question: "Where can I review missed or saved questions?",
        answer:
          "Use Mistake-to-Mastery to review missed, guessed, flagged or assisted answers from completed practice and exams. Retry bookmarks in Saved Questions without changing the original result. For a full exam review, open the completed attempt in SAT Exams.",
      },
      {
        destination: "tutor",
        question: "When are AI tools available?",
        answer:
          "When available, AI Study Tutor explains questions and AI Study Agent suggests what to study. Check the advice before applying changes to your plan. If coaching is unavailable, open Mistake-to-Mastery to review missed practice questions.",
      },
    ],
  },
] as const;

export function guideDestination(
  guide: Guide,
  role: AccountRole | null | undefined,
  pages: ReadonlyMap<Page, string>,
) {
  if (!role || !guide.destination || (guide.role && guide.role !== role)) return;
  const label = pages.get(guide.destination);
  if (label) return { id: guide.destination, label };
}

function guideWords(value: string) {
  return value.normalize("NFKC").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

export function searchHelpTopics(query: string, include?: (guide: Guide) => boolean) {
  const terms = guideWords(query.replace(/&/g, " and "));
  if (!guideWords(query).length && query.trim()) return [];
  // Keep stable topic groups, with the best direct match first for keyboard users.
  return HELP_TOPICS.flatMap((topic) => {
    const title = guideWords(topic.title.replace(/&/g, " and "));
    const matches = topic.guides.flatMap((guide) => {
      if (include && !include(guide)) return [];
      const question = guideWords(guide.question.replace(/&/g, " and "));
      const keywords = guideWords(guide.keywords ?? "");
      const answer = guideWords(guide.answer.replace(/&/g, " and "));
      let score = 0;
      for (const term of terms) {
        const matchesTerm = (word: string) => word.startsWith(term);
        if (question.some(matchesTerm)) score += 3;
        else if (keywords.some(matchesTerm)) score += 2;
        else if (answer.some(matchesTerm)) score++;
        else if (!title.some(matchesTerm)) return [];
      }
      return [{ guide, score }];
    }).sort((a, b) => b.score - a.score);
    if (!matches.length) return [];
    return [{
      score: matches[0].score,
      topic: { ...topic, guides: matches.map(({ guide }) => guide) },
    }];
  }).sort((a, b) => b.score - a.score).map(({ topic }) => topic);
}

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
