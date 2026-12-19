import "server-only";
import { searchNavigation } from "../../features/studio/navigation";
import type { AccountRole } from "../roles";

// Only authored fixtures and the shipped navigation catalog cross this boundary.
// The document runs in an opaque origin, with no scripts, forms or network access.
const samples: Record<string, string> = {
  exams: "Practice SAT · Completed · 98 questions",
  practice: "Algebra · 6 questions selected",
  "question-bank": "Reading and Writing · Transitions · Medium",
  concepts: "Linear equations · Lesson 2",
  vocabulary: "Inference · Due for review",
  methodology: "Digital SAT · Reading and Writing resources",
  mistakes: "Algebra · 2 questions to revisit",
  insights: "Practice accuracy · 8 of 10",
  history: "Practice SAT · 1180",
  plan: "Wednesday · Review linear equations",
  calendar: "4:00 PM · Practice session",
  bookmarks: "Transitions · 1 saved question",
  classrooms: "Algebra A · Ms. Vega · Enrolled",
  "student-assignments": "Systems quiz · Due Friday",
  "student-teachers": "Ms. Vega · Algebra A",
  "student-messages": "Ms. Vega · Bring your notes on Friday.",
  tutor: "Tutor example · How can I isolate x?",
  agent: "Study suggestion · Review your two missed algebra questions.",
  "student-notifications": "Systems quiz · Feedback available",
  "student-parent-access": "Riley · Scores shared · Assignments private",
  settings: "Profile · English · Local dates and times",
  billing: "Prepaid access · Checkout closed",
  "instructor-students": "Algebra A · Sam · Enrolled",
  "instructor-assignments": "Systems quiz · 5 questions",
  "instructor-question-bank": "Linear equations · 3 saved questions",
  "instructor-gradebook": "Sam · Systems quiz · 4 of 5",
  "instructor-feedback": "Sam · Reasoning · 3 of 4",
  "instructor-analytics": "Systems quiz · 8 of 10 submitted",
  "instructor-lessons": "Lesson notes · Algebra A",
  "instructor-calendar": "Wednesday · Algebra A · 4:00 PM",
  "instructor-messages": "Algebra A · Announcement to enrolled learners",
  "instructor-centers": "North campus · Attendance only · No gradebook",
  "parent-children": "Sam · Approved · Scores only",
  "parent-progress": "Sam · Shared practice score · 1180",
  "parent-calendar": "Private · Calendar sharing is off",
  "parent-assignments": "Private · Separate approval required",
  "parent-notifications": "Sam · New score shared",
  "center-instructors": "Ms. Vega · Connected · One approved classroom",
  "center-students": "Algebra A · Enrollment requests require acknowledgment",
  "center-classrooms": "North campus · Algebra A · Scheduling and reporting",
  "center-performance": "Algebra A · 10 enrollments",
  "center-calendar": "North campus · Room 2 · Wednesday at 4:00 PM",
  "center-reports": "Algebra A · 8 submissions · Aggregate only",
  "center-notifications": "Algebra A · Permission review due",
  "admin-users": "Ms. Vega · Instructor",
  "admin-roles": "Instructor · Classroom owner",
  "admin-approvals": "Jordan · Instructor request pending",
  "admin-centers": "North campus · Ownership under review",
  "admin-classrooms": "Algebra A · 10 enrollments",
  "admin-content": "Reading and Writing · Review queue",
  "admin-security": "Account protection · Verification required",
  "admin-activity": "Attendance coverage · Revoked",
  "admin-database": "Storage checks · Read-only view",
  "admin-backups": "Recovery snapshot · Restoration blocked in preview",
  "admin-analytics": "Classrooms · 1 active",
  "admin-integrations": "Provider connections · No live checks",
  "admin-billing": "Prepaid passes · No transactions",
  help: "Account and classroom guides",
};
const roles: Record<AccountRole, [string, string, string]> = {
  student: [
    "Student",
    "Sam · 2 study tasks today",
    "Personal progress stays separate from classroom records.",
  ],
  instructor: [
    "Instructor",
    "Ms. Vega · Algebra A · 10 learners",
    "Classroom ownership does not include personal study history.",
  ],
  parent: [
    "Parent",
    "Riley · One approved connection",
    "Only categories shared by the learner are visible.",
  ],
  center: [
    "Learning center",
    "North campus · One approved classroom",
    "An instructor connection alone reveals no classes, submissions or grades.",
  ],
  admin: [
    "Administrator",
    "Jordan · One pending request",
    "Only the primary administrator can approve administrator access.",
  ],
};
function escape(s: string) {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
export function rolePreview() {
  const views = (Object.keys(roles) as AccountRole[]).map((role) => {
    const [name, home, limit] = roles[role];
    const pages = searchNavigation("", role)
      .map((item) => {
        const sample = item.id === "dashboard" ? home : samples[item.id];
        if (!sample) throw new Error("Missing preview record");
        const label = escape(item.label);
        return (
          '<details name="pages-' +
          role +
          '"><summary>' +
          label +
          "</summary><article>" +
          escape(sample) +
          "</article></details>"
        );
      })
      .join("");
    return { name, content: "<p>" + escape(limit) + "</p>" + pages };
  });
  for (const duty of [
    "Attendance",
    "Grading",
    "Co-teacher",
    "Scheduling",
    "Enrollment",
    "Case triage",
    "Case reports",
  ]) {
    const example: Record<string, string> = {
      Attendance: "Sam · Present",
      Grading: "Systems quiz · 4 of 5 · Rubric available",
      "Co-teacher": "Class announcement · Bring your notes.",
      Scheduling: "Wednesday · Session at 4:00 PM",
      Enrollment: "Sam · Join request pending",
      "Case triage": "Support · High priority · Message hidden",
      "Case reports": "Support · Open · 3 cases · Aggregate only",
    };
    views.push({
      name: "Temporary · " + duty,
      content:
        (duty.startsWith("Case")
          ? "<p>Administrative coverage only. No account management or delegation.</p>"
          : "<p>North campus · Algebra A only. Other duties, branches and exports are unavailable.</p>") +
        '<details name="status-' +
        duty +
        '" open><summary>Active coverage</summary><article>' +
        example[duty] +
        '</article></details><details name="status-' +
        duty +
        '"><summary>Before activation</summary><article>No records available.</article></details><details name="status-' +
        duty +
        '"><summary>Expired or revoked</summary><article>Records hidden. Pending actions blocked.</article></details>',
    });
  }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'"><style>
  body{font:16px/1.5 system-ui;margin:16px;color:#172748;background:#f6f8fd}
  label,summary{cursor:pointer;padding:9px 12px;border-radius:10px;background:white;border:1px solid #bccbe4}
  header{display:flex;flex-wrap:wrap;gap:7px}label:has(:checked){background:#204faf;color:white}
  details{margin:7px 0}article{padding:14px;background:#e6efff;border-radius:10px}
  input:focus-visible,summary:focus-visible{outline:3px solid #4787f5}section{display:none}
  @media(prefers-color-scheme:dark){body{background:#101c36;color:#eef4ff}label,summary,article{background:#1d3053;border-color:#4a6290}}
  ${views.map((_, i) => "body:has(#choice" + i + ":checked) #view" + i + "{display:block}").join("")}
  </style></head><body><header>${views.map((v, i) => '<label><input type="radio" name="role" id="choice' + i + '" ' + (!i ? "checked" : "") + ">" + v.name + "</label>").join("")}</header>
  <p>Fictional records only. Changes, messages, notifications, exports and payments are disabled.</p>
  ${views.map((v, i) => '<section id="view' + i + '"><h2>' + v.name + "</h2>" + v.content + "</section>").join("")}</body></html>`;
}
