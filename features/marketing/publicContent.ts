export const PUBLIC_PAGE_KEYS = [
  "digital-sat",
  "students",
  "teachers",
  "families",
  "resources",
  "about",
] as const;
export type PublicPageKey = (typeof PUBLIC_PAGE_KEYS)[number];

type PublicContentPage = {
  navLabel: string;
  title: string;
  lead: string;
  sections: readonly {
    id: string;
    title: string;
    cards: readonly { title: string; body: string }[];
  }[];
  questions?: readonly { question: string; answer: string }[];
  links?: readonly { label: string; description: string; href: string }[];
  note?: string;
  related: readonly PublicPageKey[];
};

export function isPublicPageKey(value: string): value is PublicPageKey {
  return (PUBLIC_PAGE_KEYS as readonly string[]).includes(value);
}

const structure = {
  label: "College Board SAT structure",
  description: "Check the official format, timing and question counts.",
  href: "https://satsuite.collegeboard.org/sat/whats-on-the-test/structure",
};
const bluebook = {
  label: "Bluebook practice tests",
  description: "Find College Board’s guidance on taking practice tests in Bluebook.",
  href: "https://satsuite.collegeboard.org/practice/practice-tests/bluebook",
};

export const PUBLIC_PAGES: Record<PublicPageKey, PublicContentPage> = {
  "digital-sat": {
    navLabel: "Digital SAT",
    title: "Practice the Digital SAT format",
    lead: "Choose the 98-question simulation (2 hours and 24 minutes with the break) or the 32-question compact exam (44 minutes). Both offer fixed and adaptive difficulty.",
    sections: [
      {
        id: "test-structure",
        title: "What you’ll practice",
        cards: [
          {
            title: "Reading & Writing",
            body: "The full simulation has two Reading & Writing modules. In each, you have 32 minutes to answer 27 questions about passages, evidence and sentence structure.",
          },
          {
            title: "Math",
            body: "Each of the two Math modules in SAT Studio’s full simulation gives you 35 minutes for 22 questions, including 16 multiple-choice questions and 6 numeric responses.",
          },
        ],
      },
      {
        id: "exam-workspace",
        title: "During an attempt",
        cards: [
          {
            title: "Manage your time",
            body: "Flag questions and use the navigator to revisit them before the module ends. The full simulation includes a 10-minute break before Math.",
          },
          {
            title: "Resume after an interruption",
            body: "Reopen SAT Exams within 24 hours of starting. The module clock keeps running while you’re away. Check the save status before leaving.",
          },
        ],
      },
      {
        id: "after-exam",
        title: "After you finish",
        cards: [
          {
            title: "Review answers",
            body: "Review each module’s explanations. In Mistake-to-Mastery, filter questions by SAT section, topic or review type to choose what to practice next.",
          },
          {
            title: "Revisit your results",
            body: "Find completed attempts under Previous mock exams in SAT Exams. They stay in your history after the recovery window ends.",
          },
        ],
      },
    ],
    questions: [
      {
        question: "Can I practice just one section?",
        answer:
          "In SAT Exams, choose Browse latest SAT exams. Open an available form and select Reading & Writing (54 questions in 64 minutes) or Math (44 questions in 70 minutes). You can also choose a single module.",
      },
      {
        question: "What if I only have a few minutes?",
        answer:
          "Personalized mini exams give you 5 questions in 7 minutes. SAT Studio needs five unused questions in one section on skills you missed recently. If no mini exam is available, start with Practice or the untimed diagnostic.",
      },
    ],
    links: [structure, bluebook],
    note: "SAT Studio reports practice accuracy. This is not an official SAT test or a predicted SAT score.",
    related: ["students", "resources"],
  },
  students: {
    navLabel: "Students",
    title: "Build an SAT study routine",
    lead: "Start with a short diagnostic or pick a skill. Review missed questions and put your next practice session on the calendar.",
    sections: [
      {
        id: "student-start",
        title: "Choose a starting point",
        cards: [
          {
            title: "Practice a topic",
            body: "Choose a subject, topic, skill and difficulty in Question Bank. Text search narrows the list only. Select Set up practice to check how many questions match.",
          },
          {
            title: "Start with a timed exam",
            body: "Use SAT Exams to practice pacing. Review the result by module before choosing your next set of questions.",
          },
        ],
      },
      {
        id: "student-routine",
        title: "Plan your study time",
        cards: [
          {
            title: "Study Planner",
            body: "Add a single task or set your study days and available minutes. Preview a seven-day plan before adding tasks to Calendar.",
          },
          {
            title: "Lessons and mistakes",
            body: "Revisit a question in Mistake-to-Mastery. Use your weekly recap in Analytics to choose a skill to review in Lessons.",
          },
        ],
      },
      {
        id: "student-classrooms",
        title: "Work with an instructor",
        cards: [
          {
            title: "Join a classroom",
            body: "In My Classrooms, choose Join classroom and enter your instructor’s code. Review any center disclosure before requesting enrollment. Open classwork once approved.",
          },
          {
            title: "Track assigned work",
            body: "Open Assignments to see deadlines, submit work and read feedback. Use Messages for a private conversation with your instructor. Personal practice stays separate.",
          },
        ],
      },
    ],
    questions: [
      {
        question: "Do I need a score to get started?",
        answer:
          "No. The optional 16-question diagnostic shows accuracy by section and topic. You can log a previous score separately in Score Progress.",
      },
    ],
    related: ["digital-sat", "resources"],
  },
  teachers: {
    navLabel: "Teachers",
    title: "Teach SAT preparation in your own classroom",
    lead: "Organize rosters, assignments and feedback in one workspace. Teaching tools require administrator approval.",
    sections: [
      {
        id: "teacher-onboarding",
        title: "Set up a class",
        cards: [
          {
            title: "Request instructor access",
            body: "Register with your instructor invitation and verify your email. Your first sign-in submits your request. Already have a student account? Request instructor access in Profile & Settings.",
          },
          {
            title: "Review enrollment",
            body: "Create a classroom, share its join code and approve enrollment requests from your students.",
          },
        ],
      },
      {
        id: "teacher-authoring",
        title: "Prepare classroom work",
        cards: [
          {
            title: "Build assignments and quizzes",
            body: "Reuse questions from your bank, set a deadline and choose a time limit for a quiz.",
          },
          {
            title: "Organize resources",
            body: "Use the classroom to share materials, announcements and session details.",
          },
        ],
      },
      {
        id: "teacher-grading",
        title: "Review and follow up",
        cards: [
          {
            title: "Grade submissions",
            body: "Review submissions in Gradebook. Open Feedback to check disputed answers against the question each learner saw.",
          },
          {
            title: "Use classroom analytics",
            body: "In Class Analytics, check overdue work and compare topics with at least three graded answers. Review follow-up lessons separately from original grades.",
          },
        ],
      },
    ],
    related: ["students", "families"],
  },
  families: {
    navLabel: "Parents & centers",
    title: "Support learners with their permission",
    lead: "Students choose what parents can see. Each center classroom needs its instructor’s approval.",
    sections: [
      {
        id: "parent-linking",
        title: "Parent connections",
        cards: [
          {
            title: "Request a connection",
            body: "In My Children, enter the student’s SAT Studio email and choose Request connection. They can approve, decline or revoke access in Parent Connections.",
          },
          {
            title: "See what the student shares",
            body: "Scores, study activity, attendance, calendar access and assignments each require separate student consent. Numeric assignment results require both assignment and score sharing.",
          },
          {
            title: "Give a prepaid pass",
            body: "When gift checkout is available, choose a connected student in Plans & Gifts. A gift requires an approved connection.",
          },
        ],
      },
      {
        id: "center-operations",
        title: "Learning center classrooms",
        cards: [
          {
            title: "Connect with an instructor",
            body: "A connection alone shares no class records. Reports and classroom management require additional approval for each classroom.",
          },
          {
            title: "Create and manage approved classes",
            body: "Propose a class to a connected instructor. They can approve enrollment, scheduling, attendance and reports separately.",
          },
          {
            title: "Review enrollment disclosure",
            body: "Before joining, students review the center’s access to names, enrollment and attendance. Removing management access preserves the underlying classroom and learner records.",
          },
        ],
      },
    ],
    questions: [
      {
        question: "Can a student limit how long a parent has access?",
        answer:
          "Yes. In Parent Connections, students can set an end time for each sharing category, switch it off immediately or revoke one guardian’s access without affecting others.",
      },
      {
        question: "Are monthly reports sent automatically?",
        answer:
          "No. The student reviews the report for a specific parent and month. Approval does not send email. Parents can check shared results in Child Progress while access is active.",
      },
      {
        question: "Can a parent see private answers or notes?",
        answer:
          "No. Answers, saved questions and personal notes stay private. Assignment sharing can include released feedback summaries. Students can turn it off while keeping other permissions.",
      },
    ],
    related: ["students", "teachers"],
  },
  resources: {
    navLabel: "Resources",
    title: "SAT study resources",
    lead: "Try a skill check or find a lesson here. Visit College Board for test information and official practice.",
    sections: [
      {
        id: "rw-domains",
        title: "Reading & Writing",
        cards: [
          {
            title: "Read for evidence",
            body: "State the main idea in your own words. Find a line that supports it, then check each answer against that evidence.",
          },
          {
            title: "Edit for clarity",
            body: "Read the sentences on both sides of a gap. Decide whether the second adds a point, gives a result or introduces a contrast before choosing a transition.",
          },
        ],
      },
      {
        id: "math-domains",
        title: "Math",
        cards: [
          {
            title: "Solve and check",
            body: "Define the variable and its units before writing an equation. Substitute your answer back into the original problem and check what the question asks for.",
          },
          {
            title: "Practice with a graphing calculator",
            body: "Open Graphing Calculator in SAT Resources. Plot a line in Desmos or the offline calculator. Check the x-intercept by setting y to zero in the equation.",
          },
        ],
      },
    ],
    links: [
      structure,
      bluebook,
      {
        label: "College Board Student Question Bank",
        description: "Visit College Board for information about its SAT practice questions.",
        href: "https://satsuite.collegeboard.org/practice/student-question-bank",
      },
      {
        label: "Khan Academy Digital SAT",
        description: "Explore SAT preparation from Khan Academy.",
        href: "https://www.khanacademy.org/test-prep/digital-sat",
      },
    ],
    related: ["digital-sat", "students"],
  },
  about: {
    navLabel: "About",
    title: "About SAT Studio",
    lead: "Study independently or join an instructor’s class. Your personal practice and classroom grades stay separate.",
    sections: [
      {
        id: "mission",
        title: "How SAT Studio supports preparation",
        cards: [
          {
            title: "Learn from completed work",
            body: "Students can go from a missed question to an explanation, a related lesson and another practice set.",
          },
          {
            title: "Keep classroom work organized",
            body: "Instructors can set assignments, review submissions and give feedback to the students in their classes.",
          },
        ],
      },
      {
        id: "principles",
        title: "Privacy and score reporting",
        cards: [
          {
            title: "Access follows permission",
            body: "Students can stop sharing with a parent without losing their records. Instructors decide which classroom tasks a learning center can manage.",
          },
          {
            title: "Independent SAT practice",
            body: "Use SAT Studio results to plan your next practice session. Visit College Board for registration, test-day policies and official score reports.",
          },
        ],
      },
    ],
    related: ["students", "resources"],
  },
};
