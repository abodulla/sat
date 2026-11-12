# Editing SAT Studio

The app uses feature folders, React controller hooks, application services, and interchangeable storage adapters. The UI and the existing API/storage formats are preserved. Start with the feature you want to edit; you do not need to understand the whole app.

## Where to make changes

| Change | File or folder |
| --- | --- |
| Navigation, sidebar, page composition | `components/Studio.tsx` |
| Dashboard, score entry, history, planner, settings, practice UI | `features/studio/views/` |
| Local/cloud account lifecycle and workspace saves | `features/studio/useWorkspace.ts` |
| Starting, timing, and grading practice sessions | `features/studio/usePracticeSession.ts` |
| Navigation and study actions shared by studio views | `features/studio/useStudioController.ts` |
| Shared cards, headings, empty states, toasts | `components/ui/StudioUI.tsx` |
| Score charts and session reviews | `features/studio/Charts.tsx`, `features/studio/ReviewPanel.tsx` |
| Analytics, mistakes, daily plan, tutor, calculator | `features/academy/` |
| Classroom list, classroom detail, timed attempt, activity form | `features/classrooms/` |
| Classroom state and API operations | `features/classrooms/useClassroomsController.ts` |
| Browser fetch behavior and downloads | `lib/client/` |
| Shared models, score validation, analytics, backup formats | `lib/domain/` |
| Classroom rules, permissions, grading | `lib/classrooms.ts`, `lib/roles.ts`, `lib/scoring.ts` |
| Registration, login, instructor activation | `lib/server/auth/service.ts` |
| Password hashing, sessions, account migration | `lib/server/auth/` |
| Cloud workspace persistence | `lib/server/workspaces.ts` |
| Redis and private Blob implementations | `lib/server/storage/` |
| Tutor response generation | `lib/server/tutor.ts` |
| HTTP routes, request verification, response status codes | `app/api/`, `lib/http.ts` |
| Calendar, goals, saved questions/review lists | `features/study/`, `lib/domain/study.ts` |
| Timed mock interface/state and server transitions | `features/exams/`, `lib/domain/mock-exams.ts`, `lib/server/mock-exams.ts` |
| Approval, private attachment policy and bounded upload parsing | `lib/server/classroom-access.ts`, `lib/server/classroom-files.ts`, `lib/server/classroom-upload.ts` |
| General tutor, Studio help, Methodology | `features/academy/TutorPanel.tsx`, `MethodologyPanel.tsx`, `lib/server/tutor-guidance.ts` |
| Question content | `lib/questions.json` |
| Colors, spacing, responsive layout | `app/globals.css`, `app/academy.css` |

## How responsibilities fit together

```text
Next.js page → Studio shell → feature view
                              ↓ events / state
                         controller hook → browser HTTP adapter
                                                   ↓
                         API route → application service → storage interface
                                                              ↓
                                                       Redis or private Blob
```

**Controller hooks** own state, effects, and orchestration. Views render typed props and emit actions. Keep new network calls in a hook or service instead of embedding them in a presentational view. The main studio controller composes the workspace and practice hooks. Views use `Pick<StudioViewProps, ...>` to declare only the controller fields they need.

**Storage strategy/adapters** implement `KeyValueStore` in `lib/server/storage/types.ts`. `index.ts` selects Redis first, otherwise private Blob, otherwise an unconfigured adapter. To add a provider, implement that contract, test serialization/expiry/reservations, then select it in `index.ts`. Application services do not branch on provider details. `setIfAbsent` protects reservations; do not replace it with a separate read/write pair.

**Application services** contain use-case rules. Routes validate HTTP concerns and translate expected `ApplicationError` failures into status codes. Authentication actions live in `lib/server/auth/service.ts`; classroom use cases stay in `lib/classrooms.ts`. Pure calculations stay in `lib/domain/`, independent of React, Next.js, cookies, and storage.

**Compatibility facades** keep old imports working: `lib/core.ts`, `lib/cloud.ts`, and `components/Academy.tsx` re-export focused modules. New feature UI should be imported directly from its feature folder. Never import `lib/cloud.ts` or `lib/server/` into browser components: server entry points use `server-only` to guard this boundary. Server composition imports are kept separate from independently testable provider classes.

## Development commands

