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
  description:
    "Get official full-length practice and score reports from College Board.",
  href: "https://satsuite.collegeboard.org/practice/practice-tests/bluebook",
};

export const PUBLIC_PAGES: Record<PublicPageKey, PublicContentPage> = {
  "digital-sat": {
    navLabel: "Digital SAT",
    title: "Practice the Digital SAT format",
    lead: "Try a timed 98-question simulation or a shorter compact exam. Review your answers by module and use the results to decide what to study next.",
    sections: [
      {
        id: "test-structure",
        title: "What you’ll practice",
        cards: [
          {
            title: "Reading & Writing",
            body: "Work through two timed modules with short passages, grammar and questions that ask you to evaluate evidence.",
          },
          {
            title: "Math",
            body: "Practice multiple-choice and numeric-entry questions in two timed modules.",
          },
        ],
      },
      {
        id: "exam-workspace",
        title: "During an attempt",
        cards: [
          {
            title: "Manage your time",
            body: "Use the timer, question navigator and review flags. Take the scheduled break between Reading & Writing and Math in the full simulation.",
          },
          {
            title: "Resume after an interruption",
            body: "Reopen SAT Exams within 24 hours of starting. The module clock keeps running while you’re away.",
          },
        ],
      },
      {
        id: "after-exam",
        title: "After you finish",
        cards: [
          {
            title: "Review answers",
            body: "Check explanations for each module and identify topics to revisit.",
          },
          {
            title: "Revisit your results",
            body: "Find completed attempts under Previous mock exams in SAT Exams. They stay in your history after the recovery window ends.",
          },
        ],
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
            body: "Choose a section, topic, difficulty and question count. Read explanations after the session and save questions you want to revisit.",
          },
          {
            title: "Start with a timed exam",
            body: "Use SAT Exams when you want to practice pacing. Review the result by module before choosing your next set of questions.",
          },
        ],
      },
      {
        id: "student-routine",
        title: "Plan your study time",
        cards: [
          {
            title: "Study Planner",
            body: "Set your study days and available minutes. Preview a seven-day plan before adding tasks to Calendar.",
          },
          {
            title: "Lessons and mistakes",
            body: "Use Lessons to review a concept and your mistake notebook to revisit questions you missed.",
          },
        ],
      },
      {
        id: "student-classrooms",
        title: "Work with an instructor",
        cards: [
          {
            title: "Join a classroom",
            body: "Enter your instructor’s class code and wait for approval. Once enrolled, you can open classroom activities and materials.",
          },
          {
            title: "Track assigned work",
            body: "Open Assignments to see deadlines across your classes. Choose an activity to submit work or read feedback. Personal practice stays separate.",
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
    lead: "Organize rosters, assignments and feedback in one workspace. Request instructor access through an invitation.",
    sections: [
      {
        id: "teacher-onboarding",
        title: "Set up a class",
        cards: [
          {
            title: "Request instructor access",
            body: "Verify your account and sign in to submit your request. An administrator reviews it before the teaching workspace becomes available.",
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
            body: "Review completed work and provide feedback to your enrolled students.",
          },
          {
            title: "Use classroom analytics",
            body: "Use submission counts and accuracy by topic to decide what to review with your class.",
          },
        ],
      },
    ],
    related: ["students", "families"],
  },
  families: {
    navLabel: "Parents & centers",
    title: "Support learners with their permission",
    lead: "Students choose what to share with parents. Instructors decide which new classrooms a learning center can manage.",
    sections: [
      {
        id: "parent-linking",
        title: "Parent connections",
        cards: [
          {
            title: "Request a connection",
            body: "Enter the student’s SAT Studio email. They can approve, decline or revoke access in Parent Connections.",
          },
          {
            title: "See what the student shares",
            body: "An approved parent can see shared SAT progress and study activity. Classroom assignments and due dates require separate student consent.",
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
            body: "Invite an instructor and wait for their approval. Classroom management requires additional approval for each classroom.",
          },
          {
            title: "Create and manage approved classes",
            body: "Propose a new classroom to a connected instructor. Once they approve it, manage enrollment, scheduling and attendance. Their existing classes stay under their control.",
          },
          {
            title: "Review enrollment disclosure",
            body: "Students see the center’s access before requesting enrollment. Removing management access preserves the underlying classroom and learner records.",
          },
        ],
      },
    ],
    questions: [
      {
        question: "Can a parent see private answers or notes?",
        answer:
          "Shared progress and approved assignment summaries exclude private answers, saved questions and personal study notes.",
      },
    ],
    related: ["students", "teachers"],
  },
  resources: {
    navLabel: "Resources",
    title: "SAT study resources",
    lead: "Review a skill here or follow the external links to College Board for test information and official practice.",
    sections: [
      {
        id: "rw-domains",
        title: "Reading & Writing",
        cards: [
          {
            title: "Read for evidence",
            body: "Practice identifying the main idea, using details to support an inference and interpreting words in context.",
          },
          {
            title: "Edit for clarity",
            body: "Review sentence boundaries, agreement, transitions and the role a sentence plays in a passage.",
          },
        ],
      },
      {
        id: "math-domains",
        title: "Math",
        cards: [
          {
            title: "Solve and check",
            body: "Review equations, functions, data, geometry and trigonometry. Check units and whether your result makes sense.",
          },
          {
            title: "Practice with a graphing calculator",
            body: "Open Graphing Calculator in SAT Resources. Use Desmos or the offline calculator to find where a graph crosses the x-axis.",
          },
        ],
      },
    ],
    links: [
      structure,
      bluebook,
      {
        label: "College Board Student Question Bank",
        description: "Browse official questions by section and skill.",
        href: "https://satsuite.collegeboard.org/practice/student-question-bank",
      },
      {
        label: "Khan Academy Digital SAT",
        description: "Find lessons and practice by topic.",
        href: "https://www.khanacademy.org/test-prep/digital-sat",
      },
    ],
    related: ["digital-sat", "students"],
  },
  about: {
    navLabel: "About",
    title: "About SAT Studio",
    lead: "SAT Studio is an independent Digital SAT preparation platform for students, instructors, families and learning centers.",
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
            body: "Parent connections and classroom management depend on explicit approvals. Students keep a separate personal study workspace.",
          },
          {
            title: "Independent SAT practice",
            body: "SAT Studio is independent of College Board. Use official College Board materials to learn about registration, test-day policies and score reporting.",
          },
        ],
      },
    ],
    related: ["students", "resources"],
  },
};
