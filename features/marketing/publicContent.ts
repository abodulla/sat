/**
 * Editorial source of truth for SAT Studio's public product pages.
 *
 * Content describes real development functionality separately from planned work.
 * Changing product copy should not require editing JSX or route definitions.
 */
export const PUBLIC_PAGE_KEYS = [
  "digital-sat",
  "students",
  "teachers",
  "families",
  "resources",
  "about",
] as const;

export type PublicPageKey = (typeof PUBLIC_PAGE_KEYS)[number];

export type PublicContentCard = {
  title: string;
  body: string;
  status?: "In development" | "Planned" | "Reference";
};

export type PublicContentSection = {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  cards: readonly PublicContentCard[];
};

export type PublicContentPage = {
  navLabel: string;
  eyebrow: string;
  title: string;
  lead: string;
  summaryTitle: string;
  summary: string;
  facts: readonly { label: string; value: string }[];
  sections: readonly PublicContentSection[];
  questions: readonly { question: string; answer: string }[];
  links?: readonly { label: string; description: string; href: string }[];
  note: string;
  related: readonly PublicPageKey[];
};

export const PUBLIC_NAVIGATION: ReadonlyArray<{ href: string; label: string }> = [
  { href: "/digital-sat", label: "Digital SAT" },
  { href: "/students", label: "Students" },
  { href: "/teachers", label: "Teachers" },
  { href: "/families", label: "Parents & centers" },
  { href: "/resources", label: "Resources" },
  { href: "/about", label: "About" },
];

export function isPublicPageKey(value: string): value is PublicPageKey {
  return (PUBLIC_PAGE_KEYS as readonly string[]).includes(value);
}