Use Node.js 22+ as documented in the main README. The existing checkout is already isolated; do not create a Git worktree unless requested. npm is the documented package manager; both lockfiles include the formatter dependency.

```sh
npm ci
npm run dev
```

After editing:

```sh
npm run format
npm run format:check
npm test
npm run typecheck -- --incremental false
npm run build
npm run test:integration
```

Stop the dev server before building: both commands use `.next`. `--incremental false` avoids creating an untracked TypeScript cache file. Formatting uses the pinned Prettier version and does not alter question-bank content or CSS.

The unit tests exercise score/role rules, backups, grading, graph parsing, HTTP errors, credentials, and Redis serialization/expiry/reservations. The integration command requires a completed production build. It starts its own production server and an isolated in-memory Redis REST fixture on temporary loopback ports, exercises authentication, workspace saves, classroom enrollment/assignments/submissions, permissions, and guided tutoring, then stops both servers. It uses test accounts and an explicit test invitation; it does not require or validate production cloud credentials.

## Preserve existing data and behavior

Keep browser keys `sat-studio-mode-v2`, `sat-studio-local-v2`, and `sat-studio-demo-v2`, Redis prefix `sat-studio:next:v2:`, Blob path prefix `sat-studio-accounts-v3/`, and session cookie `sat_session_next` compatible. Persisted passwords use `salt:digest`. Changing these requires an explicit migration.

No cloud credentials are necessary for local/demo study. Cloud accounts and classrooms need private Blob or Upstash Redis configuration. Authentication still fails closed without storage; the tutor has its own bounded local limiter so guided conversations work in local/demo mode. The production build may also report the existing CSS `end`/`flex-end` compatibility warning.

To add a page, add its identifier to `features/studio/model.ts`, add a view, and register its title/menu entry and render condition in `components/Studio.tsx`. Put new state in the relevant hook, calculations in the domain modules, and test behavior at the layer that owns it. Favor a small function or component over adding another abstraction without a concrete use.


## Study feature persistence and authorization

Optional `studyGoalMinutes`, `bookmarks`, `mockExams`, and `activeExam` fields extend existing workspace documents without changing legacy keys. The active exam optionally saves module-local `flaggedQuestionIds` (maximum 27) for review navigation; advancing a module clears old flags without changing submitted answers. `parseImport` delegates to study/exam normalizers so JSON import and cloud saves preserve the new data. Scheduled tasks use date-only `scheduledFor` keys; `completedAt` records completion rather than task creation. Goals count actual practice and completed mock time. Review snapshots let bookmarks preserve teacher-written questions absent from the built-in bank. Lists are capped at 200 bookmarks/512 KiB; mock history keeps at most 20 recent results/800,000 bytes. Workspace requests and backup imports are bounded at 2 MiB.

New 98-question SAT-style attempts include a server-enforced 10-minute break after R&W Module 2. During the break, the exam service sends no Math questions and rejects answers or early resume. Once the break elapses, the learner explicitly resumes and only then starts the Math timer. Existing saved attempts are not silently migrated to the new break state. Break metadata is session-only and uses the existing mock exam storage key. The 32-question formats are unchanged. New SAT-length sessions have a versioned `mathInputMode: "mixed-v1"` flag. Math modules contain 16 multiple-choice and six numeric-response items apiece (44 Math items remain), with strict server validation, review and saved-workspace compatibility. Legacy sessions without that flag retain all their originally assigned items. New `sat-adaptive` attempts use 98 questions and server-routed second modules from an expanded original question pool, while preserving existing exam formats and older sessions. It is not official adaptive routing or calibrated SAT scoring.

Mock modules are assigned and graded on the server. Their answers are saved before the deadline; late payloads cannot replace them. Capability tokens are required for attempt access; only their hashes are stored in server session documents. Atomic Redis compare-and-set or Blob ETag conditions protect transitions against stale writes from other server instances, with bounded retries. Local no-cloud attempts use bounded in-process memory and need the same server instance; they are suitable for development/local study. The compact practice mock is not the official adaptive SAT and never converts accuracy to a scaled SAT score.

