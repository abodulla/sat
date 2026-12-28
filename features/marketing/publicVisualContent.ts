import {
  BookOpen, BookMarked, Calculator, CalendarDays, ChartNoAxesCombined, CheckCircle2,
  ClipboardCheck, ClipboardList, Clock3, CreditCard, FileCheck2, FileText,
  GraduationCap, HeartHandshake, HelpCircle, History, KeyRound, Layers,
  LibraryBig, LockKeyhole, Mail, MessageCircle, School, Search, ShieldCheck,
  Target, Users, type LucideIcon,
} from "lucide-react";
import { workspaceLink, type Feature, type Tone, type Visual } from "@/components/molecules/PublicVisual";
import type { PublicPageKey } from "./publicContent";
import type { LaunchPage } from "./launchContent";

type HeroKey = PublicPageKey | LaunchPage | "home" | "help";
type Hero = { eyebrow: string; visual: Visual };
export const PUBLIC_HEROES: Record<HeroKey, Hero> = {
  home: { eyebrow: "Your digital SAT workspace", visual: { title: "Your study cycle", icon: Target, stats: [["98", "Full exam questions"], ["4", "Timed modules"]], steps: ["Practice", "Review", "Plan"], rows: [["Skill practice", "Choose a topic"], ["Study planner", "Set your next task"]] } },
  "digital-sat": { eyebrow: "Digital SAT simulator", visual: { title: "Full-length practice format", icon: Clock3, tone: "teal", stats: [["54", "Reading & Writing questions"], ["44", "Math questions"]], rows: [["Reading & Writing", "64 min"], ["Scheduled break", "10 min"], ["Math", "70 min"]], steps: ["Start", "Flag", "Review"] } },
  students: { eyebrow: "Student workspace", visual: { title: "A study session, start to finish", icon: GraduationCap, tone: "violet", rows: [["Focused practice", "Algebra"], ["Review mistakes", "Learn"], ["Study planner", "Next step"]], steps: ["Choose", "Practice", "Improve"] } },
  teachers: { eyebrow: "Instructor workspace", visual: { title: "Your classroom workflow", icon: School, tone: "teal", rows: [["Enrollment requests", "Review"], ["Practice assignment", "Prepare"], ["Student submissions", "Give feedback"]], steps: ["Create", "Assign", "Review"] } },
  families: { eyebrow: "Connected learning", visual: { title: "Access follows permission", icon: HeartHandshake, tone: "green", rows: [["Parent connection", "Student approval"], ["Classroom management", "Instructor approval"], ["Private notes", "Not shared"]], steps: ["Request", "Approve", "Manage"] } },
  resources: { eyebrow: "Your SAT study library", visual: { title: "Explore the skill library", icon: LibraryBig, tone: "violet", rows: [["Reading & Writing", "Evidence & grammar"], ["Math", "Equations & functions"], ["Official resources", "College Board"]], steps: ["Learn", "Practice", "Check"] } },
  about: { eyebrow: "Our approach", visual: { title: "One learning ecosystem", icon: Users, rows: [["Students", "Practice & plan"], ["Instructors", "Teach & review"], ["Families & centers", "Approved access"]], steps: ["Learn", "Support", "Grow"] } },
  pricing: { eyebrow: "Prepaid feedback passes", visual: { title: "Planned pass options", icon: CreditCard, tone: "teal", stats: [["One review", "30 days"], ["Three reviews", "90 days"]], rows: [["Automatic renewal", "None"], ["Live checkout", "Closed"]] } },
  privacy: { eyebrow: "Privacy and data", visual: { title: "Information and permissions", icon: ShieldCheck, tone: "green", rows: [["Account and learning records", "Service access"], ["Connected accounts", "Permission based"], ["Privacy requests", "Contact support"]] } },
  terms: { eyebrow: "Service information", visual: { title: "Using SAT Studio", icon: FileText, rows: [["Account access", "Authorized use"], ["Learning materials", "Respect permissions"], ["Practice results", "Not official scores"]] } },
  refunds: { eyebrow: "Payment support", visual: { title: "Order support process", icon: History, tone: "amber", rows: [["Test orders", "No charge"], ["Live purchases", "Closed"]], steps: ["Order reference", "Contact support", "Review"] } },
  help: { eyebrow: "Help center", visual: { title: "Find the right guide", icon: HelpCircle, tone: "teal", rows: [["Accounts", "Sign-in & recovery"], ["SAT exams", "Attempts & results"], ["Classrooms", "Access & permissions"]], steps: ["Search", "Read", "Resolve"] } },
};

