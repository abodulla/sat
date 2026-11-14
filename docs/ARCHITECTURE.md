# SAT Studio architecture

The current application is SAT-only with private student, instructor and administrator experiences. This document describes the code on `dev-dashboard`; do not use older multi-exam design notes as the current scope.

## UI

- `components/Studio.tsx`: client app entry point and authenticated workspace layout.
- `components/organisms/WorkspaceSidebar.tsx`, `WorkspaceTopbar.tsx`: shell and navigation.
- `components/templates/WorkspacePageContent.tsx`: renders role-specific home, settings and SAT views.
- `features/dashboard/`: three separate home dashboards; shared presentation components and typed resource hook.
- `features/studio/views/`: SAT score management, practice, history, analytics, tutor, planner and settings.
- `features/exams/`: SAT original-question mock exams, timer, Math input, reviews and blueprint.
- `features/classrooms/`: instructor-owned classroom, assessments, student membership, grades, files and feedback.
- `features/academy/`: SAT tutoring, AI agent and mistake-to-mastery tools.
- `features/study/`: concept library, schedule, bookmarks, goals and vocabulary.

See [dashboard contracts](DASHBOARD-WORKSPACES.md) for role boundaries and data sources.

## Domain and backend

- `lib/core.ts`: backward-compatible SAT domain exports.
- `lib/domain/`: pure SAT rules, snapshots, math responses, score calculations, learning plans and authorization helpers.
- `lib/server/auth/`: registered account storage, password hashing and session issuance.
- `lib/server/storage/`: private Redis/Blob storage adapters and server-side capability checks.
- `lib/server/workspaces.ts`: account-scoped revisioned writes and reads.
- `lib/classrooms.ts`, `lib/server/teacher-bank.ts`: account-scoped classroom operations and question authoring.
- `app/api/`: Next.js server route handlers that require the authenticated account and enforce role permissions.
- `lib/client/`: browser requests, cloud recovery, JSON/file download and write queue.

## Roles and protection

Public sign-up creates a student; it cannot request a staff/admin role. An admin may grant instructor access. New admin authorization is restricted to the provisioned primary admin. The primary UUID is configured with `SAT_ADMIN_ACCOUNT_IDS`; when more than one bootstrap UUID is present, set `SAT_PRIMARY_ADMIN_ACCOUNT_ID` as well. Server checks are mandatory; sidebar menus are cosmetic only.

Instructors see only their own classrooms, student-submitted work within authorized classes, and their own question bank. Students have personal SAT data and approved class activity. Admin directories never return password hashes. Audit entries record role/profile changes.

## Data compatibility

Retain current user/workspace storage keys, sessions, private exam results, saved classroom data and recovery snapshots. Source deletion of retired EST/ACT features does **not** erase older stored values. Any actual deletion or migration needs explicit consent, backups, a data retention policy and separate tests.

Cloud storage is required for real sign-in. No guest/demo mode is offered in the current UI.

## Tests and release

Run `npm ci`, `npm run typecheck -- --incremental false`, `npm run audit:source`, `npm test`, `npm run build`, `npm run verify:exam-bank-client` and `npm run test:integration`. The browser acceptance suite is triggered in GitHub Actions with `SAT_BROWSER_TESTS=1` using isolated accounts.

The SAT practice content is independently authored; there is no official scoring equivalence. Do not deploy a release until security, privacy, staff validation, hosted storage/AI, backup restoration and mobile acceptance checks pass.
