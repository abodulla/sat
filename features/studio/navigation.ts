import {
  BookMarked,
  BookOpen,
  CalendarDays,
  Bookmark,
  Languages,
  LibraryBig,
  FileCheck2,
  Lightbulb,
  ChartColumn,
  ClipboardList,
  History,
  LayoutDashboard,
  MessageCircle,
  BrainCircuit,
  School,
  Settings,
  ShieldCheck,
  Target,
  Users,
  CalendarCheck,
  ClipboardCheck,
  BarChart3,
  ListChecks,
  Library,
  UserCheck,
  Activity,
  LockKeyhole,
  Building2,
  UserRoundCheck,
  HeartHandshake,
  UserRoundPlus,
  BookUser,
  ChartPie,
  Bell,
  MessageSquare,
  Database,
  FileSpreadsheet,
  Layers,
  CreditCard,
  Gift,
  CircleHelp,
  type LucideIcon,
} from "lucide-react";
import type { Page } from "./model";
import type { AccountRole } from "@/lib/roles";
import { isBillingOrderId } from "../../lib/domain/billing.ts";

export type ExamWorkspace = "sat";
export type NavigationItem = {
  id: Page;
  label: string;
  icon: LucideIcon;
  keywords?: string;
};
export type NavigationGroup = {
  label: string;
  items: readonly NavigationItem[];
};

/** The approved Hybrid student navigation with full SAT educational destinations. */
export const NAVIGATION_GROUPS: readonly NavigationGroup[] = [
  {
    label: "LEARNING",
    items: [
      {
        id: "dashboard",
        label: "Overview",
        icon: LayoutDashboard,
        keywords: "dashboard home student goals",
      },
      {
        id: "exams",
        label: "SAT Exams",
        icon: FileCheck2,
        keywords:
          "digital sat 98 questions full length compact mock test exam simulator history resume results",
      },
      {
        id: "practice",
        label: "Practice",
        icon: BookOpen,
        keywords: "reading writing math drills practice diagnostic",
      },
      {
        id: "question-bank",
        label: "Question Bank",
        icon: Layers,
        keywords: "sat question bank explorer filter search questions skill difficulty",
      },
      {
        id: "concepts",
        label: "Lessons",
        icon: LibraryBig,
        keywords: "grammar math courses lesson library",
      },
      {
        id: "vocabulary",
        label: "Vocabulary",
        icon: Languages,
        keywords: "word review flashcards vocabulary studio",
      },
      {
        id: "methodology",
        label: "SAT Resources",
        icon: Lightbulb,
        keywords: "official sat guidance strategies resources math graphing calculator scientific calculator desmos",
      },
    ],
  },
  {
    label: "MY PROGRESS",
    items: [
      {
        id: "mistakes",
        label: "Mistake-to-Mastery",
        icon: BookMarked,
        keywords: "incorrect review recovery mastery engine answer dispute marked wrong key",
      },
      {
        id: "insights",
        label: "Analytics",
        icon: ChartColumn,
        keywords: "skills accuracy performance trends analytics weekly practice recap estimate confidence",
      },
      {
        id: "history",
        label: "Score Progress",
        icon: History,
        keywords: "sat scores past practice results score trend",
      },
      {
        id: "plan",
        label: "Study Planner",
        icon: ClipboardList,
        keywords: "study tasks plans goals planner",
      },
      {
        id: "calendar",
        label: "Calendar",
        icon: CalendarDays,
        keywords: "study schedule due dates events",
      },
      {
        id: "bookmarks",
        label: "Saved Questions",
        icon: Bookmark,
        keywords: "saved review bookmarks questions handbook whiteboard formula grammar books shared resources",
      },
    ],
  },
  {
    label: "MY CLASSROOM",
    items: [
      {
        id: "classrooms",
        label: "My Classrooms",
        icon: School,
        keywords: "instructors enrollment class courses",
      },
      {
        id: "student-assignments",
        label: "Assignments",
        icon: ClipboardCheck,
        keywords: "classroom homework quiz feedback grades assignments",
      },
      {
        id: "student-teachers",
        label: "My Teachers",
        icon: Users,
        keywords: "teachers instructors list contacts office hours waiting list",
      },
      {
        id: "student-messages",
        label: "Messages",
        icon: MessageSquare,
        keywords: "announcements teacher messages updates",
      },
    ],
  },
  {
    label: "PERSONAL",
    items: [
      {
        id: "tutor",
        label: "AI Study Tutor",
        icon: MessageCircle,
        keywords: "explanations tutoring chat tutor",
      },
      {
        id: "agent",
        label: "AI Study Agent",
        icon: BrainCircuit,
        keywords: "study advice personal lessons agent",
      },
      {
        id: "student-notifications",
        label: "Notifications",
        icon: Bell,
        keywords: "alerts feedback updates notifications",
      },
      {
        id: "student-parent-access",
        label: "Parent Connections",
        icon: HeartHandshake,
        keywords: "privacy student consent approval revoke parents assignment sharing guardian expiry monthly report approve",
      },
      {
        id: "billing",
        label: "Plans & Billing",
        icon: CreditCard,
        keywords: "payment history plans prepaid pass egypt egp paymob refunds orders",
      },
      {
        id: "settings",
        label: "Profile & Settings",
        icon: Settings,
        keywords: "profile backups snapshots account settings restore export import json csv staff access requests instructor administrator display name photo target",
      },
    ],
  },
];

