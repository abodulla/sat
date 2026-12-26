# Phase 5 acceptance

**HOLD for Phase 6.** The family and center changes described below were published in [41cc631](https://github.com/abodulla/sat/commit/41cc631428f46e01a5a4e06a72d0d23a37cb3921) on `dev-compined-workspaces`. [Run 51942313773](https://github.com/abodulla/sat/actions/runs/51942313773) skipped all four jobs. See the [workspace review](WORKSPACE-REVIEW.md) for the subsequent Help changes. Formal approval still requires the reviewed dates for F05 and all four jobs passing on the exact candidate.

F05 requires a reviewed SAT test-date registry. The local tests use synthetic entries confined to disposable storage. See [local delivery and registry format](LOCAL-DEVELOPMENT.md#family-reminders-in-isolated-development). Email, payment and AI providers were isolated fixtures. No deployment, remote workflow, external delivery, purchase or production data change was performed. The closed beta, checkout and community defaults remain in effect.

| Local acceptance | Dynamic | Studio AI |
|---|---:|---:|
| Phase 4 protection | 32/32 | 32/32 |
| Mandatory Beta | 23/23 | 23/23 |
| Family communication | 15/16 | 15/16 |
| Conditional Trials | 3/3 | 3/3 |
| Regression scenarios | 17/17 | 17/17 |

## Validation

Use the locked packages and Playwright 1.56.1 with its matching Chromium. Run from the repository root. Browser tests include the HTTP assertions and use a separate fixture for each command.

```sh
npm run typecheck -- --incremental false
npm run audit:source
npm test
npm audit --omit=dev --audit-level=high
npm run test:local-auth -- --require-browser
npm run build
npm run verify:exam-bank-client
env -u SAT_BROWSER_TESTS npm run test:integration -- --phase-5
SAT_BROWSER_TESTS=1 SAT_TEST_ARTIFACT_DIR="$(mktemp -d)" npm run test:integration -- --phase-5
SAT_BROWSER_TESTS=1 SAT_TEST_ARTIFACT_DIR="$(mktemp -d)" npm run test:integration -- --phase-4
SAT_BROWSER_TESTS=1 SAT_TEST_ARTIFACT_DIR="$(mktemp -d)" npm run test:integration
git diff --check
```

The Phase 5 worker uses `phase5-layout.mjs` on populated screens at 320, 375, 390, 768 and 1366 CSS pixels, with both themes, reduced motion, focus checks and 200% body zoom. The Phase 1D regression uses a separate persistent Chromium profile for actual browser zoom. The public preview additionally checks 1920 pixels.

Weekly center bulletins retain the existing limit of one per classroom audience per UTC week beginning Monday. A cancellation uses a cancelled session ID and class or staff audience within its authorized classroom and placement. Identical retries return the existing notice. Rewording cannot publish a second cancellation. A branch proposal records its requested branch for counting. Actual class placement and settings authority require separate decisions. Planning editors have no implicit reporting, enrollment or grant-management rights.

| Check | Result | Evidence |
|---|---|---|
| Non-incremental typecheck and source audit | PASS | 11 unreferenced-file candidates for manual review. No automatic deletion. |
| Unit suite and production dependency audit | PASS | 817 passed, 0 failed, 0 skipped. Zero reported vulnerabilities. |
| Local authentication | PASS | 53 policy cases, private outbox, invited guardian and learner signup, interrupted setup, offline practice, verification, password reset and invalidation in Chromium. |
| Production build and client asset scan | PASS | 150 JavaScript assets scanned against 1,539 private explanations. |
| Phase 5 API only | PASS | Separate run with the browser flag unset. Includes the parallel credential-change race. |
| Phase 5 Chromium | PASS | Both layouts. 18 populated views per layout × two themes × six viewport and zoom combinations. Includes role-specific onboarding, permission withdrawal, stale-tab isolation and persisted settings. |
| Phase 4 Chromium | PASS | 32 requirements in each layout, including individual deadlines, simultaneous reservations, double-booking and transfer conflicts. Student Assignments retains a readable heading beside or above controls at 200%. |
| Full Chromium integration | PASS | Unfiltered run exited 0. Includes the persistent profile, 1,024 student viewport checks, explicit sibling selection after withdrawal, provider fixtures, plan limits, role isolation, 98-question and compact exams, recovery and the Phase 2–5 suites. |
| Whitespace | PASS | No errors from `git diff --check`. |

The final unfiltered run used the same application build as the focused runs. The only subsequent test change added the explicit sibling selection checks to `scripts/test-platform-pages-browser.mjs`. The local validation snapshot used Node 24.22.3 and Next.js 15.5.29. Its application and test inputs were compared by SHA-256 with the branch worktree. Screenshots were reviewed for room selection, approvals, sponsored seats, branch settings, parent support, notifications, instructor contact, assignments and the zoomed student header. The dedicated branch and family runs use separate accounts and fixtures. The older [checkpoint record](https://github.com/abodulla/sat/blob/61169b4da22048085f3eb7573538e6d93ca73a20/docs/PHASE-5-ACCEPTANCE.md) describes a different candidate.

Additional local Chromium checks in each mode opened the Family SAT guide, checked its practical guidance in both themes at phone, tablet, desktop and 200% zoom, followed its resource link by keyboard, and verified that skipping a weekly conversation persists across reload without publishing a message. These supplemental interactions used the same disposable communication fixture. The permanent prompt-state test is in `test/family-board.test.ts`.

To repeat the supplemental checks with the communication fixture in each workspace, use these steps.

1. As the guardian at 390 px, press Enter on **Family SAT guide**. Check the quiet study time suggestion and the College Board disclaimer. Run `phase5-layout.mjs` with the **Explore the digital SAT** link as the focus target. Press Enter and verify the main heading on `/digital-sat`.
2. As the learner at 320 px, expand **Share with** by keyboard. Save the guardian’s message list, press Enter on **Skip this week** and check the prompt disappears. Verify `promptChosen` is true and the messages are unchanged. Reload and expand sharing. **Celebrate an achievement** remains available and the skip button stays absent.

### Failures resolved during validation

- Accessible role selectors distinguish the two booking comboboxes from their option text. Replaying the captured link request tests the same requirements that the user selected. Booking changes now refresh the center schedule.
- The application binds a browser tab to its mounted identity. A stale owner gets HTTP 401 and an expired session screen. A separate stale account-ID check gets HTTP 409. The tests verify both and check that no child data remains.
- The administrator’s sandboxed role preview now receives native radio focus before its label is clicked in the test. The assertion still checks the selected control and the associated workspace heading. The sandbox stays empty of permissions.
- The My Teachers header overflowed at 200% in Studio AI. The responsive classroom header now also covers My Teachers and Parent Connections. Active exams are excluded.
- The older parent regression expected automatic sibling selection after consent withdrawal. It now checks an empty selector and cleared report before explicitly choosing the remaining learner. The original reload and withdrawal assertions still run.


## Evidence guide

Tests use disposable accounts, loopback services and isolated providers. A browser pass requires a state change or a behavioral assertion. Shared API assertions supplement the UI checks. Registration and public sharing run outside the workspace. Both columns reference that common evidence. A count excludes blocked, incomplete and unexecuted rows. **Coverage limit.** The scores count the behaviors listed below. The full combination of every viewport, theme, keyboard, zoom, motion, failure, concurrency, connectivity and AI state for every individual operation was **NOT RUN**. The suite samples these conditions across the workflows.

Test names are relative to `scripts/`. The Phase 4 rows use `test-phase-4.mjs` for testPhase4 and browserChecks, `phase4-teaching.mjs` for teaching, `phase4-overview.mjs` for overview, `phase4-family.mjs` for attendance, enrollment, operations and familyViews, and `phase4-scheduling.mjs` for reservations, assessment, makeup, coverage and memberships. The separate race is in `phase4-makeup.mjs`. The file references below identify this batch’s affected files. V also marks existing regression scenarios rerun through the shared runner.

| Ref | Files |
|---|---|
| F | `features/parent/ParentWorkspace.tsx`, `features/connections/useConsentLinks.ts`, `lib/domain/consent-links.ts`, `lib/server/consent-links.ts`, `scripts/phase5-family.mjs`, `scripts/phase5-layout.mjs`, `scripts/test-platform-pages-browser.mjs` |
| B | `app/api/family-board/route.ts`, `features/parent/FamilyBoard.tsx`, `features/parent/FamilyBoard.module.css`, `lib/domain/family-board.ts`, `lib/server/reviewed-sat-dates.ts`, `lib/server/local-family-delivery.ts`, `test/local-family-delivery.test.ts`, `scripts/phase5-communication.mjs`, `docs/LOCAL-DEVELOPMENT.md`, `scripts/phase5-layout.mjs`, `features/dynamic/dynamic-shell.css`, `features/studio/student-ui.css` |
| M | `app/api/family-meetings/route.ts`, `features/parent/FamilyMeetings.tsx`, `scripts/phase5-communication.mjs`, `scripts/phase5-layout.mjs` |
| C | `app/api/center/classrooms/route.ts`, `features/center/CenterAlerts.tsx`, `features/center/CenterWorkspace.tsx`, `features/center/CenterManagedClassrooms.tsx`, `features/center/InstructorClassroomProposals.tsx`, `features/classrooms/LessonDesk.tsx`, `lib/server/lesson-desk.ts`, `lib/server/center-management.ts`, `lib/domain/center-management.ts`, `scripts/phase5-center.mjs`, `scripts/phase5-layout.mjs` |
| D | `features/center/BranchPreferences.tsx`, `features/dashboard/RoleSettings.tsx`, `lib/domain/room-reservations.ts`, `lib/server/branch-settings.ts`, `lib/server/center-updates.ts`, `scripts/phase5-center.mjs`, `scripts/phase5-layout.mjs` |
| N | `features/center/CenterNotices.tsx`, `lib/academy.ts`, `lib/classrooms.ts`, `lib/domain/lesson-actions.ts`, `lib/domain/center-management.ts`, `lib/server/center-management.ts`, `lib/server/center-updates.ts`, `scripts/phase5-center.mjs`, `scripts/phase5-layout.mjs` |
| R | `features/center/RoomCalendar.tsx`, `features/center/CenterWorkspace.tsx`, `scripts/phase5-booking.mjs`, `scripts/phase5-layout.mjs` |
| S | `scripts/phase5-seats.mjs`, `scripts/phase5-booking.mjs`, `scripts/phase5-layout.mjs` |
| P | `features/marketing/FamilySharing.module.css`, `features/marketing/FamilySharing.tsx`, `scripts/phase5-preview.mjs` |
| V | `scripts/test-integration.mjs`, `scripts/test-phase-5.mjs`, `scripts/test-phase-1c.mjs`, `scripts/test-platform-pages-browser.mjs` |

## Reporting rules

A reporting grant is separate from a center connection. Count each enrolled learner and assignment once using the latest valid submission. Count attendance once per learner and date using the latest mark. An unmarked date contributes no absence. Submission counts record work received even when marks are withheld. For performance, use only acknowledged enrollment, released assignments and eligible recipients. Exclude excusals. A missing, incomplete or ungraded result contributes to the ungraded count and gives no points to either side of the fraction. Zero earns zero points and contributes the full possible points.

The local minimum is **three distinct graded learners per classroom**. This conservative choice needs owner confirmation. Suppress smaller classrooms before combining them so subtracting two branch totals cannot recover a hidden result. Sum earned points and possible points across visible classrooms. Round 100 times earned divided by possible to the nearest integer only after summing. CSV rows use the same classroom totals as the dashboard. A blank performance field indicates suppression, never a score of zero.

## Phase 4 protection

| ID | Behavior and local evidence | Files | Test | Dynamic | Studio AI | Blocker |
|---|---|---|---|---|---|---|
| S14 | Classroom work shows the assigned form, deadline, recovered answers and held review. | V | teaching · resume the timed quiz, submit twice across allowed rounds, then check the retry limit. testPhase4 · replay submission and verify one record. | PASS | PASS | — |
| I02 | Teaching queue and gradebook share learner deadlines, saved drafts, excusals and latest valid results. | V | overview · backdate the class by three hours, extend one learner to tomorrow, add an overdue recipient, filter overdue and late rows. teaching-overview.test.ts · edited deadlines and history. | PASS | PASS | — |
| I08 | Deduplicate groups and individuals. Limit extensions to enrolled recipients. | V | teaching · preview two unique recipients and publish. testPhase4 · overlap groups and an individual and reject an extension for an excluded learner. | PASS | PASS | — |
| I09 | Timed quizzes retain the assigned form, extra minutes and server start time. | V | teaching · interrupt autosave, reopen a 15-minute attempt, compare answers and start, retry once and withhold review. | PASS | PASS | — |
| I10 | Live lessons include a meeting link, shared material, poll and Geometry Lab. | V | teaching · schedule, join link, file, poll and cancel. browserChecks · select all eight shapes and end presentation. | PASS | PASS | — |
| I11 | Instructor corrections retain the private note and require a reason. | V | teaching · mark present, reject an unexplained change, correct to late and reopen. Check learner response for note leakage. | PASS | PASS | — |
| I12 | Class notices, pinned materials and guardian messages have distinct audiences. | V | teaching · toggle the pin, check immediate and scheduled posts, and send a family-only update. consent-summaries.test.ts · reject misleading notice titles. | PASS | PASS | — |
| I13 | Keep private drafts and notes separate from released feedback and the family summary. | V | teaching · withhold, preview, save a note, release review and feedback, then inspect the learner response. | PASS | PASS | — |
| I14 | Filter and export gradebook states. Preserve zero scores and revision history. | V | teaching · revise a key, adjust to zero, set missing, excused and incomplete, then read filtered CSV. overview · late and overdue drill-down. | PASS | PASS | — |
| T02 | Preview the delivery and published activity without creating an attempt. | V | teaching · inspect the delivery preview and student preview, verify pending work. browserChecks · classroom preview. | PASS | PASS | — |
| T04 | Use different matched forms while preserving each recipient’s allocation. | V | teaching · inspect four distinct preview items and different form IDs. operations · move a learner and compare assigned form. | PASS | PASS | — |
| T05 | Exit tickets have one attempt and a visible completion total. | V | teaching · publish a one-question ticket, submit once, and check one submitted, zero missing and no retry. testPhase4 · reject a repeat attempt. | PASS | PASS | — |
| T07 | Reusable feedback retains user text and removes known identifiers. | V | teaching · save templates in two languages, inspect redaction, preview the private draft and release. | PASS | PASS | — |
| T11 | Substitute teaching is limited to a specific lesson, file and time window. | V | coverage · open the handoff, mark attendance, then verify access expires. testPhase4 · reject stale file and register requests. | PASS | PASS | — |
| T12 | Workload warnings use effective deadlines and exclude excused work. | V | teaching · preview overlapping and non-overlapping deadlines and check that only aggregate information appears. | PASS | PASS | — |
| P06 | Guardian views show effective deadlines and withhold scores and summaries until release. | V F | familyViews · filter, compare the extended due time, inspect released zero and withdraw permission. testPhase4 · check hidden scores before release. | PASS | PASS | — |
| P07 | Only authorized calendar notices and attendance updates reach the family. | V F | familyViews and operations · verify correction, calendar, time change, cancellation and permission withdrawal. | PASS | PASS | — |
| C02 | Overview totals follow the selected branch, scope and classroom. | V C | operations · compare branch and duty filters, visible membership totals and unmarked count. | PASS | PASS | — |
| C03 | Branch-specific rooms support separate reservations and an online session. | V R | operations and reservations · isolate branches, reserve, reject collisions and cancel. testPhase4 · book two venues at the same time. | PASS | PASS | — |
| C07 | Roster import, active offers and waiting lists respect capacity and consent. | V C | enrollment · join with disclosure, race the final seat, classify imports and accept an offer. center-management.test.ts · capacity protection. | PASS | PASS | — |
| C08 | Group transfers preserve work, deadlines and form assignments. | V C | operations · create a group, review impact, move, reload and compare records. testPhase4 · replay the prior submission. | PASS | PASS | — |
| C09 | Reject scheduling conflicts. Keep instructor and family calendars in sync. | V C | operations · schedule, test overlap, reschedule, cancel and check notices. browserChecks · download the calendar. | PASS | PASS | — |
| C10 | Corrections use the selected learner and date. Delegated access ends on withdrawal. | V C | attendance · correct a mark, reload, accept attendance-only duties, revoke and deny a stale write. | PASS | PASS | — |
| C13 | Common assessments require separate approvals and participation. | V C | assessment · propose, approve independently, participate and allocate seats. testPhase4 · reject duplicate approval and early release. | PASS | PASS | — |
| L01 | Substitute availability includes subject, branch, interval and attendance scope. | V C | coverage · submit availability, filter eligible instructors and assign the lesson. | PASS | PASS | — |
| L02 | Temporary handoff limits materials and register access to the approved interval. | V C | coverage · open the shared file and register, advance the fixture clock and confirm expiry. | PASS | PASS | — |
| L03 | Check absence, enrollment, credit, seats and commitments at offer and acceptance. | V C | makeup · reject a conflicting offer and stale acceptance in Chromium, clear each conflict, refresh, then accept. makeupRace · conflict before offer and after offer, cancellation, accommodated exam, alternative, concurrent last seat, replay and preserved records. | PASS | PASS | — |
| L04 | Reservation confirmation carries all search requirements into each conditional write. | V R | reservations · combine filters, change equipment, access, capacity and branch, race a booking and explicitly choose an alternative. phase4-scheduling.test.ts · final-write validation. | PASS | PASS | — |
| L05 | Suggestions distinguish observed evidence from missing information and require instructor review. | V C | memberships · propose placement, confirm membership stays unchanged until approval and reload. | PASS | PASS | — |
| L06 | Group switches compare preferred starts at the time control’s minute precision. | V C | memberships · request, resolve and verify the selected group. testPhase4 · retain previous submissions. | PASS | PASS | — |
| L07 | Seat allocation respects accessibility, available capacity and existing allocations. | V C | assessment and browserChecks · inspect seating and reload. testPhase4 · reject duplicate allocation and check extended timing. | PASS | PASS | — |
| L08 | The same assessment and form appear across participating branches in local time. | V C | assessment · compare Cairo and New York times and form references. testPhase4 · exclude the other class roster. | PASS | PASS | — |

## Mandatory Beta

| ID | Behavior and local evidence | Files | Test | Dynamic | Studio AI | Blocker |
|---|---|---|---|---|---|---|
| P47 | **Center invitations.** Approve a center, check no automatic classroom access, withdraw and retry an obsolete decision. | F | phase5-family.mjs · verifyFamily | PASS | PASS | — |
| P33 | **Parent connections.** Two guardians and two learners. Change each of five grants. Recheck after delayed sibling lookup and during export. | F | phase5-family.mjs · verifyFamily | PASS | PASS | — |
| F09 | **Independent permissions.** Two guardians and two learners. Change each of five grants. Recheck after delayed sibling lookup and during export. | F | phase5-family.mjs · verifyFamily | PASS | PASS | — |
| P49 | **Parent overview.** Switch between siblings during loading and export. Reconnect after offline access and sign in again. Clear the selected report on withdrawal and require an explicit sibling choice. | F | phase5-family.mjs · verifyFamily + test-platform-pages-browser.mjs · checkRole | PASS | PASS | — |
| P50 | **My Children.** Request a new relationship and verify pending, attendance-only approval, stale account and withdrawal states. | F | phase5-family.mjs · verifyFamily | PASS | PASS | — |
| P51 | **Child progress.** Read a 1,250-point record, check its CSV, interrupt an export and change learner. No private notes. | F | phase5-family.mjs · verifyFamily | PASS | PASS | — |
| P52 | **Study calendar.** Show shared deadlines. Revoke calendar access during booking. Keep other scopes independent. | F M | phase5-family.mjs · verifyFamily + phase5-communication.mjs · verifyCommunication + phase4-family.mjs · familyViews | PASS | PASS | — |
| P53 | **Assignment overview.** Hide and restore separately shared assignments. Check personal extensions, overdue work, excusal and released feedback. | F | phase5-family.mjs · verifyFamily + phase4-overview.mjs · overview | PASS | PASS | — |
| P54 | **Notifications.** Keep updates specific to the selected learner. Replay delivery after interruption and withdrawal. | F B | phase5-family.mjs · verifyFamily + phase5-communication.mjs · verifyCommunication + ../test/local-family-delivery.test.ts | PASS | PASS | — |
| PA-ATT | **Attendance and activity.** Compare recorded attendance with an unmarked learner. Check corrections and independent withdrawal. | F | phase5-family.mjs · verifyFamily + phase4-family.mjs · attendance | PASS | PASS | — |
| PA-SUP | **Family support.** Open a support case, guard duplicates, see pass status and confirm a meeting without disclosing another child’s information. | F M | phase5-family.mjs · verifyFamily + phase5-communication.mjs · verifyCommunication | PASS | PASS | — |
| LC-BRANCH | **Branches and staff.** Switch branches, compare pending counts, check placement and expired duties. | C D | phase5-center.mjs · verifyCenter + phase4-family.mjs · operations | PASS | PASS | — |
| LC-ROOM | **Rooms and resources.** Use the selected session payload after room replacement, lost equipment, step-free access, site or capacity changes, a conflicting interval and a simultaneous claim. Reload, check class and center calendars, cancel and check removal. | R | phase5-booking.mjs · verifyBooking + phase4-scheduling.mjs · reservations | PASS | PASS | — |
| P57 | **Center overview.** Select North and West, compare pending and empty states, check mismatched accounts, withdrawal and conflict visibility. | C | phase5-center.mjs · verifyCenter | PASS | PASS | — |
| P58 | **Instructors.** Check connected instructor roles and separate classroom duties. Deny access before acceptance and after revocation. | C D | phase5-center.mjs · verifyCenter + test-institution.mjs · testInstitution | PASS | PASS | — |
| P59 | **Students and relationships.** Race for the final place, retain the waiting request, enforce sponsored seat capacity, confirm study access and release. | S | phase5-seats.mjs · verifySeats + test-institution.mjs · testInstitution + phase4-family.mjs · enrollment | PASS | PASS | — |
| P60 | **Center classrooms.** Require management and enrollment disclosure. Manage schedules, rosters and attendance only in the approved class. | C R | phase5-center.mjs · verifyCenter + phase4-family.mjs · operations | PASS | PASS | — |
| P61 | **Center performance.** Release 0/1, correct to 1/1 and check 0% to 33% for three graded learners. Repeat and reverse, retake, exclude ungraded work, suppress two learners, check attendance, branch totals, CSV equality and revoked export. | C | phase5-center.mjs · verifyCenter | PASS | PASS | — |
| P62 | **Center calendar.** Use the selected session payload after room replacement, lost equipment, step-free access, site or capacity changes, a conflicting interval and a simultaneous claim. Reload, check class and center calendars, cancel and check removal. | R | phase5-booking.mjs · verifyBooking + phase4-scheduling.mjs · reservations | PASS | PASS | — |
| P63 | **Reports.** Release 0/1, correct to 1/1 and check 0% to 33% for three graded learners. Repeat and reverse, retake, exclude ungraded work, suppress two learners, check attendance, branch totals, CSV equality and revoked export. | C | phase5-center.mjs · verifyCenter | PASS | PASS | — |
| P64 | **Notifications.** Check pending invitations, approval indicators, scheduling alerts and class versus staff updates after duty changes. | C N | phase5-center.mjs · verifyCenter + phase5-roles.mjs · verifyRoleStarts | PASS | PASS | — |
| P65 | **Settings.** Invite an editor for one branch. Require independent acceptance. Check racing edits, expiry, revocation, stale saves and forbidden escalation. | D | phase5-center.mjs · verifyCenter | PASS | PASS | — |
| P70 | **Center administration.** Separate center review, staff verification and primary-admin allocation. Keep learner identifiers out of the admin seat view. | C S | phase5-seats.mjs · verifySeats + phase5-center.mjs · verifyCenter + test-center-integration.mjs · testCenterIntegration | PASS | PASS | — |

## Family communication

| ID | Behavior and local evidence | Files | Test | Dynamic | Studio AI | Blocker |
|---|---|---|---|---|---|---|
| T09 | **Office hours.** Offer office hours, compete for a time, queue and confirm after cancellation. Check stale updates. | M | phase5-communication.mjs · verifyCommunication | PASS | PASS | — |
| T10 | **Guardian meetings.** Book and move a guardian appointment, download a private reminder, cancel and withdraw consent. | M | phase5-communication.mjs · verifyCommunication + test-meeting-integration.mjs · testMeetings | PASS | PASS | — |
| P08 | **Instructor contact.** Preview, confirm, retry and reopen an instructor message. Change child and withdraw calendar access. | F | phase5-family.mjs · verifyFamily | PASS | PASS | — |
| P09 | **Family updates.** Save local weekly time, quiet hours and urgency. Check deterministic scheduling, duplicate dispatch, retry and authorization. | B | phase5-communication.mjs · verifyCommunication + ../test/local-family-delivery.test.ts | PASS | PASS | — |
| P10 | **Practical guidance.** Read SAT guidance and review an example before choosing whether to send an instructor message. | B F | phase5-communication.mjs · verifyCommunication + phase5-family.mjs · verifyFamily + supplemental guide checks above | PASS | PASS | — |
| F01 | **Family SAT guide.** Read SAT guidance and review an example before choosing whether to send an instructor message. | B F | phase5-communication.mjs · verifyCommunication + phase5-family.mjs · verifyFamily + supplemental guide checks above | PASS | PASS | — |
| F02 | **Conversation starter.** Choose or skip a prompt. Preview a celebration, confirm its recipient and withdraw activity access. | B | phase5-communication.mjs · verifyCommunication + supplemental guide checks above | PASS | PASS | — |
| F03 | **Celebrate an achievement.** Choose or skip a prompt. Preview a celebration, confirm its recipient and withdraw activity access. | B | phase5-communication.mjs · verifyCommunication | PASS | PASS | — |
| F04 | **Low-bandwidth summaries.** Read only the authorized text summary. Disconnect, recover and recheck withdrawal without reusing a stale summary. | B | phase5-communication.mjs · verifyCommunication | PASS | PASS | — |
| F05 | **Verified exam reminders.** Validate synthetic registry entries, local test day, opt-in, correction, withdrawn dates, reissue and stale revisions. | B | phase5-communication.mjs · verifyCommunication + ../test/local-family-delivery.test.ts | BLOCKED | BLOCKED | Local synthetic cases passed. No approved SAT dates supplied. |
| F06 | **Exam-day checklist.** Update shared checklist items from both accounts. Verify persisted state and conflicting revisions. | B | phase5-communication.mjs · verifyCommunication | PASS | PASS | — |
| F07 | **Meeting preparation.** Limit an agenda to booked participants. Propose an owner and deadline, accept and complete follow-up, then cancel. | M | phase5-communication.mjs · verifyCommunication | PASS | PASS | — |
| F08 | **Meeting follow-up.** Limit an agenda to booked participants. Propose an owner and deadline, accept and complete follow-up, then cancel. | M | phase5-communication.mjs · verifyCommunication | PASS | PASS | — |
| C11 | **Targeted notices.** Deduplicate by classroom grant, audience and cancelled event. Race identical requests, retry with changed punctuation, send identical text for distinct events and revoke a duty during publication. | N | phase5-center.mjs · verifyCenter | PASS | PASS | — |
| L09 | **Weekly center bulletin.** Preview weekly publication, repeat it, reject a conflicting bulletin and check the authorized recipient. | N | phase5-center.mjs · verifyCenter | PASS | PASS | — |
| L10 | **Family orientation.** Save orientation and reopen it. Remove enrollment, reject obsolete writes and check a fresh checklist after rejoining. | R N | phase5-booking.mjs · verifyBooking + phase5-center.mjs · verifyCenter | PASS | PASS | — |

## Conditional Trials

| ID | Behavior and local evidence | Files | Test | Dynamic | Studio AI | Blocker |
|---|---|---|---|---|---|---|
| L04 | **Room filters.** Use the selected session payload after room replacement, lost equipment, step-free access, site or capacity changes, a conflicting interval and a simultaneous claim. Reload, check class and center calendars, cancel and check removal. | R | phase5-booking.mjs · verifyBooking + phase4-scheduling.mjs · reservations | PASS | PASS | — |
| P05 | **Public families.** Use the public anchor, predict and change five scopes for two fictional guardians. Check revocation, reload, keyboard focus, offline use and zero writes at six widths in light and dark. | P | phase5-preview.mjs · verifyPreview | PASS | PASS | — |
| U08 | **Family preview.** Use the public anchor, predict and change five scopes for two fictional guardians. Check revocation, reload, keyboard focus, offline use and zero writes at six widths in light and dark. | P | phase5-preview.mjs · verifyPreview | PASS | PASS | — |

## Regression scenarios

| ID | Behavior and local evidence | Files | Test | Dynamic | Studio AI | Blocker |
|---|---|---|---|---|---|---|
| 01 | Student registration and first workspace. Invited signup and first task. | V | test-local-auth.mjs · run, test-onboarding-browser.mjs · verifyRoleOnboarding | PASS | PASS | — |
| 02 | Instructor onboarding. Denied before approval, then teaching setup. | V | test-onboarding-browser.mjs · verifyRoleOnboarding, phase5-roles.mjs · verifyRoleStarts | PASS | PASS | — |
| 03 | Parent consent. Per-child sharing and revocation. Clear the selected report on withdrawal and require an explicit sibling choice. | F | phase5-family.mjs · verifyFamily + test-platform-pages-browser.mjs · checkRole | PASS | PASS | — |
| 04 | Center onboarding. Review and organization details. | V | test-onboarding-browser.mjs · verifyRoleOnboarding, phase5-roles.mjs · verifyRoleStarts | PASS | PASS | — |
| 05 | Restricted administrator provisioning. Public administrator signup denied. | V | test-integration.mjs · runCore, test-phase-5.mjs · verifyAccountSettings, phase5-roles.mjs · verifyRoleStarts | PASS | PASS | — |
| 06 | Verification and recovery. Private outbox, verification and reset. | V | test-local-auth.mjs · run, test-phase-1d-closure.mjs, test-phase-5.mjs · verifyAccountSettings | PASS | PASS | — |
| 07 | Expired sessions. Expired workspace request denied. | V | test-phase-5.mjs · verifyAccountSettings | PASS | PASS | — |
| 08 | Interrupted setup. Interrupted onboarding and reload. | V | test-local-auth.mjs · run, test-onboarding-browser.mjs · verifyRoleOnboarding | PASS | PASS | — |
| 09 | Duplicate submissions. Duplicate setup and invitation. | V | phase5-roles.mjs · verifyRoleStarts, test-onboarding-browser.mjs · verifyRoleOnboarding | PASS | PASS | — |
| 10 | Workspace switching. Retained study data. | V | test-phase-1d-closure.mjs · practice, test-phase-5.mjs · verifyAccountSettings | PASS | PASS | — |
| 11 | Saved preferences. New session and saved preferences. | V | test-phase-5.mjs · verifyAccountSettings, phase5-roles.mjs · verifyRoleStarts | PASS | PASS | — |
| 12 | Light and dark themes. Theme and viewport sweep. | V | test-phase-1d.mjs · testPhase1D, test-student-workspaces-browser.mjs · visitStudentWorkspacePages | PASS | PASS | — |
| 13 | Plan enforcement. Allowance and blocked writes. | V | test-commercial-browser.mjs · verifyExhaustedPlanner, verifyManualPlanning | PASS | PASS | — |
| 14 | Role isolation. Disallowed role changes. | V | test-phase-1a.mjs · testPhase1A, test-phase-1d.mjs · testPhase1D, test-phase-5.mjs · verifyAccountSettings | PASS | PASS | — |
| 15 | Branch isolation. Scoped duties and expired grants. | C D | phase5-center.mjs · verifyCenter + test-center-integration.mjs · testCenterIntegration | PASS | PASS | — |
| 16 | Onboarding persistence. Reload completed setup. | V | test-onboarding-browser.mjs · verifyRoleOnboarding | PASS | PASS | — |
| 17 | AI authorization. Score withdrawal and sibling isolation. | V | test-phase-1b.mjs · testCombinedPhase, test-browser-acceptance.mjs | PASS | PASS | — |
