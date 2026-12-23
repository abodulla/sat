# SAT Studio Hybrid V2 — Full workflow review status

> **Branch policy:** Historical implementation branches and validation results in this document are evidence only. All current development and pushes must use `dev-compined-workspaces` exclusively; never push or merge into another branch. See [AGENTS.md](../AGENTS.md).

Branch: \`dev-v2-dashboard\` · PR #40 (DRAFT) · SAT only.

## Visual design

All five account roles share the approved Hybrid / Midnight Intelligence
layout, accessible sidebar/topbar, light/dark theme and responsive cards.
The previously rejected numbered multi-page workflow stepper and its extra
student dashboard cards were removed. The focused SAT exam remains separate.

## Student workspace implementation — November 22 review pass

The **student sidebar** keeps all SAT pages in four current groups:
LEARNING, MY PROGRESS, MY CLASSROOM and PERSONAL. The SAT Exam Simulator
resume shortcut is pinned above the scrolling navigation. Groups can be
collapsed; deep links reopen the active group automatically.

The **dedicated exam view** has an independent responsive module progress
indicator: R&W Module 1, R&W Module 2, scheduled break for SAT-length
attempts, Math Module 1 and Math Module 2. Compact formats correctly omit
the break. Existing server timers, timed submission and answer persistence
are unchanged. The question map now reflects the same resolved answer state
as the actual choices and progress counter. Answer choices expose their
selected state to assistive technology; Escape closes the question map.

During an attempt, **Exit to workspace** keeps server-confirmed progress.
**Discard this attempt** is a separate confirmed action. If the latest
edits are not confirmed, the safe-exit action warns rather than silently
dropping them. An explicit discard still abandons the active workspace link.

Review desktop and 390px mobile: confirm the sidebar grouping, every student
screen route, exam progress for both SAT-length and compact formats, question
map and flags, autosave/recovery, safe exit and resume, scheduled break,
Math utilities, submission and results. These are test tasks, **not** claims
of completed live-browser or hosted-environment verification.

## Instructor professional refinement — November 22

**Implemented on `dev-v2-dashboard`; not merged/deployed.**
- Instructor command center has an action-oriented hero, verified KPI cards,
  priority-ranked enrollment and feedback queues, private classroom cards and
  consistent navigation to the existing teaching tools.
- The priority ordering is a pure, test-covered projection of owner-scoped
  classroom records; enrollment requests precede feedback and empty classes.
  It shows no invented student activity, scores or classroom data.
- Instructor sidebar now groups workspace, teaching, insights and scheduling,
  partnerships and account settings. All existing destinations remain.
  A direct assignment studio shortcut opens the existing instructor page.
- Student roster adds per-student question accuracy from actual submissions and
  a submission count (no predicted SAT score or private data from other rooms).
- Instructor assignment list adds search, due-date filters and earliest-deadline
  ordering. The selected classroom summary shows actual enrollments, published
  activities, submissions and feedback still needed.
- Responsive styling is scoped to the instructor role, uses the approved Hybrid
  light/dark theme and preserves the student, parent, center and admin UIs.
- Review gates: TypeScript, source audit, unit and integration tests, production
  build, real Chromium browser acceptance, dark/light and narrow-viewport UX,
  instructor-only permissions and hosted credentials.

## Classroom workspace redesign — November 22

**Student / My Classrooms**
- Hybrid classroom directory with actual approved/pending classes, enrollment-code
  form, searching, status filters, instructor names and role-safe entry actions.
- Each approved student classroom opens an independent learning workspace:
  assignment cards with due dates and personal completion status, announcements,
  class calendar, shared files, private grades/feedback, instructor rubrics,
  attendance and optional nickname-only leaderboard controls.
- Every action still uses the existing instructor-approved membership and
  server-backed quiz/feedback endpoints; no fabricated class, grade or task data.

**Instructor workspace**
- Dashboard teaching control center offers direct actions for owned classrooms,
  enrollment requests, assignments, gradebooks, question bank and calendar.
  The former numbered workflow panel has been replaced by working destinations.
- Classroom directory has a separate instructor creation workflow and class
  metadata. Detailed classroom management now highlights actual pending
  approvals, published activities, student enrollments, submissions and
  missing feedback, with direct section links.
- Instructor operations share horizontal section navigation linking My Students,
  Assignments, Question Bank, Gradebook, Analytics and Sessions & Calendar.
  Owner-only API authorization remains unchanged.

**Acceptance and release gates**
- Browser acceptance selectors have been updated for the new student/instructor
  screens. Validate pending enrollment before approval, full student access
  afterward, quiz recovery, submission review and instructor feedback.
- Review the layout at desktop and 390px width, keyboard tab navigation,
  no unexpected overflow, and light/dark mode before any public release.
- No merge, production deployment, data migration or role-permission change.
  GitHub CI and hosted permission checks must be independently confirmed.

## Actual reviewer workflows

| Audience | Functional screens in this branch | What to try |
| --- | --- | --- |
| Student | Overview, SAT Exams, Practice, Mistake-to-Mastery, Tutor, Agent, Lessons, Vocabulary, Planner, Calendar, Classrooms, My Assignments, Analytics, History, Parent Connections | Finish a question, review mistakes, save task, request a class, start/resume an exam, approve/revoke a parent |
| Instructor | Overview, My Classrooms, My Students, Assignments & Quizzes, Question Bank Builder, Gradebook & Feedback, Class Analytics, Sessions & Calendar, Center Invitations | Create class/assignment, add question, grade a submission, accept/revoke a center invite |
| Parent | Overview, My Children, Child Progress, Study Calendar, Settings | Sign up, request a student link, see only approved aggregate progress, withdraw link |
| Learning center | Overview, Instructors, Center Classrooms, Center Performance, Center Calendar, Settings | Sign up, invite existing instructor, wait for approval, review class-level counts and session dates |
| Administrator | Overview, Manage Accounts, Staff Approvals, Permission Activity, Security Center, Settings | Inspect operational health, review instructor requests, see bounded audit data |

## Review script (nonproduction test accounts only)

1. Create an instructor and obtain administrator approval.
2. Instructor creates a SAT classroom, adds an original question and assigns
   an activity with a due date; creates a class-calendar event.
3. Student requests classroom access; instructor approves. Student opens My
   Assignments, completes a quiz; instructor reviews and adds feedback.
4. Student practices in Reading & Writing and Math, reviews mistakes and
   completes a focused exam, checking save/resume and results.
5. Parent creates a separate account and requests to connect with the student.
   Verify there is NO progress before student approval. Student approves.
   Check score summary, practice counts and the date-only study calendar.
   Student revokes. Verify the next parent response contains NO progress.
6. Center creates a separate account and invites the instructor. Before
   approval the center sees NO classroom details. Instructor approves.
   Center reviews instructor summaries, class counts and scheduled sessions.
   Instructor revokes; verify the next center response contains NO class data.
7. Admin and other roles attempt cross-role API calls and verify access is
   denied. Recheck both narrow and desktop viewports and light/dark mode.

## Consent guarantees in current implementation

- Parent/center accounts are distinct server roles; neither inherits student
  or instructor permissions.
- In-app requests use only the registered email; status alone grants nothing.
- A student's consent is required before a parent receives aggregate progress.
  An instructor's consent is required before a center receives class summaries.
- Role-limited server endpoints recheck approval on each protected response.
- Parents get only test/practice/task aggregates; no raw answers, bookmarks,
  notes or private calendar titles.
- Centers get only class names, staff names, activity totals and events;
  no student rosters, grades, files, invite codes or modification permissions.
- Students/instructors can decline/revoke; requesters can withdraw.
- Account access, consent transitions and linked read endpoints use durable,
  conditional storage where available. Quotas and request throttles apply.

## Still pending before public deployment

- Production-hosted permission checks, live email-provider delivery verification,
  consent retention/audit policy review and provider-level disaster-recovery drills.
- True center-owned classrooms, center sub-admin hierarchies and seat billing.
- Parent/center consent invitation emails are implemented as best-effort
  notifications that never grant access; parent/center conversations,
  push/background notifications, gifts and subscriptions remain unimplemented.
- Private instructor-student messaging is implemented and tested; it is not a
  substitute for parent/center messaging or push delivery.
- Parent/center role workspaces and consent APIs are implemented on this
  branch but have not been deployed. Live AI and email-provider delivery still
  require authorized credentials and real-service verification.
- This remains a functional review build, NOT full completion of all 202
  proposed platform requirements.

Do not merge, deploy, migrate live data, or claim production readiness without
explicit project approval.


## SAT Exam Simulator and student learning integration — November 27

- The server-backed simulator supports 98-question SAT-length attempts (54
  Reading & Writing and 44 Math), four timed modules, adaptive-difficulty
  second-module selection, a scheduled break, server-confirmed answer saves,
  explicit browser recovery, and post-exam answer review. It does not claim
  College Board's proprietary adaptive routing or official scaled scoring.
- The blueprint coverage view now distinguishes Math multiple-choice from
  numeric-entry content. The current bank can fill one complete attempt
  without repeats inside that attempt; questions may repeat across later
  attempts until the bank is expanded.
- Standalone numeric-entry practice now saves graded question-review snapshots
  into the student's practice history so missed numeric responses can appear
  in Mistake-to-Mastery. The notebook labels numeric-entry practice separately,
  and saved numeric reviews can be opened in the SAT Study Tutor and AI Agent.
- Exam results now include separate observed Reading & Writing and Math
  accuracy, plus direct actions to practice a missed skill, add a targeted
  study task, open Mistake-to-Mastery, or ask the SAT Study Tutor.
- The exam catalog now opens a pre-start readiness screen. The timer starts
  only after the learner acknowledges the rules and confirms Begin. On mobile,
  the question map stays in document flow so it cannot cover its own toggle.
  Returning from a completed result now returns to the catalog rather than
  rendering a stale empty exam session.
- The dashboard answer metric is explicitly limited to saved practice sessions;
  it does not claim to include separate classroom assignment records.
- The question records currently have no per-item source/license metadata.
  Confirm authorship or permission and add provenance tracking before any
  external/public release. This is a release gate, not an assumption that
  unverified content is licensed.
- Earlier browser failures exposed stale sidebar selectors and a mobile
  question-map overlay. Both were corrected.
- GitHub Actions run #963 passed both jobs, including TypeScript, source audit,
  unit and integration tests, production builds, exam-bank client verification,
  and Chromium browser acceptance. The browser flow now covers pre-start
  confirmation, 390px active-exam layout, question-map open/close, a complete
  compact four-module exam, calculator, graphing lab, formula reference,
  section results, result-to-planner/practice actions, and the SAT Tutor route.
- No merge, production deployment, or data migration was performed.


## Student Workspace route audit — November 27

- Source-level routing review confirms that every destination in the student
  navigation is connected to a dedicated screen or shared SAT learning panel
  in `WorkspacePageContent`. The exam, practice, question-bank, lessons,
  vocabulary, methodology, mistake review, analytics, score history, planner,
  calendar, saved questions, classrooms, assignments, teachers, messages,
  tutor, agent, notifications, parent connections, graphing lab and settings
  destinations are all represented.
- `mayOpenPage` is the client navigation gate. New automated coverage now
  iterates every student navigation destination and asserts that only the
  student role can open it; the hidden student utilities `add-test` and
  `daily` are checked separately. Server APIs remain the actual security
  boundary and must continue to enforce role and ownership checks.
- Student Notifications now combines active exams, practice mistakes, planner
  tasks, classroom assignments, instructor announcements and unread private
  classroom messages. Read-state is persisted through the student notification
  API. Notifications are loaded when the screen opens; push delivery and
  background notification delivery are not claimed.
- Student Messages is a dedicated private instructor conversation inbox for
  approved classrooms. It is separate from classroom announcements and is
  restricted to the signed-in student and the instructor of that classroom.
- Route presence and source inspection do not constitute full browser
  acceptance. Continue route-by-route desktop/mobile interaction testing,
  empty/error/loading states, cloud persistence and account-isolation checks
  before declaring the Student Workspace complete.

## Stage 1 validation checkpoint — November 27

- Pull request #40 validation run 986 completed successfully on
  `dev-v2-dashboard` at commit `1216421e1be2ebb29693a0e2845a10d9935d914c`.
  Both the standard test job and the isolated Chromium browser-acceptance job
  passed.
- Standard checks passed: TypeScript, source audit, unit tests, production
  build, exam-bank client verification and integration tests.
- Browser acceptance passed against isolated test fixtures. It covered the
  public sign-in / password-reset entry flow, role-specific navigation and
  protected workspaces, classroom enrollment and assignments, answer-save
  retry and reload recovery, the SAT exam lifecycle (including full-length
  98-question flow, numeric-entry Math, scheduled break, compact exam,
  calculator, graphing and formula reference), result handoffs, and a 390px
  mobile navigation / overflow check.
- This closes the Stage 1 route-and-validation checkpoint. The private
  instructor-student messaging implementation and isolated browser/API
  acceptance are now complete on this branch. Broader route-by-route
  empty/error/loading checks and production-hosted permission / recovery tests
  remain open for the overall Student Workspace and release process.
- Changes remain on `dev-v2-dashboard` and PR #40 remains a draft against
  `dev-dashboard`. No merge, production deployment or live-data migration
  was performed.

## Private instructor-student messaging — November 27

- Added one-to-one, private conversations between a student and the approved
  instructor of each classroom. Students can message only their own approved
  classroom instructors; instructors can start or reply to conversations
  with approved members of classrooms they own.
- Messages persist independently from classroom records using atomic updates.
  Each thread is bounded to the latest 200 messages; each message is limited
  to 2,000 characters and send requests are rate-limited.
- Inbox previews show latest messages and unread counts. Opening a thread marks
  incoming messages as read. Student notifications include unread private
  messages and link directly to the Messages screen; notification read state
  is persisted separately.
- API authorization checks signed-in identity, classroom ownership or
  approved membership, and the target student. Students cannot redirect a
  message to another student's thread; instructors cannot read or message
  outside their own classrooms. Same-origin validation protects message sends.
- The instructor inbox refreshes after classroom membership changes and lists
  approved students before a conversation exists, so instructors can initiate
  the first message. Student and instructor threads refresh periodically.
  Both interfaces adapt to narrow mobile layouts.
- API integration tests cover unauthenticated and wrong-role access, pending
  membership denial, cross-classroom and cross-student isolation, empty/overlong
  message rejection, persistence, unread previews, read receipts and both
  message directions.
- Isolated Chromium browser acceptance covers instructor-to-student and
  student-to-instructor delivery, unread notification actions, thread
  persistence after reload, and the student Messages screen at 390px width.
- GitHub Actions run #1029 passed both the standard test job and the isolated
  Chromium browser-acceptance job on commit 9336453058300d97c67ce394c1380b12ba93aafa.
  TypeScript, source audit, unit tests, production build, exam-bank client
  verification and API/browser integration tests all passed.
- No merge, production deployment, or live-data migration was performed.


## Extended workspace and AI acceptance — November 29

- Added browser route acceptance for all 23 visible student destinations,
  including role navigation and a 390px horizontal-overflow check. Existing
  instructor and administrator route sweeps remain in place.
- Added browser acceptance for every parent and learning-center destination,
  verified role-exclusive navigation, and checked both workspaces at 390px.
- Added parent/center consent integration checks for cross-origin request,
  approval and revocation attempts. Rejected requests leave stored consent
  unchanged, and consent responses must carry `Cache-Control: no-store`.
- Replaced an obsolete EST/ACT tutor fixture branch with a SAT-only AI coach
  fixture. The integration journey now starts a three-question lesson, verifies
  answer-key redaction before submission, checks server-side grading and
  follow-up narration, rejects answer replay, verifies the persisted coaching
  report, and confirms coaching does not alter independent SAT workspace data.
- GitHub Actions run #1131 passed both standard and Chromium browser jobs on
  commit `029a54b13fddeca5f8f7a7e5c5b4de043369c740`.
- No merge, deployment, production configuration change or live-data migration
  was performed.


## Email ownership verification — November 29

- New cloud registrations are stored as pending and receive no authenticated
  session until their email address is verified.
- Verification links use random 256-bit tokens, hashed token storage, a 24-hour
  expiry, one-time compare-and-set consumption and IP/address rate limits.
- Resend responses are generic for pending, verified and unknown addresses.
- Existing accounts remain sign-in compatible; pending instructor requests are
  submitted only after email verification and the first successful login.
- Registration, pre-verification login blocking, resend, one-time token reuse
  rejection and post-verification login are covered by the isolated email
  provider integration fixture.
- Chromium acceptance opens a verification link, verifies the email through
  the UI, and signs in to the new account.
- The admin integration panel reports provider configuration without sending a
  test email. Real Resend delivery still requires authorized production
  credentials and a controlled hosted verification.


## Consent invitation delivery — November 29

- A newly created parent-to-student request can send the student a SAT Studio
  sign-in notification. A newly created learning-center-to-instructor request
  can notify the instructor in the same way.
- The email explains that no progress or classroom access is granted until the
  recipient approves inside SAT Studio. It contains no answer, grade, roster or
  private classroom content.
- The API response remains generic and does not include an email-delivery flag.
  Email delivery is best-effort; provider failure never changes consent state.
- Duplicate, declined, revoked or withdrawn requests do not generate duplicate
  invitation messages.
- The isolated email fixture verifies recipient, subject, approval wording and
  that both invitation types use the existing configured email provider.
- GitHub Actions run #1146 passed both standard and Chromium browser jobs on
  commit `ea9b75c76b92d7bfa7125ccaef0520c2461bb153`.