export const NAVIGATION_ITEMS = NAVIGATION_GROUPS.flatMap(
  (group) => group.items,
);

export const PAGE_LABELS: Record<Page, string> = {
  dashboard: "Overview",
  help: "Help & guides",
  // Student
  "question-bank": "Question Bank",
  exams: "SAT Exams",
  practice: "Practice",
  concepts: "Lessons",
  vocabulary: "Vocabulary",
  methodology: "SAT Resources",
  mistakes: "Mistake-to-Mastery",
  insights: "Analytics",
  history: "Score Progress",
  plan: "Study Planner",
  calendar: "Calendar",
  bookmarks: "Saved Questions",
  classrooms: "My Classrooms",
  "student-assignments": "Assignments",
  "student-teachers": "My Teachers",
  "student-messages": "Messages",
  tutor: "AI Study Tutor",
  agent: "AI Study Agent",
  "student-notifications": "Notifications",
  "student-parent-access": "Parent Connections",
  "add-test": "Record SAT Score",
  daily: "Today's Study Plan",
  settings: "Profile & Settings",
  billing: "Plans & Billing",

  // Instructor
  "instructor-students": "My Students",
  "instructor-assignments": "Assignments & Quizzes",
  "instructor-question-bank": "Question Bank Builder",
  "instructor-gradebook": "Gradebook",
  "instructor-feedback": "Feedback",
  "instructor-analytics": "Class Analytics",
  "instructor-lessons": "Lesson Materials",
  "instructor-calendar": "Sessions & Calendar",
  "instructor-messages": "Messages",
  "instructor-centers": "Center Invitations",

  // Parent
  "parent-children": "My Children",
  "parent-progress": "Child Progress",
  "parent-calendar": "Study Calendar",
  "parent-assignments": "Assignment Overview",
  "parent-notifications": "Notifications",

  // Center
  "center-instructors": "Instructors",
  "center-students": "Students & Relationships",
  "center-classrooms": "Center Classrooms",
  "center-performance": "Center Performance",
  "center-calendar": "Calendar",
  "center-reports": "Reports",
  "center-notifications": "Notifications",

  // Admin
  "admin-users": "User Management",
  "admin-roles": "Role Permissions",
  "admin-approvals": "Staff Approvals",
  "admin-centers": "Learning Centers",
  "admin-classrooms": "Classroom Directory",
  "admin-content": "Content Governance",
  "admin-security": "Security Center",
  "admin-activity": "Permission Activity",
  "admin-database": "Database Reliability",
  "admin-backups": "Backup & Recovery",
  "admin-analytics": "Platform Analytics",
  "admin-integrations": "Integrations",
  "admin-billing": "Billing & Plans",
};

