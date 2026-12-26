# Phase 5 acceptance

Work is local on `dev-compined-workspaces`, based on `76860f4dcd3206fb7bac4dca65a8fc9422428f21`. The owner supplied 23 Beta requirements, 16 communication requirements, three conditional Trials and 17 regression scenarios. These are separate checklists. A regression result does not establish acceptance for another row.

The [GitHub validation run](https://github.com/abodulla/sat/actions/runs/51852666324) passed quick, security and test. Browser acceptance failed on Student Assignments at 200% zoom with reduced motion. No remote job covers the local changes. Formal approval remains pending. Work used isolated records and loopback services. No deployment, live delivery or Phase 6 work was authorized.

## How to read this record

Tests below are in `scripts/` unless a path is shown. A result of NOT RUN can include partial evidence when the full end-to-end case was not exercised. Public tests run outside either signed-in layout. The two result columns for a public Trial refer to the same public route check.

## Reporting rules

A reporting grant is separate from a center connection. Count each enrolled learner and assignment once using the latest valid submission. Count attendance once per learner and date using the latest mark. An unmarked date contributes no absence. Submission counts record work received even when marks are withheld. For performance, use only acknowledged enrollment, released assignments and eligible recipients. Exclude excusals. A missing, incomplete or ungraded result contributes to the ungraded count and gives no points to either side of the fraction. Zero earns zero points and contributes the full possible points.

The local minimum is **three distinct graded learners per classroom**. This conservative choice needs owner confirmation. Suppress smaller classrooms before combining them so subtracting two branch totals cannot recover a hidden result. Sum earned points and possible points across visible classrooms. Round 100 times earned divided by possible to the nearest integer only after summing. CSV rows use the same classroom totals as the dashboard. A blank performance field indicates suppression, never a score of zero.

## Mandatory Beta

| ID | Feature | Implemented behavior | Changes made | Dynamic | Studio AI | Test file and case | Supporting evidence or target | Remaining blocker |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P47 | Center invitations | Instructor decides each connection separately | Added stale decision coverage | PASS | PASS | phase5-family.mjs · verifyFamily | Decline, withdraw and retry | — |
| P33 | Parent connections | Learner controls each guardian | Added revocation and export race checks | PASS | PASS | phase5-family.mjs · verifyFamily | Revoke one score grant | — |
| F09 | Independent permissions | Five per-learner categories | Added guardian previews and paired fixtures | PASS | PASS | phase5-family.mjs · verifyFamily | Two learners, two guardians and paused export | — |
| P49 | Parent overview | Select one child and clear stale details | Scoped family cards to selection | NOT RUN | NOT RUN | phase5-family.mjs · verifyFamily | Switch learners and reload | Complete slow-request state matrix |
| P50 | My Children | Invitation status and permissions | Expanded scope visibility | NOT RUN | NOT RUN | phase5-family.mjs · verifyFamily | Different sibling grants | Full invitation and partial withdrawal journey |
| P51 | Child progress | Authorized score history and CSV | Added date and total without notes | PASS | PASS | phase5-family.mjs · verifyFamily | Score export and revoked grant | — |
| P52 | Study calendar | Shared schedule follows consent | Added calendar-specific states | NOT RUN | NOT RUN | phase4-family.mjs · familyViews | Class dates, updates and cancellations | Booking and permission race |
| P53 | Assignment overview | Separate grant and effective deadlines | Retained per-learner release checks | PASS | PASS | phase4-overview.mjs · overview | Extension, late submission and excusal | — |
| P54 | Notifications | Per-child delivery preferences | Added scheduled local records | NOT RUN | NOT RUN | phase5-communication.mjs · verifyCommunication | Weekly dispatch and permission check | Verify unattended delivery and retries |
| PA-ATT | Attendance and activity | Only recorded marks count | Added sharing previews and unmarked explanation | PASS | PASS | phase5-family.mjs · verifyFamily | Five independent withdrawals | — |
| PA-SUP | Family support | Disputes, meetings and pass status | Added relationship cases and gift status | NOT RUN | NOT RUN | phase5-family.mjs · verifyFamily | Duplicate case and stale contact | End-to-end pass reminders and support |
| LC-BRANCH | Branches and staff | Placement and time-limited duties | Rechecked report scope and placement | NOT RUN | NOT RUN | test-phase-1c.mjs · testPermissions | Duty expiry and delayed export | Active AI and export races across branches |
| LC-ROOM | Rooms and resources | Scheduling grants govern room use | Linked filters and confirmation guards | NOT RUN | NOT RUN | test-venues.mjs · testVenues | Lost accessibility, equipment and contested room | Both linked booking journeys |
| P57 | Center overview | Branch, enrollment and capacity | Added filtered totals | NOT RUN | NOT RUN | phase5-center.mjs · verifyCenter | Branch placement and reporting | Pending approvals and conflict states |
| P58 | Instructors | Scoped duties need separate approval | Retained expiry and branch checks | NOT RUN | NOT RUN | test-phase-1c.mjs · testPermissions | Temporary access and revocation | Both instructor management journeys |
| P59 | Students and relationships | Enrollment, offers and waiting lists | Kept final seat conditional writes | NOT RUN | NOT RUN | test-phase-4.mjs · testPhase4 | Last seat race and retained waiting request | Sponsored seat UI and retries |
| P60 | Center classrooms | Separate management per class | Checked branch and resource requirements | NOT RUN | NOT RUN | test-center-integration.mjs · testCenterIntegration | Approval, enrollment and revocation | Verify denied edits after withdrawal |
| P61 | Center performance | Combined released marks | Added shared gradebook aggregation and privacy minimum | PASS | PASS | phase5-center.mjs · verifyCenter | Correct, retry, reverse, retake, reload and filter | — |
| P62 | Center calendar | Bookings require suitable free rooms | Linked requirements and instructor serialization | NOT RUN | NOT RUN | phase4-scheduling.mjs · reservations and phase5-booking.mjs · verifyBooking | Stale search and competing reservation | Linked reservation UI and reload |
| P63 | Reports | Attendance and performance use shared totals | Added filtered CSV and late authorization check | PASS | PASS | phase5-center.mjs · verifyCenter | Compare downloaded CSV and paused export | — |
| P64 | Notifications | Authorized notices only | Added scoped delivery | NOT RUN | NOT RUN | phase5-center.mjs · verifyCenter | Notice audiences and withdrawal | Invitation, conflict and approval delivery |
| P65 | Settings | Branch-specific display preferences | Added versioned horizon | NOT RUN | NOT RUN | phase5-center.mjs · verifyCenter | Persist branch and deny stale edit | Delegated editing and account switching |
| P70 | Center administration | Independent reviews and duties | Kept institutional approval separate | NOT RUN | NOT RUN | test-center-integration.mjs · testCenterIntegration | Institution and classroom approval | Named staff and branch verification |

## Family communication

| ID | Feature | Implemented behavior | Changes made | Dynamic | Studio AI | Test file and case | Supporting evidence or target | Remaining blocker |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| T09 | Office hours | Appointments and waiting list | Added learner queue and confirmation | NOT RUN | NOT RUN | phase5-communication.mjs · verifyCommunication | Competing appointments and cancellation | Full waiting-list browser journey |
| T10 | Guardian meetings | Guardian and class checks | Extended booking controls | NOT RUN | NOT RUN | test-meeting-integration.mjs · testMeetings | Booking, cancellation and withdrawal | Rescheduling and reminder races |
| P08 | Instructor contact | Class-specific messages | Added preview and consent-bound thread | PASS | PASS | phase5-family.mjs · verifyFamily | Duplicate send, withdrawal and history | — |
| P09 | Family updates | Local time and quiet hours | Added per-child options | NOT RUN | NOT RUN | phase5-communication.mjs · verifyCommunication | Scheduled digest and quiet period | Urgent dispatch and local retry |
| P10 | Practical guidance | English recommendations | Added family guidance and preview | NOT RUN | NOT RUN | phase5-family.mjs · verifyFamily | Explicit send confirmation | Verify help and send flows together |
| F01 | Family SAT guide | Practice and official scores explained | Added guide to family workspace | NOT RUN | NOT RUN | phase5-communication.mjs · verifyCommunication | Read guide | Both themes, zoom and keyboard |
| F02 | Conversation starter | Learner chooses recipient and prompt | Added preview and skip | NOT RUN | NOT RUN | phase5-communication.mjs · verifyCommunication | Weekly prompt | Both guardian and learner journeys |
| F03 | Celebrate an achievement | Selected recipient and activity consent | Added limited messages | NOT RUN | NOT RUN | phase5-communication.mjs · verifyCommunication | Achievement preview and withdrawal | Check hidden scores and offline retry |
| F04 | Low-bandwidth summaries | Text-only summary | Added concise shared records | NOT RUN | NOT RUN | phase5-communication.mjs · verifyCommunication | Summary projection | Network interruption, stale summary and retry |
| F05 | Verified exam reminders | Opt-in and test time zone | Added date-bound scheduling | NOT RUN | NOT RUN | phase5-communication.mjs · verifyCommunication | Correction and obsolete reminder | Verified date provenance and delivery |
| F06 | Exam-day checklist | Shared family tasks | Added scoped task updates | NOT RUN | NOT RUN | phase5-communication.mjs · verifyCommunication | Shared task persistence | Simultaneous sibling updates |
| F07 | Meeting preparation | Booked participants only | Added agenda items | NOT RUN | NOT RUN | phase5-communication.mjs · verifyCommunication | Cancellation and visibility | Check canceled agenda access |
| F08 | Meeting follow-up | Agreed action, owner and due date | Added acceptance and completion | NOT RUN | NOT RUN | phase5-communication.mjs · verifyCommunication | Follow-up action lifecycle | Concurrent updates and duplicate effects |
| C11 | Targeted notices | Class and staff audiences | Added scoped preview | NOT RUN | NOT RUN | phase5-center.mjs · verifyCenter | Independent delivery lists | Delayed cancellation and withdrawal |
| L09 | Weekly center bulletin | Weekly approved notices | Added preview and deduplication | NOT RUN | NOT RUN | phase5-center.mjs · verifyCenter | Duplicate weekly publication | Full author and recipient journeys |
| L10 | Family orientation | Enrollment and branch required | Added persistent enrollment checklist | NOT RUN | NOT RUN | phase5-booking.mjs · verifyBooking | Orientation grant and withdrawal | End enrollment during update |

## Conditional Trials

| ID | Feature | Implemented behavior | Changes made | Dynamic | Studio AI | Test file and case | Supporting evidence or target | Remaining blocker |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| L04 | Room filters | Existing room search is exposed | Carried requirements through linked confirmation | PASS | PASS | phase4-scheduling.mjs · reservations | Filter, stale equipment, competing reservation and alternative | — |
| P05 | Public families | Public fictional records | Added all-scope test | PASS | PASS | phase5-preview.mjs · verifyPreview | Remove scores, preserve attendance, no network writes | — |
| U08 | Family preview | Two independent guardians | Added prediction and feedback | PASS | PASS | phase5-preview.mjs · verifyPreview | Toggle, switch, revoke and reload at six widths | — |

## Regression scenarios

| ID | Feature | Implemented behavior | Changes made | Dynamic | Studio AI | Test file and case | Supporting evidence or target | Remaining blocker |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | Student registration and first workspace | Invited signup and first task | Regression check | NOT RUN | NOT RUN | test-onboarding-browser.mjs · verifyRoleOnboarding | Invited signup and first task | Current integrated run |
| 02 | Instructor onboarding | Denied before approval, then teaching setup | Regression check | NOT RUN | NOT RUN | phase5-roles.mjs · verifyRoleStarts | Denied before approval, then teaching setup | Current integrated run |
| 03 | Parent consent | Per-child sharing and revocation | Regression check | NOT RUN | NOT RUN | phase5-family.mjs · verifyFamily | Per-child sharing and revocation | Current integrated run |
| 04 | Center onboarding | Review and organization details | Regression check | NOT RUN | NOT RUN | phase5-roles.mjs · verifyRoleStarts | Review and organization details | Current integrated run |
| 05 | Restricted administrator provisioning | Public administrator signup denied | Regression check | NOT RUN | NOT RUN | test-integration.mjs · runCore | Public administrator signup denied | Current integrated run |
| 06 | Verification and recovery | Private outbox, verification and reset | Regression check | NOT RUN | NOT RUN | test-local-auth.mjs · run | Private outbox, verification and reset | Current integrated run |
| 07 | Expired sessions | Expired workspace request denied | Regression check | NOT RUN | NOT RUN | test-integration.mjs · runCore | Expired workspace request denied | Current integrated run |
| 08 | Interrupted setup | Interrupted onboarding and reload | Regression check | NOT RUN | NOT RUN | test-onboarding-browser.mjs · verifyRoleOnboarding | Interrupted onboarding and reload | Current integrated run |
| 09 | Duplicate submissions | Duplicate setup and invitation | Regression check | NOT RUN | NOT RUN | phase5-roles.mjs · verifyRoleStarts | Duplicate setup and invitation | Current integrated run |
| 10 | Workspace switching | Retained study data | Regression check | NOT RUN | NOT RUN | test-phase-5.mjs · verifyAccountSettings | Retained study data | Current integrated run |
| 11 | Saved preferences | New session and saved preferences | Regression check | NOT RUN | NOT RUN | test-phase-5.mjs · verifyAccountSettings | New session and saved preferences | Current integrated run |
| 12 | Light and dark themes | Theme and viewport sweep | Regression check | NOT RUN | NOT RUN | test-student-workspaces-browser.mjs · visitStudentWorkspacePages | Theme and viewport sweep | Current integrated run |
| 13 | Plan enforcement | Allowance and blocked writes | Regression check | NOT RUN | NOT RUN | test-commercial-browser.mjs · verifyExhaustedPlanner | Allowance and blocked writes | Current integrated run |
| 14 | Role isolation | Disallowed role changes | Regression check | NOT RUN | NOT RUN | test-phase-1a.mjs · testPhase1A | Disallowed role changes | Current integrated run |
| 15 | Branch isolation | Scoped duties and expired grants | Regression check | NOT RUN | NOT RUN | test-phase-1c.mjs · testPermissions | Scoped duties and expired grants | Current integrated run |
| 16 | Onboarding persistence | Reload completed setup | Regression check | NOT RUN | NOT RUN | test-onboarding-browser.mjs · verifyRoleOnboarding | Reload completed setup | Current integrated run |
| 17 | AI authorization | Score withdrawal and sibling isolation | Regression check | NOT RUN | NOT RUN | test-phase-1b.mjs · testCombinedPhase | Score withdrawal and sibling isolation | Current integrated run |

## Local checkpoint and continuation

The owner authorized publishing this unfinished batch on the development branch. This is an interim checkpoint. A PASS here describes the focused local evidence below. Repeat the changed fixtures before signing off the final revision.

- The local non-incremental typecheck passed. All 816 unit tests passed. The production dependency audit found zero vulnerabilities. Source audit completed with 11 advisory candidates. Local authentication passed in Chromium, including one-time verification and session invalidation.
- The first integrated build and client scan passed, covering 150 assets and 1,539 private explanations. The initial Phase 4 browser run passed in both layouts, including the two-class calendar race and transfer conflicts. Visual inspection found that the Dynamic Assignments heading could wrap vertically despite passing the width assertion. A new layout rule and readability assertion need the final browser run.
- The focused family, communication and center API and Chromium checks passed in both modes before the final additions to the fixtures. The prior center CSV failed to change after a 0/1 to 1/1 correction. The new fixture verified 0% to 33% with three published results, one ungraded submission and one attendance mark. It checked exact retry, reversal, retake, CSV equality, small cohorts and delayed withdrawal. Public preview passed at six widths without writes.
- The isolated local delivery test checked persisted metadata, two recipients, concurrent retries, interrupted storage and withdrawal. The actual SAT date registry is still an external input. The test registry contains only fictional dates. See [local setup](LOCAL-DEVELOPMENT.md).
- Repeat the complete validation commands in PROJECT-INSTRUCTIONS.md. Also run the API-only and browser-enabled integration commands with `-- --phase-5` and the browser-enabled command with `-- --phase-4`. The normal core worker calls the Phase 5 checks and the Phase 2 worker calls Phase 4 and role onboarding. Use the pinned Playwright 1.56.1. The local cache supplied Chromium 156. The pinned Chromium 141 download returned HTTP 403.
- Prioritize linked classroom reservations, persisted orientation after reload, child switching during a delayed CSV, offline recovery, the expanded communication UI cases and zoom. Check each remaining row against full browser evidence. Confirm the minimum cohort size and UTC Monday bulletin week with the owner. Branch configuration currently remains with the center account, without a separate delegated configuration grant.
- Keep invitation-only registration, closed checkout and community, isolated providers and both workspace modes. Do not deploy, trigger workflows or start Phase 6. Obtain authorization before any additional publication. Formal approval requires all four GitHub jobs on the final revision.

## Historical evidence before the supplied requirements

Started from `874d232` on `dev-compined-workspaces` and incorporated the concurrent documentation update `cbb7df7` during local validation.

### Original scenario evidence

Numbers in the implementation column refer to the original 17 scenarios in order. These results predate the current candidate. “Shared” means the same API or pre-login flow serves both layouts and is counted once. Browser checks use Chromium, fictional accounts and isolated local services. Each test name refers to a file in `scripts/` with the `.mjs` extension unless stated otherwise.

| ID | Implementation | Dynamic result | AI result | Test evidence | Remaining blockers |
| --- | --- | --- | --- | --- | --- |
| — | 1. Student registration and first workspace | Pass · browser | Pass · browser | test-local-auth, test-onboarding-browser, test-browser-acceptance verified signup, saved goal, diagnostic and plan | Local mail only |
| — | 2. Authorized instructor onboarding | Pass · browser | Pass · browser | test-onboarding-browser and phase5-roles checked denial before approval and classroom setup after review | Fixture reviewer |
| — | 3. Parent and learner consent | Pass · browser | Pass · browser | phase5-roles and test-phase-1b checked pending privacy, explicit approval, separate assignment consent and revocation | — |
| — | 4. Center onboarding and organization access | Pass · browser | Pass · browser | test-onboarding-browser and phase5-roles verified approval, organization details and no implicit classroom sharing | Fixture reviewer |
| — | 5. Restricted administrator provisioning | Pass · shared | Pass · shared | test-integration rejected public admin signup with 403 and setup role replacement with 409. test-admin-invitations checked separate approval | — |
| — | 6. Verification, resend and recovery | Pass · browser and shared mail | Pass · browser and shared mail | test-local-auth, test-phase-5 and test-phase-1d-closure verified one-time reset, new credentials and invalidation | Private mailbox only |
| — | 7. Expired sessions | Pass · shared | Pass · shared | test-integration expired the stored session and verified 401 from the protected workspace. test-phase-5 checked both prior logins after a credential change | — |
| — | 8. Interrupted sign-up and setup | Pass · browser | Pass · browser | test-local-auth and test-onboarding-browser restored progress after cancellation, reload and an interrupted save. See also `test/registration-draft.test.ts` | Draft requires opt-in |
| — | 9. Duplicate submissions | Pass · shared and browser | Pass · shared and browser | test-integration rejected a second registration with the same invite. phase5-roles found one connection after repeat requests. test-phase-5 confirmed one successful concurrent email change | — |
| — | 10. Workspace switching | Pass · browser and API | Pass · browser and API | test-phase-1d-closure retained a pending answer and timer. test-phase-5 checked notes, saved question, task and revision from a second login after both switches | — |
| — | 11. Saved preferences | Pass · browser | Pass · browser | test-phase-5 and phase5-roles reopened settings in fresh sessions and checked persisted appearance | — |
| — | 12. Light and dark themes | Pass · browser | Pass · browser | test-student-workspaces-browser and test-phase-1d exercised both themes and all five roles | — |
| — | 13. Plan enforcement | Pass · browser and API | Pass · browser and API | test-commercial-integration and test-commercial-browser checked allowance, denied generated-task writes, retry and manual fallback | Checkout remains closed |
| — | 14. Role isolation | Pass · browser and API | Pass · browser and API | test-phase-1a, test-phase-1b and test-phase-1d checked account changes, expired grants and denied writes | — |
| — | 15. Organization isolation | Pass · shared and browser | Pass · shared and browser | test-center-integration excluded another branch’s roster and rejected read and write with 403. test-phase-1d-closure checked unshared classrooms and revoked staff | — |
| — | 16. Completed setup | Pass · browser | Pass · browser | test-onboarding-browser reloaded completed accounts and checked the first action without restarting setup | — |
| — | 17. Assistant authorization | Pass · local fixture | Pass · local fixture | test-phase-1b checked score expiry during generation and sibling isolation. test-browser-acceptance checked authorized diagnostic context | No live model evaluation |

### Reading the results

- Shared API checks exercise the server independently of the active layout. Public registration, verification, recovery and administrator provisioning happen before a workspace is selected.
- Each mode exercised a student diagnostic, guided plan review, approval, calendar completion, tutor handoff and persisted score history. A separate run checked credentials with two sessions and a failed write. Chromium opened a new session after changing the password, confirmed appearance persisted, verified the new email and checked for unchanged study data.
- The role checks used invitations and approvals against disposable local records. In both layouts an instructor applicant was denied teaching settings until an administrator approved the exact pending request. The same verified account then reached classroom creation with its completed setup preserved. Pending connections had no shared data. Repeating a request left one relationship. Approving a parent did not share assignments. Approving a center connection did not transfer a classroom.
- A commercial fixture verified adaptive plan quota exhaustion, exact retries and rejection of direct generated-task writes after plan restrictions changed. With the allowance exhausted in Studio AI and the feature excluded in Dynamic, each browser saved a manual task and read it back after reloading.

### Persistence and recovery

- The tab draft explicitly allows registration fields and excludes passwords, verification links, photo bytes and consent. Verified setup compares account, role, revision and stage before accepting a recovered response. Conflicting updates still require a reload.
- Student guidance distinguishes self-reported results and observed answers. Applying a new generated schedule uses the existing adaptive plan entitlement. Saved tasks remain available for manual scheduling and completion.
- Background circles use the existing visual effects preference and animation entitlement for students. Defaults, active exam surfaces and stored appearance revisions are preserved.
- Settings requires the active account header and current password. An email change also requires a fresh code from the new mailbox and disconnection of a linked Google identity. Only a conditional account write activates the new address. Retired or incomplete email lookups cannot authorize identity or relationship actions. A successful credential change invalidates all existing sessions.
- The account ID, study history, permissions and commercial records stay in place. No schema migration or account backfill is required. Email reservation and account storage are separate conditional operations. An interrupted storage service may leave a reserved but unusable address requiring reconciliation.

### Local checks

- Both browser workers exited successfully. The core run included the 98-question SAT, compact exam, interrupted exam recovery, classroom assignments, backup restore, consent and role changes. The second worker included all eight non-student first-use journeys. The final manual-planner assertions were verified separately on the rebuilt application.
- The local core worker took about 22 minutes while sharing resources with other tests and builds. The GitHub browser job has a 20-minute limit. Its actual runtime and status remain unverified.

- TypeScript with incremental compilation disabled and the production Next.js build passed. The asset scan checked 147 JavaScript assets for 1,539 private answer explanations.
- The student workspace sweep recorded 1,024 viewport checks across both designs and themes. Tablet inspection found decorative artwork overlapping dashboard content. After the CSS correction a separate production build passed the asset scan. Six focused checks covered both designs at 320, 820 and 1,440 px with no horizontal overflow. The full sweep ran against the earlier CSS.
- All 791 unit tests passed, with zero failures and skips. The first run flagged the source register after a diagnostic display helper changed. Regenerating the register changed only that file’s digest. No question or answer changed.
- The dependency audit reported zero vulnerabilities. The source audit reported 11 advisory candidates for manual review.
- Focused Phase 5 HTTP and Chromium checks passed in both modes, including concurrent credential changes in the HTTP fixture, four legacy setup paths and eight current setup paths. Center approval updates the submitted organization details and revision before setup completes.
- The classroom role checks covered the four non-student workspaces with keyboard navigation, persisted display settings, light desktop and dark phone layouts. Separate coverage verified 200% zoom, reduced motion, offline and conflicting changes, revocation, authorization during exports and password recovery in both modes.
- Chromium local authentication passed with 53 mail-policy cases, private outbox delivery, verification, resend, reset and invalidation. A connection reset in the first run exposed an unhandled Playwright error. The session-read handler now retries connection resets only on GET and records a sanitized failure if inspection cannot finish.

### Reproduction

Follow the locked dependency and browser setup in [Validate](../.github/workflows/validate.yml). Use isolated storage and fictional accounts. Run local authentication separately. The HTTP-only Phase 5 command exercises simultaneous email confirmations. The browser command exercises the same credential flow through Settings, followed by role onboarding.

```sh
npm run typecheck -- --incremental false
npm test
npm audit --omit=dev --audit-level=high
npm run audit:source
npm run test:local-auth -- --require-browser
npm run build
npm run verify:exam-bank-client
npm run test:integration -- --phase-5
SAT_BROWSER_TESTS=1 npm run test:integration -- --phase-5
SAT_BROWSER_TESTS=1 npm run test:integration -- --core
SAT_BROWSER_TESTS=1 npm run test:integration -- --phase-2
```
