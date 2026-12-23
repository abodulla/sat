# SAT Studio architecture

The `dev-compined-workspaces` branch serves student, instructor, parent, learning center and administrator workspaces. It is the only authorized development and push branch; older branches are read-only history. Follow [the branch policy](../AGENTS.md).

## UI

- `components/Studio.tsx`: client app entry point and authenticated workspace layout.
- `components/organisms/WorkspaceSidebar.tsx`, `WorkspaceTopbar.tsx`: shell and navigation.
- `components/templates/WorkspacePageContent.tsx`: renders role-specific home, settings and SAT views.
- `features/dashboard/`: student, instructor and administrator home dashboards, shared presentation components and a typed resource hook.
- `features/parent/` and `features/center/`: consent-scoped family and learning center workspaces.
- `features/studio/views/`: SAT score management, practice, history, analytics, tutor, planner and settings.
- `features/exams/`: SAT original-question mock exams, timer, Math input, reviews and blueprint.
- `features/classrooms/`: instructor-owned classroom, assessments, student membership, grades, files and feedback.
- `features/academy/`: SAT tutoring, AI agent and mistake-to-mastery tools.
- `features/study/`: concept library, schedule, bookmarks, goals and vocabulary.

### Student workspace experiences

AI Workspace is the inherited student layout and the default for existing accounts. Dynamic Workspace has a separate navigation shell and page presentation, with a compact area rail, adaptive content layouts, and exam and break surfaces. Both use the same student destinations, controller, API routes, and academic components. The application swaps shell components around stable page content, so switching design does not reset a loaded question drill, classroom, or form.

Registration records a student's selected experience. The authenticated switcher and Profile & Settings update the same account field through `/api/account/workspace-experience`. Requests bind to the account displayed by the browser. The server authenticates the session, checks student role, and conditionally writes the expected preference to the existing account record. This field lives outside academic revisions, exports, and restores. Existing account records resolve to the AI default automatically. The browser stores light and dark as a separate appearance preference.

See [student workspace verification](STUDENT-WORKSPACE-VERIFICATION.md) for the rendered page matrix and screenshots. See [dashboard contracts](DASHBOARD-WORKSPACES.md) for role boundaries and data sources.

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

Registration requires an unused, unexpired invitation matching the email and requested role, followed by email verification. Students, parents and learning centers have separate onboarding. Instructor requests begin with student access and require administrative approval. New administrator authorization requires the provisioned primary administrator. Configure bootstrap UUIDs with `SAT_ADMIN_ACCOUNT_IDS` and use `SAT_PRIMARY_ADMIN_ACCOUNT_ID` to identify the primary administrator when more than one UUID is listed. See [beta access controls](../BETA_STATUS.md) for hosted second factors, independent review and center approval.

Students can access their personal SAT data and approved class activity. Instructors can access their own classes, enrolled student work and question bank. Parents receive learner progress under approved consent, with assignment summaries controlled by a separate grant. Learning centers receive approved instructor summaries and need separate per-classroom approval to manage enrollment, schedule and attendance. Server-side route handlers enforce these boundaries against the current session. Admin directories omit password hashes, and the account audit records role and profile changes.

## Storage and data compatibility

Production uses Redis or private Blob records keyed by account and entity identifiers. Classroom rosters, consent links, center management permissions, exam history and billing keep separate records tied to those identifiers. Workspaces use conditional writes and live revisions scoped to the signed-in account. Historical backup checksums retain their original format. A tab holding an older live revision can export its unsaved work and reload to receive the current format.

Browser recovery, backup previews, exam history, profile changes and sign-out identify the account loaded by the tab. The server still authenticates the session cookie and rejects actions that name a different account. Existing data keys, records and snapshots remain valid. Local development can verify sign-in using the file-backed store and local mailbox.

## Tests and release

Run `npm ci`, `npm run typecheck -- --incremental false`, `npm run audit:source`, `npm test`, `npm run build`, `npm run verify:exam-bank-client` and `npm run test:integration`. The browser acceptance suite is triggered in GitHub Actions with `SAT_BROWSER_TESTS=1` using isolated accounts.

The SAT practice content is independently authored; there is no official scoring equivalence. Do not deploy a release until security, privacy, staff validation, hosted storage/AI, backup restoration and mobile acceptance checks pass.