/** Presentation labels do not grant access: authorization remains server-side. */
export function navigationForRole(
  role: AccountRole | null,
  workspace: ExamWorkspace | null = "sat",
): readonly NavigationGroup[] {
  void workspace;
  if (role === "admin")
    return [
      {
        label: "ADMINISTRATION",
        items: [
          {
            id: "dashboard",
            label: "Overview",
            icon: LayoutDashboard,
            keywords: "admin overview health daily owner briefing overdue queue",
          },
          {
            id: "admin-users",
            label: "User Management",
            icon: Users,
            keywords: "users directory accounts find user exact email",
          },
          {
            id: "admin-roles",
            label: "Role Permissions",
            icon: UserCheck,
            keywords: "roles permissions staff promotion fictional preview",
          },
          {
            id: "admin-approvals",
            label: "Staff Approvals",
            icon: UserRoundCheck,
            keywords: "instructor approvals admin approvals staff access requests",
          },
          {
            id: "admin-centers",
            label: "Learning Centers",
            icon: Building2,
            keywords: "centers organizations partnerships",
          },
          {
            id: "admin-classrooms",
            label: "Classroom Directory",
            icon: School,
            keywords: "directory classrooms inspect courses",
          },
          {
            id: "admin-content",
            label: "Content Governance",
            icon: Library,
            keywords: "content questions licenses bank governance glossary publishing rights calendar coverage duplicates",
          },
          {
            id: "admin-security",
            label: "Security Center",
            icon: LockKeyhole,
            keywords: "privacy encryption moderation appeals support response library chat suspension grade revision disputed answer key preview",
          },
          {
            id: "admin-activity",
            label: "Permission Activity",
            icon: Activity,
            keywords: "audit changes history logs actor reference",
          },
          {
            id: "admin-database",
            label: "Database Reliability",
            icon: Database,
            keywords: "database reliability integrity store",
          },
          {
            id: "admin-backups",
            label: "Backup & Recovery",
            icon: ShieldCheck,
            keywords: "backups recovery archives restore rollback rehearsal reconciliation",
          },
          {
            id: "admin-analytics",
            label: "Platform Analytics",
            icon: BarChart3,
            keywords: "platform metrics analytics usage AI quality quotas flagged answers compare explanations provider costs events daily activity learning outcomes cohort",
          },
          {
            id: "admin-integrations",
            label: "Integrations",
            icon: Layers,
            keywords: "integrations vercel resend blob redis ai service status monitoring outages incidents communications audience settings corrective actions",
          },
          {
            id: "admin-billing",
            label: "Billing & Plans",
            icon: CreditCard,
            keywords: "payments plans prices paymob egypt egp refunds family pricing simulation licenses demand forecast sponsorship reconciliation receipts",
          },
        ],
      },
      {
        label: "ACCOUNT",
        items: [
          {
            id: "settings",
            label: "Settings",
            icon: Settings,
            keywords: "profile display name",
          },
        ],
      },
    ];
  if (role === "instructor")
    return [
      {
        label: "WORKSPACE",
        items: [
          {
            id: "dashboard",
            label: "Overview",
            icon: LayoutDashboard,
            keywords: "teacher overview command center",
          },
          {
            id: "classrooms",
            label: "My Classrooms",
            icon: School,
            keywords: "create join approvals courses",
          },
        ],
      },
      {
        label: "TEACHING",
        items: [
          {
            id: "instructor-students",
            label: "My Students",
            icon: Users,
            keywords: "members rosters enrollment students",
          },
          {
            id: "instructor-assignments",
            label: "Assignments & Quizzes",
            icon: ClipboardCheck,
            keywords: "homework quizzes assessments",
          },
          {
            id: "instructor-question-bank",
            label: "Question Bank Builder",
            icon: Library,
            keywords: "questions publish original bank author",
          },
          {
            id: "instructor-lessons",
            label: "Lesson Materials",
            icon: LibraryBig,
            keywords: "lessons courses classroom materials upload download files portfolio sequences whiteboard formula grammar resources",
          },
        ],
      },
      {
        label: "INSIGHTS & GRADING",
        items: [
          {
            id: "instructor-gradebook",
            label: "Gradebook",
            icon: ListChecks,
            keywords: "submissions grading scores marks export filtered gradebook csv",
          },
          {
            id: "instructor-feedback",
            label: "Feedback",
            icon: FileCheck2,
            keywords: "feedback reviews rubrics comments classroom answer dispute",
          },
          {
            id: "instructor-analytics",
            label: "Class Analytics",
            icon: BarChart3,
            keywords: "performance learning metrics insights overdue work reteaching outcomes corrective lesson independent checks",
          },
        ],
      },
      {
        label: "COMMUNICATION & SCHEDULE",
        items: [
          {
            id: "instructor-calendar",
            label: "Sessions & Calendar",
            icon: CalendarCheck,
            keywords: "schedule events live sessions timetable family meetings guardian appointments office hours",
          },
          {
            id: "instructor-messages",
            label: "Messages",
            icon: MessageSquare,
            keywords: "announcements class updates communications",
          },
          {
            id: "instructor-centers",
            label: "Center Invitations",
            icon: Building2,
            keywords: "accept decline center access partnerships teaching duties delegation permission reviews",
          },
        ],
      },
      {
        label: "ACCOUNT",
        items: [
          {
            id: "settings",
            label: "Settings",
            icon: Settings,
            keywords: "profile display name staff access requests administrator",
          },
        ],
      },
    ];
  if (role === "parent")
    return [
      {
        label: "FAMILY",
        items: [
          {
            id: "dashboard",
            label: "Overview",
            icon: LayoutDashboard,
            keywords: "home children overview",
          },
          {
            id: "parent-children",
            label: "My Children",
            icon: BookUser,
            keywords: "link invitations approval children connection requests",
          },
          {
            id: "parent-progress",
            label: "Child Progress",
            icon: ChartPie,
            keywords: "practice tests accuracy progress download report monthly reports inbox milestones",
          },
          {
            id: "parent-calendar",
            label: "Study Calendar",
            icon: CalendarDays,
            keywords: "scheduled tasks dates consistency family meetings book appointment",
          },
          {
            id: "parent-assignments",
            label: "Assignment Overview",
            icon: ClipboardCheck,
            keywords: "homework quizzes completion status consent deadlines due by late",
          },
          {
            id: "parent-notifications",
            label: "Notifications",
            icon: Bell,
            keywords: "requests alerts status consent",
          },
          {
            id: "billing",
            label: "Plans & Gifts",
            icon: Gift,
            keywords: "parent gifts payment history plans prepaid pass children paymob egp refunds orders",
          },
        ],
      },
      {
        label: "ACCOUNT",
        items: [
          {
            id: "settings",
            label: "Settings",
            icon: Settings,
            keywords: "profile settings display name",
          },
        ],
      },
    ];
  if (role === "center")
    return [
      {
        label: "CENTER MANAGEMENT",
        items: [
          {
            id: "dashboard",
            label: "Overview",
            icon: LayoutDashboard,
            keywords: "organization center overview",
          },
          {
            id: "center-instructors",
            label: "Instructors",
            icon: UserRoundPlus,
            keywords: "invite teacher instructor team",
          },
          {
            id: "center-students",
            label: "Students & Relationships",
            icon: Users,
            keywords: "authorized student relationships seats",
          },
          {
            id: "center-classrooms",
            label: "Center Classrooms",
            icon: School,
            keywords: "shared classrooms courses sections resources templates approvals attendance correction mark enrollment management proposals",
          },
          {
            id: "center-performance",
            label: "Center Performance",
            icon: BarChart3,
            keywords: "submissions aggregate metrics kpis",
          },
          {
            id: "center-calendar",
            label: "Calendar",
            icon: CalendarDays,
            keywords: "sessions lessons events timetable schedule reserve room reservations bookings",
          },
          {
            id: "center-reports",
            label: "Reports",
            icon: FileSpreadsheet,
            keywords: "attendance export csv compliance reports classroom branch totals seats academic follow up compare periods demand forecast anonymous course feedback review meetings",
          },
          {
            id: "center-notifications",
            label: "Notifications",
            icon: Bell,
            keywords: "invitations approvals alerts",
          },
        ],
      },
      {
        label: "ACCOUNT",
        items: [
          {
            id: "settings",
            label: "Settings",
            icon: Settings,
            keywords: "profile center settings display name",
          },
        ],
      },
    ];
  return NAVIGATION_GROUPS;
}

