# Private SAT Studio dashboard contracts

All five roles use the AI interface by default. [Workspace availability](WORKSPACE-AVAILABILITY.md) governs the temporary Dynamic restriction, saved selections, reactivation and validation. Layout changes never grant AI service access.

## Student

On login, the student receives their own **SAT** workspace. Their dashboard reads only their saved score history, target, completed practice, mistake categories and study tasks. An empty account shows empty states, never sample scores. Students can request to join classrooms but cannot create them, approve classmates, publish quizzes or manage accounts.

The question bank passes section, topic, difficulty, skill and the selected question limit into practice setup. Search text only narrows the bank. Study Planner and Study Calendar use the same setup rules. Math and Reading & Writing tasks select the whole section. A domain selects its section and topic. General and custom tasks use mixed practice. Fresh sets still check the learner's history. SAT Resources includes the graphing calculator. The separate math tools used in the timed exam remain part of the exam runner.

Profile & Settings includes private JSON export and import, score CSV export and daily account snapshots. JSON exports include available archived results and omit active exam credentials. Imports preserve an existing active exam. Daily restoration requires a preview, typed confirmation and a current revision, and is blocked during an active exam.

## Instructor

The instructor home loads owner-scoped `GET /api/classrooms`, `GET /api/question-bank` and `GET /api/dashboard/instructor-review` with abortable requests. Only rooms owned by that instructor and their question bank contribute to its metrics. All classrooms, assignments, members and feedback are managed through the instructor classroom UI. The instructor does not see student SAT profile settings or the admin account directory.

## Administrator

The admin home loads `GET /api/admin/overview` and `GET /api/admin/directory?page=0`. The directory is a bounded index, **not a guaranteed count of every historical account**; older accounts may require lookup by exact email. It does not expose passwords, raw question answers, arbitrary personal study workspaces or private student grades.

Admin management is handled by `GET/POST /api/admin/users`. The authorized admin may grant or remove instructor roles and update student/staff profiles. Only the **primary admin** may grant, modify or revoke administrator roles; permission checks are enforced on the server.

Review cards count approvals, catalog items and moderation incidents. The urgent filter covers the entire authorized daily briefing, including high-priority service alerts and overdue duties. The unassigned filter shows only open cases available to claim.

The following measurements remain unavailable in both overview layouts.

| Measurement | Evidence needed |
| --- | --- |
| Unique active users | An approved aggregate report that deduplicates authenticated accounts across the selected UTC period using a defined set of activity events. `/api/admin/analytics` retains daily event totals only, so repeated sign-ins cannot be distinguished. |
| Platform uptime | A time series from an independent availability monitor with a defined interval, coverage and reporting window. `/api/admin/overview` times one storage read. Email and AI observations describe individual attempts. |
| Last successful platform backup | An authenticated, read-only success timestamp from the backup job or storage provider for the current environment. `/api/admin/backups` reports recovery capabilities. Personal workspace snapshots and recovery drills cannot establish platform backup completion. |

## Parent and learning center

Students choose which scores, study activity, assignment summaries, attendance and calendar details to share with each approved parent. They can set expiry dates or withdraw permissions.

Connecting with an instructor does not share records. The instructor must approve reporting for each classroom before the center can see its summaries. The center can propose a new classroom to that instructor. Management requires separate classroom approval and students see a disclosure when joining. A connection alone cannot transfer an existing classroom. Approved management includes enrollment, scheduling and attendance. Revocation preserves teaching and learner records.

## Authorization and migration

- Invitation-only registration offers Student, Parent and Learning center accounts. An Instructor request starts with student access and requires staff approval after email verification. Administrator access requires separate authorization.
- The server recognizes both provisioned administrator IDs and valid stored administrator grants. A saved role label alone grants no authority.
- Only the primary administrator can authorize other administrators. When `SAT_ADMIN_ACCOUNT_IDS` contains multiple IDs, `SAT_PRIMARY_ADMIN_ACCOUNT_ID` must identify one of them for this permission to apply.
- Instructor approval and admin edits produce audit records. Settings sends the signed-in account ID with staff status, submission and cancellation requests. A different active account causes a conflict. Cancellation also checks the role, time and ID of the request the user reviewed.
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

The [workspace review](WORKSPACE-REVIEW.md) lists the 12 public routes and 68 role menu entries. The shared Help page is available from the public site, account screens, sidebar, top bar and page search. Search results and shortcuts use the current role’s destinations. The API authorizes every protected action independently.

The planner puts the checklist before supporting analysis. My Teachers groups classrooms by a student-specific identifier, so instructors with matching names remain separate. Only approved enrollments offer entry.

Question Bank passes the subject, topic, skill and difficulty into practice setup. Its GET response includes `total` for text search and `practiceTotal` for all items matching the other filters. The latter is a count for the setup screen only. Changing any of those filters clears the estimate. The server still selects questions and enforces the existing fresh-question rules.

Use the locked dependencies and the Chromium setup from `.github/workflows/validate.yml`. Test against the production build and write screenshots outside the repository.

```sh
npm run build
npm run verify:exam-bank-client
npm run test:integration
SAT_BROWSER_TESTS=1 SAT_TEST_ARTIFACT_DIR="$(mktemp -d)" npm run test:integration
```

Browser acceptance uses disposable accounts and loopback services. Hosted storage, email delivery, AI responses and payment settlement require separate checks. Keep live checkout closed pending owner approval and merchant verification.