function feature(category: string, visual: Visual, label: string, view?: string, href?: string): Feature {
  return { category, visual, action: { label, href: href ?? (view ? workspaceLink(view) : "/?entry=register") } };
}

export const PUBLIC_FEATURES: Record<string, Feature> = {
  "Reading & Writing": feature("27 questions per module", { title: "Reading & Writing format", icon: BookOpen, stats: [["2", "Timed modules"], ["32 min", "Each module"]], rows: [["Evidence and ideas", "Reading"], ["Sentence boundaries", "Writing"]] }, "Explore SAT exams", "exams"),
  "Math": feature("22 questions per module", { title: "Math format", icon: Calculator, tone: "teal", stats: [["2", "Timed modules"], ["35 min", "Each module"]], rows: [["Multiple choice", "Select"], ["Numeric response", "Enter"]] }, "Explore SAT exams", "exams"),
  "Manage your time": feature("Exam controls", { title: "Module navigation", icon: Clock3, tone: "violet", rows: [["Question 01", "Answered"], ["Question 02", "Flagged"], ["Question 03", "Current"]], timer: ["32:00", "Example timer"] }, "Open SAT exams", "exams"),
  "Resume after an interruption": feature("Saved work", { title: "Attempt recovery", icon: History, tone: "amber", rows: [["In-progress attempt", "Saved"]], steps: ["Return", "Check time", "Resume"] }, "Return to SAT exams", "exams"),
  "Review answers": feature("Answer review", { title: "Example result review", icon: ClipboardCheck, tone: "green", rows: [["Question 01", "Correct"], ["Question 02", "Review explanation"]], steps: ["Check", "Understand", "Retry"] }, "Open exam history", "exams"),
  "Revisit your results": feature("Next study session", { title: "Completed attempts", icon: ChartNoAxesCombined, rows: [["Practice exam", "Completed"], ["Module results", "Review"]], steps: ["Results", "Choose skill", "Practice"] }, "Open exam history", "exams"),
  "Request instructor access": feature("Role approval", { title: "Instructor access request", icon: KeyRound, steps: ["Use invitation", "Verify email", "Sign in"], rows: [["Administrator review", "Required"]] }, "Open settings", "settings"),
  "Review enrollment": feature("Classroom roster", { title: "Example enrollment queue", icon: Users, tone: "teal", rows: [["Classroom join code", "Share"], ["New enrollment request", "Review"], ["Approved students", "Roster"]] }, "Open classrooms", "classrooms"),
  "Build assignments and quizzes": feature("Assignment builder", { title: "Example assignment setup", icon: ClipboardList, tone: "violet", rows: [["Choose questions", "Question bank"], ["Set due date", "Schedule"], ["Attempt rules", "Configure"]] }, "Open assignments", "instructor-assignments"),
  "Organize resources": feature("Class materials", { title: "Example class library", icon: LibraryBig, tone: "amber", rows: [["Lesson notes", "Material"], ["Next session", "Schedule"], ["Class announcement", "Message"]] }, "Open lesson materials", "instructor-lessons"),
  "Grade submissions": feature("Feedback workflow", { title: "Example submission review", icon: ClipboardCheck, tone: "green", rows: [["Practice quiz", "Submitted"], ["Written feedback", "Review"]], steps: ["Open", "Grade", "Feedback"] }, "Open gradebook", "instructor-gradebook"),
  "Use classroom analytics": feature("Class insights", { title: "Illustrative skill activity", icon: ChartNoAxesCombined, rows: [["Submissions", "Review completion"], ["Skill accuracy", "Choose next topic"]] }, "Open class analytics", "instructor-analytics"),
  "Request a connection": feature("Student consent", { title: "Parent connection", icon: HeartHandshake, tone: "green", rows: [["Student account email", "Enter"]], steps: ["Request", "Student approval", "Connect"] }, "Open parent connections", "parent-children"),
  "See what the student shares": feature("Permission controls", { title: "Shared information", icon: ShieldCheck, tone: "teal", rows: [["SAT progress", "Approved access"], ["Assignments", "Separate consent"], ["Private notes", "Not shared"]] }, "Open child progress", "parent-progress"),
  "Give a prepaid pass": feature("Prepaid gifts", { title: "Gift checkout status", icon: CreditCard, tone: "amber", rows: [["Approved student", "Required"], ["Live checkout", "Closed"]], steps: ["Choose pass", "Review terms"] }, "View planned passes", undefined, "/pricing"),
  "Connect with an instructor": feature("Center invitations", { title: "Instructor connection", icon: Users, tone: "violet", steps: ["Invite", "Instructor approval", "Connect"], rows: [["Classroom access", "Separate approval"]] }, "Open instructors", "center-instructors"),
  "Create and manage approved classes": feature("Center operations", { title: "Approved classroom tools", icon: School, rows: [["Enrollment", "Manage"], ["Sessions", "Schedule"], ["Attendance", "Review"]] }, "Open center classrooms", "center-classrooms"),
  "Review enrollment disclosure": feature("Transparent access", { title: "Enrollment permissions", icon: LockKeyhole, tone: "green", rows: [["Center access", "Disclosed"], ["Classroom approval", "Required"], ["Learner records", "Preserved on revocation"]] }, "Read privacy policy", undefined, "/privacy"),
  "Read for evidence": feature("Reading skills", { title: "Illustrative reading question", icon: BookOpen, snippet: ["The researchers found ", "a link between light and growth", ". Which detail supports the conclusion?"], rows: [["Evidence", "Identify supporting detail"]] }, "Explore lessons", "concepts"),
  "Edit for clarity": feature("Writing skills", { title: "Illustrative grammar edit", icon: FileText, tone: "violet", snippet: ["The students ", "are reviewing", " their answers."], rows: [["Subject–verb agreement", "Check"]] }, "Explore lessons", "concepts"),
  "Solve and check": feature("Math skills", { title: "Illustrative equation", icon: Calculator, tone: "teal", snippet: ["Solve: ", "3x + 5 = 17", ""], steps: ["Isolate x", "x = 4", "Check"] }, "Set up practice", "practice"),
  "Practice with a graphing calculator": feature("Graphing skills", { title: "Illustrative linear function", icon: Calculator, tone: "amber", graph: true, rows: [["Linear function", "Explore solutions"]] }, "Open SAT Resources", "methodology"),
  "Learn from completed work": feature("Independent learning", { title: "Study feedback loop", icon: Target, steps: ["Practice", "Review mistakes", "Next skill"], rows: [["Practice accuracy", "Study planning"]] }, "Explore student tools", undefined, "/students"),
  "Keep classroom work organized": feature("Teaching workflow", { title: "Classroom activity", icon: School, tone: "teal", rows: [["Assignments", "Create"], ["Submissions", "Review"], ["Feedback", "Share"]] }, "Explore teacher tools", undefined, "/teachers"),
  "Access follows permission": feature("Data boundaries", { title: "Permission model", icon: ShieldCheck, tone: "green", steps: ["Request", "Approve", "Revoke"], rows: [["Personal study workspace", "Separate"]] }, "Read privacy policy", undefined, "/privacy"),
  "Independent SAT practice": feature("Official score information", { title: "Practice and official exams", icon: FileCheck2, tone: "amber", rows: [["SAT Studio", "Practice results"], ["College Board", "Official SAT scores"]] }, "Browse official resources", undefined, "/resources"),
};

