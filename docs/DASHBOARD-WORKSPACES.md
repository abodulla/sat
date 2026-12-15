# Private SAT Studio dashboard contracts

## Student

On login, the student receives their own **SAT** workspace. Their dashboard reads only their saved score history, target, completed practice, mistake categories and study tasks. An empty account shows empty states, never sample scores. Students can request to join classrooms but cannot create them, approve classmates, publish quizzes or manage accounts.

The question bank passes section, topic, difficulty and skill into practice setup. Search text only narrows the bank. SAT Resources includes the graphing calculator. The separate math tools used in the timed exam remain part of the exam runner.

Profile & Settings includes private JSON export and import, score CSV export and daily account snapshots. JSON exports include available archived results and omit active exam credentials. Imports preserve an existing active exam. Daily restoration requires a preview, typed confirmation and a current revision, and is blocked during an active exam.

## Instructor

The instructor home loads owner-scoped `GET /api/classrooms` and `GET /api/question-bank`, with abortable requests. Only rooms owned by that instructor and their question bank contribute to its metrics. All classrooms, assignments, members and feedback are managed through the instructor classroom UI. The instructor does not see student SAT profile settings or the admin account directory.

## Administrator

The admin home loads `GET /api/admin/overview` and `GET /api/admin/directory?page=0`. The directory is a bounded index, **not a guaranteed count of every historical account**; older accounts may require lookup by exact email. It does not expose passwords, raw question answers, arbitrary personal study workspaces or private student grades.

Admin management is handled by `GET/POST /api/admin/users`. The authorized admin may grant or remove instructor roles and update student/staff profiles. Only the **primary admin** may grant, modify or revoke administrator roles; permission checks are enforced on the server.

## Parent and learning center

An approved parent connection can view the learner's shared SAT progress and study activity. The student separately chooses whether to share classroom assignment summaries. They can revoke either form of access.

A center can review classroom summaries once an instructor accepts the connection. The center can propose a new classroom to that instructor. Management requires separate classroom approval and students see a disclosure when joining. A connection alone cannot transfer an existing classroom. Approved management includes enrollment, scheduling and attendance. Revocation preserves teaching and learner records.

## Authorization and migration

- Public registration offers Student, Parent and Learning center accounts. An Instructor request starts with student access and requires staff approval after email verification. Administrator access requires separate authorization.
- Administrative authorization → server-only primary UUID from `SAT_ADMIN_ACCOUNT_IDS`, or `SAT_PRIMARY_ADMIN_ACCOUNT_ID` when multiple UUIDs are provisioned.
- Promoted admins cannot approve other admins.
- Instructor approval and admin edits produce audit records.
- Historic EST/ACT storage is untouched; the now-retired exam APIs and UI are removed. A later retention policy may address old data in a separate, reviewed migration.
- Private workspaces require an authenticated account. Local development can use the file backend described in [Local development](LOCAL-DEVELOPMENT.md).
- Pages share design components, but not elevated permissions or access to another account's records.

## Current limitations

Provider-backed AI calls, backup restoration, staff identity verification, school privacy/compliance, transactional persistence and payment workflows require additional hosted validation before monetization or broad launch. Passing CI alone is not a production-release signoff.

## SAT exam ownership (new attempts)

- Only signed-in students may start, view or submit SAT practice exams.
- Newly started attempts store a server-only owner ID alongside the hashed exam
  token. The exact student account must match on reads and mutations, including
  autosave, answer recovery, and final submission.
- Pre-upgrade exam sessions without an owner ID are still usable by signed-in
  students holding their original exam token until their existing 24-hour expiry.
  No historical attempts or workspace data are deleted.
- Owner IDs, token hashes and answer keys are excluded from live exam views.

## Consistent instructor submission analytics

The gradebook, CSV export, instructor feedback summary and teacher intelligence
use the same latest-valid submission selection for each approved student and
published assignment. Duplicate or corrupt historical records do not inflate
scores, completion counts, feedback queues or skill analytics. Submission
timestamps are compared as absolute instants, including time zone offsets.
The original stored submissions are preserved for audit and recovery.

## Student classroom grade consistency

The private student results dashboard now uses the same valid, latest
submission selection as the instructor gradebook. This keeps feedback counts
and graded submission totals consistent when old snapshots contain duplicate
grades, removed activities, malformed scores, or timezone-formatted dates.
The endpoint never returns submission IDs or another learner's answers.

## Instructor feedback save and refresh recovery

A write is considered confirmed only when the server returns the exact
submission ID, feedback text, and a valid revision. If that write succeeds but
the following classroom refresh fails, the teacher sees a saved-but-stale
notice and can retry just the read. The edit form is locked until refresh,
preventing an unnecessary duplicate save or a misleading failure message.

## Instructor rubric refresh recovery

Structured rubric grading now confirms the full server-saved score breakdown,
comment and revision separately from the classroom refresh. If the write is
confirmed but the refresh fails, the teacher can retry just the refresh while
the rubric form remains locked to prevent accidental resubmission.

## Restoring the exact previewed cloud snapshot

Restoration now requires both the live workspace revision and the SHA-256
revision of the `date` snapshot explicitly previewed by the student. A
verified but replaced snapshot returns HTTP 412 (not the workspace's 409),
leaves all current data intact, and requires a fresh preview. Missing backup
approval returns 428. This adds recovery consent protection without
changing older backups or changing the private storage retention period.

## Staff request review identity and concurrency

Each new instructor/admin access request has a unique request ID. Both queue
decisions require the role, timestamp and request ID from the reviewed row.
The decision and any associated role change share a conditional account write,
so competing reviews or applicant cancellation cannot produce conflicting
outcomes. Older pending requests are read from their existing records and are
reviewable using their role and timestamp. Direct role management remains
available under the existing administrator permissions.



## Content, navigation and acceptance

The public site explains what learners and staff can do today, including the separate approvals for assignment sharing and center classroom management. The eight public destinations include the searchable `/help` page. The same guides are available from the sidebar, topbar and page search in each role. Workspace shortcuts lead only to destinations available to the signed-in role. Pricing, contact and legal pages require confirmed launch details before publication.

The student planner puts the checklist and next actions first. The mistake notebook comes before supporting skill analysis. A Question Bank practice session starts with the selected section, topic and difficulty. My Teachers groups classrooms using a viewer-scoped identifier, so instructors with matching names are displayed separately without exposing their account IDs.

The browser-enabled isolated integration suite includes a page sweep at desktop and narrow mobile widths in both workspace themes. It also visits the public pages at 320, 360, 820 and 1440 pixels. Run it with Playwright and Chromium available:

```sh
npm run build
SAT_BROWSER_TESTS=1 SAT_TEST_ARTIFACT_DIR="$(mktemp -d)" npm run test:integration
```

The broader acceptance scripts cover completed and resumed exams, private exam assets, classroom work, consent, account recovery and payment fixtures. These fixtures run without real learner accounts. Hosted email delivery, live payment confirmation, production configuration and provider-backed AI need separate validation before launch. Checkout should remain closed until the owner confirms pass prices and benefits and opens it.

Cloud validation used Node.js 24 and Chromium 156. Type checking, the source
audit, all 449 unit tests, local verification and recovery with browser
coverage, the production build, the private exam-bank asset scan, and the
isolated API and Chromium suites passed. The exam checks exercised both the
full 98-question simulation and the compact exam. The Cloud proxy blocked
direct checks of College Board links.