Every classroom write checks the owning instructor on the server. Pending requests grant no material/assignment access; approved memberships are retained from older records. Private file bytes are stored in bounded chunks through the same storage adapter, with integrity checks; downloads authenticate on each request and return attachments with `nosniff`. File metadata never contains a public storage URL. Other instructors have no access even if a stale classroom index refers to the room. Classroom records now use conditional compare-and-set retries for membership, assignments, submissions, feedback, and file metadata. Per-user indexes use CAS on existing records or set-if-absent for new indexes. Each mutation rechecks permissions and limits after reloading the latest record; the old record schema and storage prefixes are unchanged. These are single-key atomic operations, **not** multi-key transactions: room creation/index updates and file metadata/chunk writes can still fail between operations, so a transactional database and repair tooling remain future requirements.

Tutor conversations accept bounded user/assistant history, never arbitrary system messages. Model context contains question text and the learner's own saved review when available; it does not include hidden bank answers or private classroom files. The client `attempted` flag is not authorization. Set server-only `OPENAI_API_KEY` (optional `OPENAI_MODEL`) on Vercel for live AI replies; missing keys/provider failures use explicitly labeled guided help. The sidebar and topbar participate in normal page flow, and navigation can be collapsed at all screen sizes.

## Account onboarding and exam independence

SAT, EST I and ACT are separate learning workspaces behind one cloud identity.
Public sign-up creates **students only** and requires a primary exam choice.
Legacy students without a saved preference choose one at their next login.
The exam switcher changes the landing preference without deleting any results.
SAT records retain their existing workspace data model; EST I and ACT keep their
exam-scoped storage and study data. A primary exam is not an access-control role.

Instructors are approved by administrators using an exact-email lookup.
Shared instructor activation codes are disabled. Administrators are
bootstrapped via `SAT_ADMIN_ACCOUNT_IDS` and may subsequently issue
server-stored `admin-grant:<accountId>` records. Every session lookup rechecks
the server-side grant or bootstrap allowlist. Persisted `role: "admin"` alone
never grants authority. Administrator controls do **not** expose passwords,
change score records or enumerate student accounts. Changing any bootstrap
admin requires changing the server environment configuration.

Account administration is accessed from the administrator overview and
supports exact-email lookup, display-name edits, primary exam assignments,
instructor promotions and additional admin grants. School-wide account
pagination, password recovery, moderation audit history and subscription billing
remain separate future work, not features claimed by this implementation.

## Active roadmap: three SAT dashboards

EST I / ACT development is paused. Their existing code and saved records are
retained untouched. User landing now chooses dashboard by the server-verified
role: administrator, instructor, or student (SAT).

- Students see private saved SAT scores, sessions, tasks, charts and practice links.
- Instructors see their own classrooms and question-bank status from authenticated APIs.
- Admins see live service readiness and a separate exact-email account manager.

The sidebar and topbar reflect that role. Authorization is enforced by the
corresponding API services, never by menu visibility alone. Production remains
unmodified until an approved release.

## Registered-account directory and role-change history

The admin directory is private and paginated. It indexes only account IDs and
creation timestamps in sixteen CAS-protected shards; names/emails are read from
individual protected account records and are never copied into the index.
Registration and sign-in add accounts idempotently. Existing accounts are
included after they sign in or the administrator performs an exact-email lookup.
This is **not** a complete historical migration: the directory reports
`totalIndexed`, not a verified total of every account in legacy storage.

Each administrator edit stores up to forty recent role/profile change events
with the account record in the same conditional write. These events contain
actor account IDs, timestamps, previous/new roles and changed field names;
they contain no passwords or private SAT data. The public account serializer
strips all admin audit fields. Grant changes still use a separate storage key
and are not a multi-key database transaction. Migrating to transactional
persistent storage and fully searchable indexes is a release-hardening task.

The administration UI now exposes a paginated private directory, exact-email
lookup, and the forty most recent successful profile/role edits for each
selected account. Its visible totals count **indexed** accounts only. An
instructor dashboard also shows real assignment totals, classroom enrollment
counts, and owner-only pending join-request counts from the classroom API.

## Principal administrator protection (isolated dashboard branch)
The original administrator specified in server configuration is the only account
that may approve further administrator accounts or edit another administrator.
Promoted administrators can manage students and instructors, but cannot grant
administrator privileges. If `SAT_ADMIN_ACCOUNT_IDS` contains exactly one ID,
it is treated as the principal. When there are multiple IDs,
`SAT_PRIMARY_ADMIN_ACCOUNT_ID` must be set to one of the configured IDs.
Client-supplied role flags never confer authority.
