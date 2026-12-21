# SAT Studio Hybrid — Design port to the real application

## What the user approved

The **visual design** of the standalone interactive Hybrid prototype is the
design system for SAT Studio. We are NOT shipping the standalone HTML file as
the actual app, replacing real data with fixtures, or creating a new UI concept.

Reference: `SAT_Studio_Hybrid_Prototype_Source.zip`
- White sidebar with grouped **LEARN / ORGANIZE / INSIGHTS** navigation
- Account card below the Hybrid brand
- Compact white topbar and midnight-navy gradient welcome banner
- Four compact metric cards and two-column learner overview
- Dedicated, distraction-reduced examination experience
- Accessible responsive design and optional dark appearance
- Existing public pages keep their substantial editorial content

## Implemented in real Next.js components

| Region | Real component | State |
| --- | --- | --- |
| Sidebar | `components/organisms/WorkspaceSidebar.tsx` | Prototype hierarchy, real authorization |
| Topbar | `components/organisms/WorkspaceTopbar.tsx` | Prototype proportions, real save state |
| Student overview | `features/dashboard/StudentDashboard.tsx` | Prototype composition; genuine activity |
| Shared visual tokens | `features/dashboard/hybrid-layout.css` | Midnight Navy, light/dark, responsive |
| Other pages | Existing domain components | Remain functional; incremental visual parity |
| Exam runner | `features/exams/MockExamsPanel.tsx` | Real server-backed exam engine preserved |

**Never copy the prototype's fictitious sample students, 76% progress,
12-day streak, question totals, mock gradebook, or pretend authentication.**

The student weekly goal is derived from real practice minutes. Reading and
Math focus bars appear only when enough real question attempts have been saved.
Account roles and classroom ownership remain server verified.

## What remains

- Finish pixel-level styling for the exam runner's reading passage/answer split.
- Convert internal lesson, practice, analytics, calendar and classroom screens
  to the same cards, typography and spacing while preserving actual tools.
- Verify layout at common mobile/tablet/desktop sizes and in both themes.
- Complete automated browser regression for authenticated student, instructor
  and admin, including interruptions and error states.
- Parent and learning-center workspaces now use real server-side roles,
  consent requests, approval and revocation. Parent progress is aggregate-only;
  centers receive instructor-approved class summaries without student records.
  Center-owned classrooms, center sub-admin roles and billing remain planned.
  Mock previews never receive access.

## Release gate

The branch is **not a deployable release** until CI, accessibility, real
browser acceptance, hosted permissions and user signoff are satisfied.
