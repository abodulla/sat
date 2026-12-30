import type { Page } from "../studio/model";
import type { AccountRole } from "../../lib/roles";
import { mayOpenPage, workspaceTitle } from "../studio/navigation.ts";
import { HELP_TOPICS } from "../help/helpContent.ts";

type GuidedPage = Exclude<Page, "dashboard" | "tutor" | "agent">;
type Step = [Page, string, string, string];

// Page-specific, local guidance. No account records, answers or drafts are
// included. Keep the link separate from the action on the destination page.
const steps: Record<GuidedPage, Step> = {
  exams: [
    "history",
    "Compare completed attempts with your previous results.",
    "What counts as an SAT score?",
    "Practice accuracy shows how many answers were correct. Record scaled scores separately using a test report.",
  ],
  practice: [
    "mistakes",
    "Use a recent mistake to choose a practice topic.",
    "How can I narrow a set?",
    "Choose a section, then a topic and skill. Fewer questions may be available if you request only fresh ones.",
  ],
  "question-bank": [
    "bookmarks",
    "Keep tricky questions together for another attempt.",
    "Does search change my practice set?",
    "Search narrows the list. Set up practice uses your section, topic, difficulty and skill.",
  ],
  concepts: [
    "practice",
    "Check what you learned with a short practice set.",
    "How should I choose a lesson?",
    "Start with a topic you missed. Read the worked example, then try the check without looking back.",
  ],
  vocabulary: [
    "concepts",
    "Apply a word you reviewed to a passage.",
    "How can I check recall?",
    "Try explaining the word in your own sentence before revealing its meaning. Revisit words you had to guess.",
  ],
  methodology: [
    "concepts",
    "Turn a study strategy into a skill you can practice.",
    "Where are the timed tests?",
    "Use SAT Exams for timed practice. Check the module length and break schedule before starting.",
  ],
  mistakes: [
    "practice",
    "Check a correction with a fresh question on the same skill.",
    "Why review a correct answer?",
    "A guess or a hint can hide a gap. Try again independently before moving on.",
  ],
  insights: [
    "history",
    "Compare practice accuracy with recorded test results.",
    "How reliable is a weak topic?",
    "Check the number of attempts and the date range. A single miss gives less evidence than a repeated pattern across sets.",
  ],
  history: [
    "add-test",
    "Add section scores from your latest test report.",
    "Why compare sections?",
    "A change in the total can hide movement in opposite directions. Check Reading and Writing and Math separately.",
  ],
  "add-test": [
    "history",
    "After saving, check the test date and section totals.",
    "Which scores do I enter?",
    "Use the Reading and Writing and Math scores from the same report. Keep raw practice percentages separate.",
  ],
  plan: [
    "calendar",
    "Check how your week fits around classroom deadlines.",
    "Can I move a classroom deadline?",
    "Changing a personal reminder only changes your plan. Open the classroom activity to check its assigned deadline.",
  ],
  calendar: [
    "plan",
    "Find unscheduled work and choose a study date.",
    "Why is a task missing here?",
    "Check Unscheduled in Study Planner. A task needs a date to appear on your calendar.",
  ],
  daily: [
    "plan",
    "Check today’s tasks against your weekly plan.",
    "How can I prioritize a short session?",
    "Choose one skill, try a short set and reserve a few minutes to explain a mistake.",
  ],
  bookmarks: [
    "question-bank",
    "Find another question on a saved skill.",
    "Will retrying change my old score?",
    "Retrying a saved question leaves the original result intact.",
  ],
  classrooms: [
    "student-assignments",
    "Check deadlines across your approved classes.",
    "What stays private?",
    "Personal SAT practice and saved questions stay separate from your classroom submissions.",
  ],
  "student-assignments": [
    "classrooms",
    "Open the class to check materials and announcements.",
    "Does a planner checkmark submit work?",
    "No. Open the assignment and check the submission status in the classroom.",
  ],
  "student-teachers": [
    "student-messages",
    "Choose an approved classroom to contact its instructor.",
    "Why can’t I enter a class?",
    "A join code starts an enrollment request. Wait for approval and check the class name with your instructor.",
  ],
  "student-messages": [
    "student-teachers",
    "Check which instructor teaches each class.",
    "How do I choose a conversation?",
    "Use the classroom name as well as the instructor’s name. Only approved enrollments have a private thread.",
  ],
  "student-notifications": [
    "student-assignments",
    "Check which assignments still need a submission.",
    "Does reading an alert finish a task?",
    "Read status only affects notifications. Check the task or classroom separately.",
  ],
  "student-parent-access": [
    "help",
    "Review the information shared under each permission.",
    "Can I stop sharing assignments?",
    "You can withdraw assignment sharing separately. Check the remaining permissions on the connection.",
  ],
  billing: [
    "help",
    "Check the order status before trying a payment again.",
    "Do prepaid passes renew?",
    "Prepaid passes have a fixed term. They do not renew automatically. Test payments do not activate a live pass.",
  ],
  settings: [
    "help",
    "Check the recovery steps before changing sign-in details.",
    "Does switching layouts change my role?",
    "Both layouts use the same account, records and permissions.",
  ],
  help: [
    "settings",
    "Review account details and display preferences.",
    "How do I ask for support?",
    "Open Support requests. Include the affected page and a short description. Keep passwords, verification links and test content private.",
  ],
  "instructor-students": [
    "classrooms",
    "Check the class roster before approving new enrollments.",
    "How are enrollments counted?",
    "A learner in two classes has a separate enrollment in each. Check the selected class before reviewing work.",
  ],
  "instructor-assignments": [
    "instructor-question-bank",
    "Choose reusable questions before building a quiz.",
    "What should I check before publishing?",
    "Confirm the classroom, intended learners, deadline and time limit. Check any individual arrangements before distribution.",
  ],
  "instructor-question-bank": [
    "instructor-assignments",
    "Use your selection in the next assignment.",
    "What should I verify before reuse?",
    "Read the prompt, choices, answer and explanation together. Confirm that you have permission to use the material.",
  ],
  "instructor-gradebook": [
    "instructor-feedback",
    "Follow up on submissions that need feedback.",
    "How do I check missing work?",
    "Compare the assigned roster with submissions and individual deadlines. A missing submission is different from a zero score.",
  ],
  "instructor-feedback": [
    "instructor-gradebook",
    "Check the submitted work before writing feedback.",
    "What makes feedback useful?",
    "Name one decision the learner made and one specific change to try. Keep private notes separate from published feedback.",
  ],
  "instructor-analytics": [
    "instructor-lessons",
    "Choose material for a topic that needs another explanation.",
    "How should I read a small sample?",
    "Check how many learners submitted and how many answers support the topic before planning a class intervention.",
  ],
  "instructor-lessons": [
    "instructor-calendar",
    "Find time for a follow-up lesson.",
    "What should I review before sharing?",
    "Confirm the target classroom, check resource access and review any generated draft before publishing.",
  ],
  "instructor-calendar": [
    "instructor-messages",
    "Follow up with students about schedule changes.",
    "Which dates should I confirm?",
    "Check the class, time and date before sharing a session. Review deadlines separately from scheduled lessons.",
  ],
  "instructor-messages": [
    "instructor-students",
    "Check the learner and classroom before replying.",
    "What belongs in a private reply?",
    "Refer to the learner’s own work. Keep other students’ results and private staff notes out of the thread.",
  ],
  "instructor-centers": [
    "classrooms",
    "Check the classroom before granting a center access.",
    "Does connecting share my classes?",
    "A connection alone shares no classroom records. Review the reporting or management scope for each class.",
  ],
  "parent-children": [
    "parent-progress",
    "Check what the selected learner has shared.",
    "Can I connect more than one learner?",
    "Each learner approves their own connection and chooses which information to share.",
  ],
  "parent-progress": [
    "parent-assignments",
    "Check upcoming work if the learner shares assignments.",
    "Why might a score be missing?",
    "The learner must share the relevant progress. A classroom result can also require release. An unavailable score is not zero.",
  ],
  "parent-calendar": [
    "parent-assignments",
    "Compare study dates with shared classroom deadlines.",
    "Is a completed task a submission?",
    "The study calendar reflects personal tasks. Assignment Overview shows shared classroom status.",
  ],
  "parent-assignments": [
    "parent-children",
    "Check the selected learner’s assignment permissions.",
    "Why can I see a status without a grade?",
    "Sharing a submission status does not release a numeric result. The result must also be available for sharing.",
  ],
  "parent-notifications": [
    "parent-children",
    "Check the current permissions for each connection.",
    "What happens when sharing ends?",
    "Access to the withdrawn information stops. The underlying study records stay with the learner.",
  ],
  "center-instructors": [
    "center-classrooms",
    "Propose a class once an instructor accepts.",
    "What does a connection allow?",
    "It lets you request classroom access. Reporting and management require separate classroom approval.",
  ],
  "center-students": [
    "center-classrooms",
    "Check enrollments in the relevant approved class.",
    "Why can totals differ?",
    "One learner can have multiple class enrollments. Use the class and branch scope shown with the count.",
  ],
  "center-classrooms": [
    "center-calendar",
    "Check room availability before scheduling a class.",
    "Who can change attendance?",
    "Management approval and the appropriate staff scope are required. Reporting access alone does not permit edits.",
  ],
  "center-calendar": [
    "center-classrooms",
    "Review the class and attendance after a session.",
    "Does checking a slot book it?",
    "Checking availability does not reserve a room. Confirm the branch, room and time in scheduling.",
  ],
  "center-performance": [
    "center-reports",
    "Compare the same classroom and period in reports.",
    "Why is a class missing?",
    "Check your branch and reporting permission. Only currently shared records can be included.",
  ],
  "center-reports": [
    "center-performance",
    "Review the selected class before exporting.",
    "What should I check before an export?",
    "Confirm the class, period and reporting scope. Keep downloaded reports private.",
  ],
  "center-notifications": [
    "center-instructors",
    "Review an invitation or a change to instructor access.",
    "Why is management unavailable?",
    "An instructor connection and permission to manage a specific class are separate decisions.",
  ],
  "admin-users": [
    "admin-roles",
    "Check the permissions a role grants before making changes.",
    "Who may grant administrator access?",
    "Only the primary administrator can grant administrator access. Other staff permissions do not include this authority.",
  ],
  "admin-roles": [
    "admin-activity",
    "Check the recorded changes after a permission review.",
    "When should I use temporary coverage?",
    "For time-limited duties, review the exact actions and expiry before granting access.",
  ],
  "admin-approvals": [
    "admin-users",
    "Verify the account before deciding on a staff request.",
    "What should I compare?",
    "Check the current role, requested access and expiry. Refresh the queue if the request changes.",
  ],
  "admin-centers": [
    "admin-classrooms",
    "Check which classrooms belong to the organization.",
    "Does approval grant access to every class?",
    "Organization approval does not replace instructor consent, classroom scope or student enrollment disclosure.",
  ],
  "admin-classrooms": [
    "admin-centers",
    "Check the organization’s review status.",
    "What does the directory show?",
    "Use the directory for classroom records. A listing does not confer teaching or enrollment rights.",
  ],
  "admin-content": [
    "admin-security",
    "Check related reports before making a publication decision.",
    "Does an automated check approve material?",
    "No. Confirm academic accuracy and usage rights separately before releasing content.",
  ],
  "admin-security": [
    "admin-activity",
    "Review recent permission changes for the affected account.",
    "How should I handle a report?",
    "Confirm the category, assignment and evidence. Keep private records out of any public response.",
  ],
  "admin-activity": [
    "admin-users",
    "Confirm current access on the account itself.",
    "Is this a complete audit history?",
    "The activity view covers a limited sample. Check its scope and date before drawing conclusions.",
  ],
  "admin-database": [
    "admin-backups",
    "Check recovery readiness alongside storage status.",
    "Does a successful read prove recovery works?",
    "A storage check only describes that operation. A restore needs separate verification.",
  ],
  "admin-backups": [
    "admin-database",
    "Check storage availability before investigating a restore.",
    "Does a snapshot prove a restore succeeded?",
    "No. Preview the records and verify a recovery drill separately before relying on a backup.",
  ],
  "admin-analytics": [
    "admin-activity",
    "Check the scope of account activity behind the totals.",
    "How should I read a missing metric?",
    "Unavailable measurements cannot be treated as zero. Check the coverage and reporting period.",
  ],
  "admin-integrations": [
    "admin-database",
    "Check account storage separately from provider configuration.",
    "Does configured mean operational?",
    "Configuration alone does not confirm delivery. Verify the specific service with an authorized test.",
  ],
  "admin-billing": [
    "admin-integrations",
    "Check provider status if an order needs review.",
    "Does a test payment activate a pass?",
    "Test orders cannot activate live benefits. Review the verified payment status before taking action.",
  ],
};

const teaching: Step = [
  "instructor-students",
  "Review enrollment requests before assigning work.",
  "What does a join code do?",
  "It lets a learner request enrollment. Review the request in the correct classroom before approving access.",
];
const guides = HELP_TOPICS.flatMap((t) => t.guides);

export function pageGuidance(role: AccountRole, page: Page) {
  if (
    !mayOpenPage(role, page) ||
    page === "dashboard" ||
    page === "agent" ||
    page === "tutor"
  )
    return;
  const [next, insight, label, answer] =
    page === "classrooms" && role === "instructor" ? teaching : steps[page];
  if (!mayOpenPage(role, next)) return;
  const prompts = [{ label, answer }];
  for (const destination of [page, next]) {
    for (const guide of guides) {
      if (
        guide.destination !== destination ||
        (guide.role && guide.role !== role)
      )
        continue;
      if (prompts.length < 3)
        prompts.push({ label: guide.question, answer: guide.answer });
    }
  }
  return { next, insight, prompts, label: workspaceTitle(role, "sat", next) };
}