export function workspaceTitle(
  role: AccountRole | null,
  workspace: ExamWorkspace | null,
  page: Page,
) {
  return navigationForRole(role, workspace)
    .flatMap((group) => group.items)
    .find((item) => item.id === page)?.label ?? PAGE_LABELS[page];
}

export const HELP_NAVIGATION: NavigationItem = {
  id: "help",
  label: PAGE_LABELS.help,
  icon: CircleHelp,
  keywords: "support guides verification recovery privacy permissions password reset sign in login email contact report a problem requests incident academic correction",
};

function searchWords(value: string) {
  return value.toLowerCase().replace(/&/g, " and ").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

export function searchNavigation(
  query: string,
  role: AccountRole | null = null,
  workspace: ExamWorkspace | null = "sat",
): NavigationItem[] {
  const entries = [
    ...navigationForRole(role, workspace).flatMap((group) => group.items),
    HELP_NAVIGATION,
  ];
  const words = searchWords(query);
  if (!words.length) return query.trim() ? [] : entries;
  // Enter opens the first result. Prefer page titles over aliases, keeping
  // the familiar menu order within each group of matches.
  const matches = (tokens: string[]) =>
    words.every((word) => tokens.some((token) => token.startsWith(word)));
  const titles: NavigationItem[] = [];
  const aliases: NavigationItem[] = [];
  for (const item of entries) {
    const label = searchWords(item.label);
    if (matches(label)) titles.push(item);
    else {
      const account = item.id === "settings" ? "change password email address credentials" : "";
      if (matches([...label, ...searchWords([item.id, item.keywords, account].join(" "))]))
        aliases.push(item);
    }
  }
  return [...titles, ...aliases];
}

/** Role menus improve discovery. The API still enforces every permission. */
export function mayOpenPage(role: AccountRole | null, page: Page): boolean {
  if (!role) return false;
  if (page === "help") return true;
  if (page === "add-test" || page === "daily") return role === "student";
  return navigationForRole(role).some((group) =>
    group.items.some((item) => item.id === page),
  );
}

export function workspacePageFromUrl(
  search: URLSearchParams,
  role: AccountRole,
): Page {
  const view = search.get("view");
  if (view !== null) {
    const page = view as Page;
    return mayOpenPage(role, page) ? page : "dashboard";
  }
  const orderId = search.get("billingOrder");
  return mayOpenPage(role, "billing") && isBillingOrderId(orderId)
    ? "billing"
    : "dashboard";
}
