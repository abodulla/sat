# SAT Studio V2 — connected workflow implementation

Approved Hybrid design for the real SAT-only app; not a separate HTML demo.

## Journeys by role

Student learning: Practice → Mistake-to-Mastery → Lessons → AI Tutor → AI Study Agent.
Student exams: SAT Exams → Test History → My Analytics → Log a test.
Student planning: Daily Plan → Study Planner → Calendar → My Classrooms.
Student resources: Vocabulary → Saved Questions → SAT Resources → Math Graphing Lab.

Instructor: Overview → Classrooms and assessments → Settings.
Administrator: Overview → Manage accounts/approvals → Settings.

The new workflow stepper is keyboard accessible. Each button goes to a real
functional workspace screen. The indicator measures page position, NOT
task completion. Activity captions are built only from real saved records.

Inside each classroom the domain-specific step navigation links enrollment,
question bank, activities, gradebook, feedback and resources. Global stepper is
hidden on that page to avoid interrupting timed classroom activities. The
distraction-free SAT exam also hides ordinary navigation.

## Files implemented

- features/workflows/workflow-journeys.ts: journey contracts and real routes
- components/molecules/WorkflowStepper.tsx: accessible workflow controls
- components/organisms/WorkflowBanner.tsx: responsive contextual navigation
- features/workflows/workflows.css: approved Hybrid journey layout
- features/workflows/hybrid-screens.css: full workflow visual styling
- test/workflow-journeys.test.ts: route-coverage and role checks

## Gates not yet satisfied

Conduct visual checks across all breakpoints and light/dark mode; validate
hosted role access, classroom deep links, external recovery email, parent and
center identity/consent design, and database restore. A green CI result is
necessary but not sufficient to release. Keep draft; do not merge or deploy.
