# SAT Studio Hybrid V2 — implementation plan

> **Branch policy:** Historical implementation branches and validation results in this document are evidence only. All current development and pushes must use `dev-compined-workspaces` exclusively; never push or merge into another branch. See [AGENTS.md](../AGENTS.md).

This document tracks the **approved frontend prototype** against the actual
`dev-v2-dashboard` code. It is a plan and implementation log, **not** a claim
that a prototype's local-only interactions are production-ready.

## Non-negotiable decisions

- SAT-only product. Preserve historical EST and ACT records; do not restore
  those features to the UI or delete their data.
- Preserve the authenticated workspace and its existing backend permissions.
- Student, instructor, administrator, parent and learning-center roles have
  distinct server-side authorization and workspace navigation.
- Parent connections require student approval; learning-center access requires
  instructor approval and is rechecked on protected reads. Parent data is
  aggregate-only and center summaries exclude student identities and grades.
- Center-owned classrooms, center sub-admin hierarchies and seat billing remain
  separate future tenancy and commercial milestones.
- Never show fabricated account activity, SAT scores or class membership.
- Preserve existing exam autosave, owner-scoped attempts, adaptive practice,
  grading, cloud revision control and backup safety contracts.
- No automatic merge or production deployment.

## UI engineering standard

- Components are organized by Atomic Design when reusable across features.
  Domain-specific behavior stays beside the feature that owns it.
- Use TypeScript types at integration boundaries, descriptive file and function
  names, small focused components, semantic HTML and keyboard-accessible actions.
- Reuse existing components before introducing a new abstraction.
- Frontend route visibility is **not** authorization; servers enforce privileges.
- New UI must have explicit loading, empty, error and recovery states.
- Prefer tested domain logic to duplicating rules inside React components.

## Milestones

| Milestone | Work | Status |
| --- | --- | --- |
| 0. Baseline audit | Inventory the current SAT roles, exam, classroom and workspace code | Complete |
| 1. UI foundation | Approved prototype navigation, sidebar, topbar and real account controls | Implemented on branch, browser verification pending |
| 2. Screen composition | Six detailed public routes, shared navigation, About section; authenticated workspaces still in progress | In development |
| 3. Student learning | Approved prototype student overview with data-derived metrics and working page actions; remaining screens use original content with refreshed shell | In development |
| 4. Dedicated SAT exam | Focused full-width exam shell, safe exit without discarding attempts; deeper runner UI next | In development |
| 5. Teacher workflow | Classroom setup, assignments, grading, analytics and session calendar | Pending |
| 6. Parent / center | Role-specific workspaces, server-enforced consent, scoped reads and revocation | Implemented on branch; hosted validation pending |
| 7. Release validation | Typecheck, tests, CI, hosted backend security and recovery audits | Pending |

## First V2 implementation slice

- `features/dashboard/workspaceTheme.ts`: pure appearance preference rules.
- `features/dashboard/hooks/useWorkspaceTheme.ts`: local-only preference hook.
- `components/molecules/WorkspaceThemeToggle.tsx`: reusable accessible control.
- `features/dashboard/hybrid-v2.css`: scoped tokens and dashboard shell styling.
- `components/Studio.tsx`: integration without changing role decisions.
- `components/organisms/WorkspaceTopbar.tsx`: theme toggle visible to all roles.
- `test/workspace-theme.test.ts`: preference contract checks.

Focused exam view hides general workspace navigation only while the learner is
inside an active attempt; the explicit Exit exam view action returns to the
dashboard without calling the exam discard operation. Existing server-enforced
timers and autosave remain unchanged.

## Approved prototype design integration

- The signed-off Hybrid prototype is the visual design reference, not an app
  route, functional backend, or independent delivery target.
- Real React student overview, topbar, navigation, and exam split-question UI
  are being migrated to match the visual reference.
- Every route still points at original authenticated SAT Studio features and
  services. Server-side role checks and data isolation remain mandatory.
- Product copy remains in the detailed public website content model.
- A user-facing prototype launcher is intentionally **not** part of V2.

The original prototype demonstrates flows, but its demo backend, fabricated
statistics and locally simulated permissions must **never** be copied into
production source.

## Acceptance gates for this slice

1. Authenticated students, instructors and admins render the same role-specific
   features and permissions as before.
2. Light/dark switches work without refreshing, and persist when local storage
   is available; blocked storage does not break the workspace.
3. Keyboard users can reach the skip link and appearance control.
4. Existing SAT exam progress and private data storage contracts are untouched.
5. Run `npm run format:check`, `npm run typecheck`, `npm test` and
   `npm run build` on the branch before merging. Manual visual review at
   desktop and mobile widths is required.
