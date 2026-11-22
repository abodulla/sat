/**
 * Presentation-only product tour. All examples are explicitly illustrative.
 * This file does not import account, exam or classroom services.
 */
export const SHOWCASE_SECTIONS = [
  { id: "overview", label: "Platform overview", eyebrow: "01", description: "The SAT Studio mission and connected product journey" },
  { id: "student", label: "Student workspace", eyebrow: "02", description: "Personal practice, plans, mistakes and analytics" },
  { id: "exam", label: "SAT examination", eyebrow: "03", description: "A distraction-free SAT-style exam interface" },
  { id: "instructor", label: "Instructor hub", eyebrow: "04", description: "Classrooms, assignments and feedback" },
  { id: "parent", label: "Parent portal", eyebrow: "05", description: "Permission-based family progress (planned)" },
  { id: "center", label: "Learning centers", eyebrow: "06", description: "Organization and teaching workflows (planned)" },
  { id: "admin", label: "Administration", eyebrow: "07", description: "Role protection, approvals and platform operations" },
] as const;

export type ShowcaseSection = (typeof SHOWCASE_SECTIONS)[number]["id"];

export const SHOWCASE_QUESTIONS = [
  {
    id: "transition",
    section: "Reading & Writing",
    skill: "Transitions",
    prompt: "The initial proposal overlooked several important findings. _____ the team revised its approach.",
    choices: ["Consequently,", "Nevertheless,", "For example,", "Similarly,"],
    answerIndex: 0,
    explanation:
      "Consequently means 'as a result.' The revision happened because the initial proposal overlooked important findings.",
  },
  {
    id: "linear-equation",
    section: "Math",
    skill: "Linear equations",
    prompt: "If 3x + 7 = 22, what is the value of x?",
    choices: ["3", "4", "5", "6"],
    answerIndex: 2,
    explanation:
      "Subtract 7 from both sides to get 3x = 15, then divide by 3. The value of x is 5.",
  },
] as const;

export const MEETING_WALKTHROUGH = [
  { duration: "1 min", title: "The problem", detail: "SAT preparation can feel fragmented across tests, notes, tutors and schedules." },
  { duration: "1 min", title: "The student journey", detail: "Practice a skill, review a mistake and add the next learning task." },
  { duration: "1 min", title: "The exam experience", detail: "Show the focused exam runner, review flags and safe exit design." },
  { duration: "1 min", title: "The teaching ecosystem", detail: "Explore instructor tools and the permission-based future portals." },
  { duration: "1 min", title: "The roadmap", detail: "Explain what exists in development and what must be verified before launch." },
] as const;