export const HOME_FEATURES: readonly { title: string; body: string; feature: Feature }[] = [
  { title: "Timed exams", body: "Practice the Digital SAT module structure, timer and review flags.", feature: PUBLIC_FEATURES["Manage your time"] },
  { title: "Mistake-to-Mastery", body: "Review a missed answer, revisit the concept and try a related question.", feature: feature("Learning loop", { title: "Mistake review", icon: BookMarked, tone: "amber", steps: ["Review", "Learn", "Retry"], rows: [["Related concept", "Explore"]] }, "Review mistakes", "mistakes") },
  { title: "Study planner", body: "Schedule lessons and practice around the skills you want to improve.", feature: feature("Study routine", { title: "Example weekly plan", icon: CalendarDays, tone: "violet", rows: [["Monday", "Math practice"], ["Wednesday", "Reading review"], ["Friday", "Timed module"]] }, "Open study planner", "plan") },
  { title: "Progress insights", body: "Compare saved results and see where more practice may help.", feature: feature("Skill insights", { title: "Illustrative skill activity", icon: ChartNoAxesCombined, tone: "green", rows: [["Practice", "Accuracy by topic"], ["Exams", "Module results"]] }, "Open analytics", "insights") },
];

export const RESOURCE_ICONS: readonly LucideIcon[] = [FileCheck2, Calculator, Layers, BookOpen];
export const POLICY_ICONS: readonly LucideIcon[] = [KeyRound, ShieldCheck, FileText, Mail];
export const HELP_ICONS: Record<string, LucideIcon> = {
  accounts: KeyRound, practice: Clock3, "saved-work": History, classrooms: Users,
  "answer-reviews": ClipboardCheck, "progress-reports": ChartNoAxesCombined,
  billing: CreditCard, tools: LibraryBig,
};