export const PUBLIC_PAGES: Record<PublicPageKey, PublicContentPage> = {
  "digital-sat": {
    navLabel: "Digital SAT",
    eyebrow: "THE EXAMINATION EXPERIENCE",
    title: "Understand the Digital SAT. Practice with a purpose.",
    lead:
      "Learn the actual test structure, train under timed conditions, and turn completed practice into specific next steps. SAT Studio supplies original practice, not official College Board testing.",
    summaryTitle: "Two sections. Four modules. A focused way to prepare.",
    summary:
      "The official Digital SAT has 54 Reading and Writing questions across two 32-minute modules and 44 Math questions across two 35-minute modules. There is a 10-minute break between sections. The official exam is multistage adaptive; SAT Studio's independent practice routes are educational models, not an official score or a replica of Bluebook.",
    facts: [
      { label: "Reading & Writing", value: "54 questions · 64 min" },
      { label: "Math", value: "44 questions · 70 min" },
      { label: "Between sections", value: "10-minute break" },
    ],
    sections: [
      {
        id: "test-structure",
        eyebrow: "01 / EXAM BLUEPRINT",
        title: "Know what happens in each module.",
        description:
          "Practice becomes more useful when you understand the section boundaries, question types, timing and the purpose of each stage.",
        cards: [
          {
            title: "Reading & Writing modules",
            body:
              "Two separately timed modules, each containing 27 questions in 32 minutes. Work on evidence, text structure, rhetorical choices and the conventions of Standard English.",
            status: "Reference",
          },
          {
            title: "Math modules",
            body:
              "Two separately timed modules, each containing 22 questions in 35 minutes. Prepare for algebra, advanced math, problem solving, data analysis, geometry and trigonometry.",
            status: "Reference",
          },
          {
            title: "Adaptive testing and scoring",
            body:
              "The official test uses performance on the first module to route the second module within each section. Official scores range from 400 to 1600; accuracy percentages on independent practice are not equivalent to official scaled scores.",
            status: "Reference",
          },
        ],
      },
      {
        id: "exam-workspace",
        eyebrow: "02 / DEDICATED EXAM WORKSPACE",
        title: "Stay inside the exam—not inside a dashboard.",
        description:
          "Our approved Hybrid design separates the focused SAT examination view from everyday navigation and study tools.",
        cards: [
          {
            title: "Timed, distraction-reduced modules",
            body:
              "See the current module, remaining time and question progress in one clear interface. General dashboard navigation is hidden during an active exam, with a deliberate return path.",
            status: "In development",
          },
          {
            title: "Question navigator and review flags",
            body:
              "Move among questions within the active module, flag uncertain answers, identify unanswered questions and review your choices before the module closes.",
            status: "In development",
          },
          {
            title: "Confirmed saves and interruption recovery",
            body:
              "The examination engine distinguishes local answers from changes confirmed by the server. When an attempt is interrupted, recovery decisions respect the existing deadlines and saved state.",
            status: "In development",
          },
        ],
      },
      {
        id: "after-exam",
        eyebrow: "03 / TURN RESULTS INTO LEARNING",
        title: "A result should explain the next move.",
        description:
          "The purpose of a mock exam is not only to finish it. Use the attempt to identify which skills deserve attention.",
        cards: [
          {
            title: "Module and question review",
            body:
              "Review recorded answers, independently written explanations, missed items and time spent. The practice score is clearly labeled as accuracy—not a promised SAT prediction.",
            status: "In development",
          },
          {
            title: "Mistake-to-Mastery cycle",
            body:
              "Return to the underlying concept, practice a fresh related question and use later attempts to check whether the same mistake is becoming less common.",
            status: "In development",
          },
          {
            title: "Study plan from evidence",
            body:
              "Use actual exam and practice history to prioritize the next skill, set a manageable task and follow your progress over subsequent sessions.",
            status: "In development",
          },
        ],
      },
      {
        id: "exam-preparation",
        eyebrow: "04 / PRACTICE STRATEGY",
        title: "Build familiarity before test day.",
        description:
          "A consistent preparation rhythm pairs timed experience with untimed review, rather than attempting full-length exams without reflection.",
        cards: [
          {
            title: "Before the attempt",
            body:
              "Choose an uninterrupted study window, check your device, review the module format and set a specific purpose for the practice session.",
          },
          {
            title: "During the attempt",
            body:
              "Use the clock to manage pacing, mark questions that need a second look and finish a module deliberately. Do not rely on access to a previous module after it closes.",
          },
          {
            title: "After the attempt",
            body:
              "Separate errors caused by concept gaps, evidence selection, calculation and pacing. Choose a small number of targeted follow-up exercises.",
          },
        ],
      },
    ],
    questions: [
      {
        question: "Is SAT Studio the official Digital SAT or Bluebook?",
        answer:
          "No. SAT Studio is an independent SAT-preparation project with original practice material. Official Digital SAT exams and official practice tests are provided by College Board through Bluebook.",
      },
      {
        question: "Will my SAT Studio accuracy become an official 400–1600 score?",
        answer:
          "No. Independent SAT Studio practice currently reports observed accuracy and learning insights, not a calibrated or College Board-issued SAT score.",
      },
      {
        question: "Can an in-progress exam be resumed?",
        answer:
          "The development exam engine includes saved-attempt and interrupted-answer recovery flows. A valid resume depends on the attempt's server-enforced state, ownership and deadline; never assume a local unsaved change is confirmed.",
      },
      {
        question: "Where should I take an official full-length practice test?",
        answer:
          "Use College Board's Bluebook application and official practice resources. SAT Studio should complement, not replace, those assessments.",
      },
    ],
    links: [
      {
        label: "Official SAT structure",
        description: "College Board's section timing, modules and question counts.",
        href: "https://satsuite.collegeboard.org/sat/whats-on-the-test/structure",
      },
      {
        label: "Official practice tests",
        description: "Bluebook and other College Board preparation options.",
        href: "https://satsuite.collegeboard.org/practice/practice-tests",
      },
      {
        label: "Official SAT score explanation",
        description: "Understand adaptive scoring and official score reporting.",
        href: "https://satsuite.collegeboard.org/scores/what-scores-mean/how-scores-calculated",
      },
    ],
    note:
      "Independent SAT Studio practice is not an official College Board product. Scores, adaptive routes and explanations in the application must never be represented as official results.",
    related: ["students", "resources", "about"],
  },
  students: {
    navLabel: "Students",
    eyebrow: "THE STUDENT WORKSPACE",
    title: "One clear study path from your first question to your next improvement.",
    lead:
      "Study Reading & Writing and Math, review real mistakes, track the work you've actually done, and keep your exams, questions, lessons and calendar connected.",
    summaryTitle: "Your progress belongs to your workspace.",
    summary:
      "The student dashboard is designed around private study history, completed practice, recorded SAT results and an editable learning plan. Empty accounts show honest starting points rather than fake scores, streaks or progress.",
    facts: [
      { label: "Core subjects", value: "Reading & Writing + Math" },
      { label: "Study approach", value: "Practice → Review → Retry" },
      { label: "Ownership", value: "Private student workspace" },
    ],
    sections: [
      {
        id: "student-start",
        eyebrow: "01 / GET ORIENTED",
        title: "Begin with a clear picture of your needs.",
        description:
          "Make your dashboard useful from day one, whether you already have practice results or are just starting.",
        cards: [
          {
            title: "Choose a goal",
            body:
              "Record a target SAT score and compare it with saved results. The dashboard shows the difference when real scores are available and offers useful empty states otherwise.",
            status: "In development",
          },
          {
            title: "Check skill readiness",
            body:
              "Look at categories like Craft & Structure, Standard English Conventions and Algebra. Prioritize areas using completed questions rather than guesswork.",
            status: "In development",
          },
          {
            title: "Choose today's next action",
            body:
              "Start an original practice set, resume a saved exam or open a planned task. Keep the choice small enough to complete and review.",
            status: "In development",
          },
        ],
      },
      {
        id: "student-practice",
        eyebrow: "02 / PRACTICE AND UNDERSTAND",
        title: "Make every question teach you something.",
        description:
          "The most useful question bank makes it easy to choose a skill, work carefully and return to what you missed.",
        cards: [
          {
            title: "Targeted question practice",
            body:
              "Choose SAT subject, category, difficulty and question count. Practice independently written questions and review the explanation after finishing.",
            status: "In development",
          },
          {
            title: "Saved questions and vocabulary",
            body:
              "Keep useful questions for later review. Build your own vocabulary cards and revisit terms using a spaced-review workflow.",
            status: "In development",
          },
          {
            title: "Lessons and guided support",
            body:
              "Use concept lessons and the study tutor to revisit a weak topic. The AI Study Agent can propose targeted work, with student approval before actions are applied.",
            status: "In development",
          },
        ],
      },
      {
        id: "student-routine",
        eyebrow: "03 / STAY CONSISTENT",
        title: "Turn results into a manageable routine.",
        description:
          "A plan is useful only when it turns into actual work and can adapt to the learner's schedule.",
        cards: [
          {
            title: "Daily plan and study calendar",
            body:
              "Schedule review, connect tasks to study topics, mark work as complete and check what is due without losing your practice history.",
            status: "In development",
          },
          {
            title: "Mistake Notebook",
            body:
              "Tag why a question went wrong—concept, evidence, calculation, timing or careless reading—and select a targeted follow-up exercise.",
            status: "In development",
          },
          {
            title: "Analytics with context",
            body:
              "Use saved test history, practice counts, category performance and study activity to understand trends. Incomplete history is displayed transparently.",
            status: "In development",
          },
        ],
      },
      {
        id: "student-classrooms",
        eyebrow: "04 / LEARN WITH A TEACHER",
        title: "Connect independent work with classroom support.",
        description:
          "Classroom membership is separate from a student's personal study data and requires the instructor's approval.",
        cards: [
          {
            title: "Request classroom access",
            body:
              "Join using the classroom process, then wait for instructor approval before accessing that class's assignments and feedback.",
            status: "In development",
          },
          {
            title: "Submit assignments and quizzes",
            body:
              "Work within the available attempt rules, save answers and submit to the correct instructor-owned class.",
            status: "In development",
          },
          {
            title: "Review teacher feedback",
            body:
              "Open graded work, see teacher comments and use them to plan another practice session without exposing other students' submissions.",
            status: "In development",
          },
        ],
      },
    ],
    questions: [
      { question: "Do I need an SAT score before signing up?", answer: "No. A new student workspace can begin without a recorded score. You can add results after taking legitimate practice tests." },
      { question: "Does the AI tutor change my progress automatically?", answer: "The planned product experience emphasizes student control: proposed tasks and interventions should require appropriate approval and verified data." },
      { question: "Can my teacher see everything in my private workspace?", answer: "No. Classroom data is intended to be scoped to approved membership and relevant assignments. Personal study records must not become a public class directory." },
      { question: "Does SAT Studio replace official SAT practice?", answer: "No. Use Bluebook for official full-length practice. SAT Studio's original questions and study workflows are supplementary." },
    ],
    note:
      "Learning insights are based on recorded practice activity. SAT Studio does not guarantee a score improvement or fabricate progress when no activity exists.",
    related: ["digital-sat", "resources", "teachers"],
  },
  teachers: {
    navLabel: "Teachers",
    eyebrow: "INSTRUCTOR WORKSPACE",
    title: "Spend less time finding work and more time understanding learners.",
    lead:
      "Build SAT classrooms, organize original questions, assign targeted practice and give students clear, actionable feedback from one teaching workspace.",
    summaryTitle: "A teaching workflow with clear ownership.",
    summary:
      "Instructor access is approved by an administrator, and classroom data belongs to the authorized instructor. The development platform separates teaching tools from student settings and administrator account controls.",
    facts: [
      { label: "Access", value: "Administrator-approved" },
      { label: "Classroom model", value: "Instructor-owned" },
      { label: "Focus", value: "Assignments and feedback" },
    ],
    sections: [
      {
        id: "teacher-onboarding",
        eyebrow: "01 / CLASSROOM SETUP",
        title: "Create a teaching space students can trust.",
        description: "Set up a private classroom and approve the learners who can participate.",
        cards: [
          { title: "Verified instructor access", body: "Start with the appropriate instructor request and administrator approval. A public signup must not grant teaching privileges by itself.", status: "In development" },
          { title: "Classroom creation and roster", body: "Create a class, organize its learning space and review join requests. Students cannot approve themselves or enter restricted classes without authorization.", status: "In development" },
          { title: "Announcements and learning materials", body: "Keep notices, schedules, class documents and instructions alongside assignments rather than scattering them across unrelated tools.", status: "In development" },
        ],
      },
      {
        id: "teacher-authoring",
        eyebrow: "02 / CONTENT AND ASSIGNMENTS",
        title: "Prepare intentional work, not endless worksheets.",
        description: "Start from the SAT skills your students need and make each assessment clear.",
        cards: [
          { title: "Original question bank", body: "Create, tag and maintain original SAT-style questions with response options, explanations and topic categories. Avoid duplicating questions without a reason.", status: "In development" },
          { title: "Assignment and quiz builder", body: "Select questions, set a deadline and define attempt behavior. Keep assignment ownership tied to the instructor and class.", status: "In development" },
          { title: "Reusable lesson planning", body: "The approved product roadmap includes course templates, linked notes and masterclasses for consistent instruction across classes.", status: "Planned" },
        ],
      },
      {
        id: "teacher-grading",
        eyebrow: "03 / FEEDBACK",
        title: "Make grading useful to the student.",
        description: "Students should know both how they performed and what to practice next.",
        cards: [
          { title: "Submissions and gradebook", body: "Review the latest valid submission for each approved learner, with duplicate historical records handled consistently across the gradebook.", status: "In development" },
          { title: "Rubrics and feedback", body: "Add comments and structured evaluation. Save confirmations are checked against the server before reporting that feedback was successfully recorded.", status: "In development" },
          { title: "Targeted follow-up", body: "Use topic-level patterns to assign a short corrective exercise or lesson rather than assuming the same material suits every learner.", status: "In development" },
        ],
      },
      {
        id: "teacher-insights",
        eyebrow: "04 / INSIGHT AND SCHEDULING",
        title: "See where your teaching can help most.",
        description: "Class analytics are meaningful when they support an instructional decision.",
        cards: [
          { title: "Classroom performance", body: "Review participation, submission status, topic accuracy and student-level performance only for learners in authorized classes.", status: "In development" },
          { title: "Class calendar", body: "Keep upcoming assignments, activities and sessions visible in the teaching workflow, with clear ownership and dates.", status: "In development" },
          { title: "Google Meet integration", body: "The approved roadmap includes scheduling and meeting-link integration. Live provider authorization and session controls must be completed before launch.", status: "Planned" },
        ],
      },
    ],
    questions: [
      { question: "Can any user register as an instructor?", answer: "No. Instructor privileges require administrator approval and must be verified by the server, not inferred from an onboarding choice." },
      { question: "Can students create a classroom?", answer: "No. Current access rules give classroom creation to instructors; students can request to join classrooms." },
      { question: "Can a teacher see another teacher's private classes?", answer: "No. Instructor-owned classrooms and their student records must remain access-scoped." },
      { question: "Are Google Meet sessions already connected?", answer: "Not as a production-verified integration. Google Meet is a planned connection and must not be advertised as fully active." },
    ],
    note:
      "The teacher hub describes the current development workflow. Hosted security, privacy and end-to-end classroom acceptance still require verification before broad release.",
    related: ["students", "families", "about"],
  },
  families: {
    navLabel: "Parents & centers",
    eyebrow: "FAMILY AND LEARNING CENTER ROADMAP",
    title: "Support learning without compromising student privacy.",
    lead:
      "The approved SAT Studio vision includes dedicated parent and learning-center workspaces. These screens are being designed around permission, consent and meaningful progress—not unrestricted access.",
    summaryTitle: "Two audiences. Separate responsibilities.",
    summary:
      "The current production-oriented codebase has student, instructor and administrator roles. Parent and learning-center interfaces are approved product requirements, but they must not be treated as live accounts until server roles, data isolation, linking consent and revocation are implemented and tested.",
    facts: [
      { label: "Parent workspace", value: "Planned" },
      { label: "Center workspace", value: "Planned" },
      { label: "Design principle", value: "Consent and isolation" },
    ],
    sections: [
      {
        id: "parent-linking",
        eyebrow: "01 / PARENT ACCESS",
        title: "A family connection must be intentional.",
        description: "Parents should understand what they can see, and students should have a clear say in the connection.",
        cards: [
          { title: "Link a student with approval", body: "Proposed flow: invite a child through a verified account address, present the request to the student, and activate the connection only after the required consent.", status: "Planned" },
          { title: "Manage more than one child", body: "A parent workspace should show linked learners independently, with clear pending, accepted, declined and withdrawn invitation states.", status: "Planned" },
          { title: "Revoke access cleanly", body: "A student should be able to review linked access and revoke it through a secure flow. A revoked link must stop future visibility on the server.", status: "Planned" },
        ],
      },
      {
        id: "parent-progress",
        eyebrow: "02 / SUPPORTIVE PROGRESS",
        title: "Show the big picture, not private answer details.",
        description: "Design a useful overview that supports conversations and healthy study habits.",
        cards: [
          { title: "Progress summaries", body: "Show permitted high-level study activity, completed work and topic development without exposing raw answers or another learner's data.", status: "Planned" },
          { title: "Shared schedule visibility", body: "Display approved upcoming assignments or study commitments in a family calendar; do not allow one role to silently edit the student's personal plan.", status: "Planned" },
          { title: "Useful encouragement", body: "Emphasize consistent practice, understanding and achievable next steps. Avoid rankings or anxiety-provoking comparisons between students.", status: "Planned" },
        ],
      },
      {
        id: "center-operations",
        eyebrow: "03 / LEARNING CENTER WORKSPACE",
        title: "One operational view for a teaching organization.",
        description: "Center ownership should not turn into blanket access to student accounts.",
        cards: [
          { title: "Center-owned classrooms", body: "Establish an organization boundary, staff invitations and classroom ownership before a center can coordinate teaching activities.", status: "Planned" },
          { title: "Staff permission levels", body: "Separate center administrators from instructors, and check every roster, class and reporting action against membership and role permissions.", status: "Planned" },
          { title: "Cohort-level reporting", body: "Provide aggregated class and program indicators where permitted, with clear limits on individual records and private workspace visibility.", status: "Planned" },
        ],
      },
      {
        id: "family-safeguards",
        eyebrow: "04 / LAUNCH REQUIREMENTS",
        title: "Earn trust before enabling these portals.",
        description: "The security workflow is part of the feature, not an optional final task.",
        cards: [
          { title: "Verified identity and consent", body: "Implement one-time invitation validation, expiration, safe rejection, revocation and audit history for relationships.", status: "Planned" },
          { title: "Scoped APIs", body: "Every parent and center request should be authorized on the server, with tests for cross-account data access and old links.", status: "Planned" },
          { title: "Accessible onboarding", body: "Offer understandable role-specific setup, clear permission explanations and confirmation screens before access changes take effect.", status: "Planned" },
        ],
      },
    ],
    questions: [
      { question: "Can I create a parent account today?", answer: "Not through a production-ready parent portal. The approved prototype includes the experience, but server-side role and consent flows remain to be implemented." },
      { question: "Could a parent read a student's answers?", answer: "The planned model prioritizes approved summaries and does not grant unrestricted raw-answer access. The final permissions must be explicitly designed and enforced." },
      { question: "Are centers the same role as instructors?", answer: "No. Center administration and instructor teaching permissions are distinct concerns; organizations will need ownership and staff-access boundaries." },
      { question: "What happens when a student withdraws approval?", answer: "The planned flow must revoke the connection and deny subsequent access on the server. It is not enough to hide the child in the interface." },
    ],
    note:
      "All parent and learning-center capabilities described here are planned. The public website must not imply that the live backend already supports these roles.",
    related: ["teachers", "students", "about"],
  },
  resources: {
    navLabel: "Resources",
    eyebrow: "PREPARATION LIBRARY",
    title: "Learn the test. Build the skills. Review with reliable sources.",
    lead:
      "Use this guide to choose what to study, organize practice and find the official resources that complement SAT Studio's independent learning tools.",
    summaryTitle: "Start with the right kind of practice.",
    summary:
      "A strong SAT plan combines understanding the tested skills, deliberate question practice, periodic timed exams and thoughtful review. Official Bluebook practice is the reference point for the real test experience; SAT Studio is designed to support the work between those checkpoints.",
    facts: [
      { label: "Reading & Writing", value: "4 content domains" },
      { label: "Math", value: "4 content domains" },
      { label: "Official test practice", value: "Bluebook" },
    ],
    sections: [
      {
        id: "rw-domains",
        eyebrow: "01 / READING & WRITING",
        title: "Four domains. Different ways of reasoning.",
        description: "Choose the skill behind your error rather than relying on an overall percentage.",
        cards: [
          { title: "Information and Ideas", body: "Practice finding central ideas, interpreting details, making inferences and working with evidence from text and data.", status: "Reference" },
          { title: "Craft and Structure", body: "Study words in context, text purpose, rhetorical decisions and relationships between related passages.", status: "Reference" },
          { title: "Expression of Ideas", body: "Focus on logical transitions, synthesis of information and revisions that improve a passage's effectiveness.", status: "Reference" },
          { title: "Standard English Conventions", body: "Review sentence boundaries, punctuation, verb forms, agreement and conventional usage.", status: "Reference" },
        ],
      },
      {
        id: "math-domains",
        eyebrow: "02 / MATH",
        title: "The problem type tells you what to practice.",
        description: "Build mathematical understanding and accuracy before increasing time pressure.",
        cards: [
          { title: "Algebra", body: "Linear equations, systems, inequalities, linear functions and expressions.", status: "Reference" },
          { title: "Advanced Math", body: "Nonlinear equations, equivalent expressions, polynomials and function behavior.", status: "Reference" },
          { title: "Problem-Solving and Data Analysis", body: "Rates, ratios, percentages, statistics, probability and interpretation of data.", status: "Reference" },
          { title: "Geometry and Trigonometry", body: "Area, volume, angles, triangles, circles and right-triangle relationships.", status: "Reference" },
        ],
      },
      {
        id: "study-method",
        eyebrow: "03 / STUDY METHOD",
        title: "An effective review cycle is specific.",
        description: "Use this repeatable method after an independent practice set or full-length assessment.",
        cards: [
          { title: "Identify the error", body: "Record the concept, evidence choice, calculation, reading or pacing decision that needs improvement. Avoid vague notes like 'study Math more'." },
          { title: "Repair the skill", body: "Read a relevant explanation, complete a short untimed set and confirm you can justify each response." },
          { title: "Retest and reflect", body: "Try fresh questions under appropriate time pressure, compare with previous attempts and update the next task." },
        ],
      },
      {
        id: "study-planning",
        eyebrow: "04 / STUDY PLANNING",
        title: "Use a sustainable weekly rhythm.",
        description: "A sample learning rhythm, not a rigid or personalized prescription.",
        cards: [
          { title: "Concept practice", body: "Work through a few focused categories and keep a record of recurring errors. Review before adding more questions." },
          { title: "Mixed practice", body: "Combine Reading & Writing and Math topics so that you practice recognizing the skill a question is testing." },
          { title: "Timed checkpoint", body: "Use a section, module or full official Bluebook practice test as appropriate; reflect on pacing and accuracy afterward." },
        ],
      },
    ],
    questions: [
      { question: "Which resource is official?", answer: "College Board's Bluebook and SAT Suite websites provide official test and practice information. The official SAT Question Bank is also available through College Board." },
      { question: "Should I take a full-length test every day?", answer: "A full test is only one part of preparation. Review and focused skill work between checkpoints often give the next test more purpose." },
      { question: "Can I use SAT Studio and Khan Academy together?", answer: "Yes. SAT Studio's independent practice and planning tools can complement official preparation resources. They are separate providers." },
      { question: "How do I choose a topic?", answer: "Use patterns in completed work: repeat mistakes, low-confidence categories and topics your teacher has assigned. Avoid treating a small sample as a definitive skill rating." },
    ],
    links: [
      { label: "College Board Digital SAT structure", description: "Official question counts, module timing and break structure.", href: "https://satsuite.collegeboard.org/sat/whats-on-the-test/structure" },
      { label: "Official full-length practice", description: "Bluebook test previews and official practice tests.", href: "https://satsuite.collegeboard.org/practice/practice-tests/bluebook" },
      { label: "College Board Student Question Bank", description: "Official questions for additional targeted practice.", href: "https://satsuite.collegeboard.org/practice/student-question-bank" },
      { label: "Khan Academy SAT preparation", description: "Independent instructional lessons and practice.", href: "https://www.khanacademy.org/test-prep/digital-sat" },
    ],
    note:
      "External preparation sites are maintained by their respective publishers. SAT Studio does not claim ownership of, or endorsement from, those resources.",
    related: ["digital-sat", "students", "about"],
  },
  about: {
    navLabel: "About",
    eyebrow: "ABOUT SAT STUDIO",
    title: "Built to make the next step in SAT preparation clearer.",
    lead:
      "SAT Studio is an independent educational software project designed to connect SAT practice, teaching and progress into a focused, understandable learning experience.",
    summaryTitle: "The idea is simple: study with evidence, not noise.",
    summary:
      "Students deserve a place where completed work informs the next useful lesson. Teachers need tools that connect assignments with meaningful feedback. Families and centers should only see the information they have a legitimate reason and permission to access.",
    facts: [
      { label: "Subject focus", value: "Digital SAT preparation" },
      { label: "Design direction", value: "Hybrid · Midnight Navy" },
      { label: "Product phase", value: "Development and validation" },
    ],
    sections: [
      {
        id: "mission",
        eyebrow: "01 / OUR MISSION",
        title: "Practice that produces understanding.",
        description: "We want each completed action to make the learner's next decision easier.",
        cards: [
          { title: "Clarity", body: "Separate exams, practice, planning and feedback into clear workflows rather than a crowded dashboard of unrelated buttons." },
          { title: "Evidence", body: "Use actual recorded answers, activity and results. Empty states remain empty until the learner has completed meaningful work." },
          { title: "Independence", body: "Use independently written SAT-style material and clearly distinguish official testing from third-party preparation." },
        ],
      },
      {
        id: "how-built",
        eyebrow: "02 / HOW WE BUILD",
        title: "Human-readable engineering is a product requirement.",
        description: "A reliable platform should be straightforward for developers to maintain and extend.",
        cards: [
          { title: "Reusable, accessible components", body: "Shared design primitives, meaningful names, semantic controls, mobile layouts and keyboard access are part of the engineering standard." },
          { title: "Clear role boundaries", body: "Student, instructor and administrator permissions are verified on the server. Parent and center roles are not enabled before their security model is ready." },
          { title: "Incremental delivery", body: "Features move from design through implementation, automated tests, hosted verification and review before any production release." },
        ],
      },
      {
        id: "for-whom",
        eyebrow: "03 / WHO WE SERVE",
        title: "Different roles, one coherent learning ecosystem.",
        description: "A unified platform should still respect the responsibilities of each account.",
        cards: [
          { title: "Students", body: "Personal SAT practice, exams, mistakes, planner and an honest picture of progress.", status: "In development" },
          { title: "Instructors", body: "Private classrooms, question authoring, assignments, feedback and learning analytics.", status: "In development" },
          { title: "Families and centers", body: "Consent-aware progress and organization workflows, built only after the underlying identity and permission checks.", status: "Planned" },
        ],
      },
      {
        id: "principles",
        eyebrow: "04 / PRODUCT PRINCIPLES",
        title: "Trust depends on what we choose not to claim.",
        description: "We prefer precise descriptions over inflated promises.",
        cards: [
          { title: "No guaranteed scores", body: "No product should promise a particular SAT score. Practice insights are observational unless a prediction is properly calibrated and validated." },
          { title: "No fabricated evidence", body: "No invented enrollments, user statistics, teacher outcomes or success claims on the homepage or inside dashboards." },
          { title: "No rushed release", body: "Private data boundaries, secure recovery and full exam behavior must pass release checks before real teachers and students rely on them." },
        ],
      },
    ],
    questions: [
      { question: "Is SAT Studio affiliated with College Board?", answer: "No. SAT Studio is an independent educational project, not affiliated with or endorsed by College Board." },
      { question: "Is SAT Studio already a fully launched commercial platform?", answer: "No. The Hybrid V2 experience is under development and validation. Public material distinguishes working development features from planned features." },
      { question: "Why does SAT Studio emphasize original questions?", answer: "Original material supports independent practice without claiming to distribute official assessment content." },
      { question: "What makes the product different?", answer: "The intended value is a coherent practice-to-feedback-to-plan workflow, connected across appropriately permissioned learner and teaching workspaces." },
    ],
    note:
      "SAT Studio is a work in progress. New features are announced as available only after they are implemented, verified and approved for release.",
    related: ["students", "teachers", "families"],
  },
};
