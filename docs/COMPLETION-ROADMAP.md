# SAT Studio implementation and release report

> **Branch policy:** Historical implementation branches and validation results in this document are evidence only. All current development and pushes must use `dev-compined-workspaces` exclusively; never push or merge into another branch. See [AGENTS.md](../AGENTS.md).

> This is an earlier branch report. See the [current workspace review](WORKSPACE-REVIEW.md) for the later page inventory, test coverage and remaining launch checks.

**Report date:** 2026-12-05

**Implementation branch:** `work/complete-workspaces`

**Status:** local implementation and regression validation passed; owner review and hosted release checks remain.

This report describes the current repository implementation, the user decisions it follows, and the work still required to release it. It separates source coverage, automated verification, and real-service readiness. The validation table records the completed local checks. Hosted service activation and deployment remain separate release steps.

The current product is SAT-only. Historical records are preserved. This work adds account-owned exam history, explicit consent scopes, institutional classroom management, planning, account settings, and opt-in payments without a production data replacement or destructive migration.

## 1. Verified page and navigation inventory

The public website has **7 routes**, including the home page. The authenticated navigation exposes **24 student, 13 instructor, 9 parent, 10 center, and 16 administrator destinations**. These are 72 role-specific navigation entries; labels and page IDs such as Overview and Settings appear in several roles. They are not 72 independent public URLs.

Counts were obtained by evaluating `navigationForRole` for all five roles and checking the public route files. Role-specific content is connected through `WorkspacePageContent`. Route presence establishes implementation coverage; the behavioral evidence is recorded separately in section 8.

Sources: [workspace navigation](../features/studio/navigation.ts), [workspace routing](../components/templates/WorkspacePageContent.tsx), [public navigation](../features/marketing/navigation.ts).

### Public website: all 7 pages

| Page | Route | Implemented purpose |
| --- | --- | --- |
| Home | `/` | Public SAT Studio introduction and entry to account registration/sign-in; authenticated users enter their own workspace. |
| Digital SAT | `/digital-sat` | Exam format and independent SAT preparation workflow. |
| Students | `/students` | Student practice, review, lessons, planning, and private progress information. |
| Teachers | `/teachers` | Instructor classroom, assessment, grading, and feedback information. |
| Parents & centers | `/families` | Explanation of family and institutional relationships and approval-based access. |
| Resources | `/resources` | SAT skill guidance and resource links. |
| About | `/about` | Product purpose, principles, and development information. |

The home page uses the actual application shell. The other six pages use the shared public information template and their own content keys. Registration, verification, sign-in, password reset, and account-role selection are application entry flows; they are not counted as extra public navigation pages.

Sources: [home route](../app/page.tsx), [public landing template](../components/templates/PublicLandingPage.tsx), [information template](../components/templates/PublicInformationPage.tsx), [public content](../features/marketing/publicContent.ts).

### Student workspace: all 24 destinations

| Navigation group | Count | Destinations |
| --- | ---: | --- |
| Learning | 7 | Overview; SAT Exams; Practice; Question Bank; Lessons & Masterclasses; Vocabulary; SAT Resources |
| My Progress | 6 | Mistake-to-Mastery; Analytics; Score Progress; Study Planner; Calendar; Saved Questions |
| My Classroom | 4 | My Classrooms; Assignments; My Teachers; Messages |
| Personal | 7 | AI Study Tutor; AI Study Agent; Notifications; Math Graphing Lab; Parent Connections; Plans & Billing; Profile & Settings |

The separate add-score and daily-study utilities remain available from their existing workflows; they are not additional sidebar destinations.

### Instructor workspace: all 13 destinations

| Navigation group | Count | Destinations |
| --- | ---: | --- |
| Workspace | 2 | Overview; My Classrooms |
| Teaching | 4 | My Students; Assignments & Quizzes; Question Bank Builder; Lessons & Courses |
| Insights & Grading | 3 | Gradebook; Feedback; Class Analytics |
| Communication & Schedule | 3 | Sessions & Calendar; Messages; Center Invitations |
| Account | 1 | Settings |

### Parent workspace: all 9 destinations

| Navigation group | Count | Destinations |
| --- | ---: | --- |
| Family | 8 | Overview; My Children; Child Progress; Study Calendar; Assignment Overview; Notifications; Connection Requests; Plans & Gifts |
| Account | 1 | Settings |

### Center workspace: all 10 destinations

| Navigation group | Count | Destinations |
| --- | ---: | --- |
| Center Management | 9 | Overview; Instructors; Students & Relationships; Classrooms; Center Performance; Calendar; Sessions; Reports; Notifications |
| Account | 1 | Settings |

### Administrator workspace: all 16 destinations

| Navigation group | Count | Destinations |
| --- | ---: | --- |
| Administration | 15 | Overview; User Management; Role Management; Instructor Approvals; Admin Approvals; Learning Centers; Classroom Directory; Content Governance; Security Center; Permission Activity; Database Reliability; Backup & Recovery; Platform Analytics; Integrations; Billing & Plans |
| Account | 1 | Settings |

## 2. Student learning, planning, and account work

### Exam completion and complete history

The exam workflow retains the existing timed modules, server-confirmed answers, reload recovery, break handling, numeric Math entry, and result review. The new history layer preserves completed attempts independently of the recent workspace cache and active-session expiry. The browser loads archived pages and merges results by attempt ID, so the recent cache's 20-result/serialized-size limit no longer defines the learner's full history.

Completed exams and completed practice now contribute to the shared learning-evidence helpers used by overall progress, mistake review, and planning. The same sitting is not counted twice when represented in both exam and practice history. Active or unfinished answers are excluded. Metrics that intentionally describe practice alone remain explicitly labeled as practice metrics.

A full JSON export waits for saved history to load. Import preserves valid attempts before reducing the recent cache; failed history confirmation leaves an error and retry path. Imports and daily restores explicitly refresh the archive, including partial-write or lost-response cases, so adding an older result updates the screen and full export even when the newest 20 cache IDs do not change. The application continues to report observed practice performance. It does not certify official SAT scaled scores or College Board's proprietary routing.

Sources: [history store](../lib/server/exam-history-store.ts), [exam history API](../app/api/exams/history/route.ts), [browser history loader](../features/exams/useExamHistory.ts), [learning evidence](../lib/domain/learning-evidence.ts), [completed mistakes](../lib/domain/completed-mistakes.ts), [exam workspace](../features/exams/MockExamsPanel.tsx).

### Study Planner and Calendar

The planner builds a reviewable weekly proposal from saved learning evidence, current goals, study preferences, existing tasks, and authorized classroom commitments. The learner reviews and applies the proposal. Revision checks detect changes to the proposal's inputs, and manual, completed, or explicitly rescheduled work is preserved when a generated plan is rebuilt.

The calendar connects personal study tasks with actual classroom assignments and scheduled events. Coursework is obtained through authorized classroom reads. A planned date and a learner-marked completed task are presented as those facts; neither is represented as proof of attendance or completed study time.

Sources: [study planning rules](../lib/domain/study-planning.ts), [plan UI](../features/study/AdaptiveStudyPlanPanel.tsx), [classroom commitments](../features/study/useStudyCommitments.ts), [calendar](../features/study/CalendarPanel.tsx), [coursework list](../features/study/CourseworkList.tsx).

### Classroom entry, communication, and settings

Both My Classrooms and My Teachers use the same enrollment helper. Standalone classrooms retain their existing join behavior. For an institutional classroom, the student first sees the center identity and the enrollment/attendance disclosure. Canceling that disclosure creates no enrollment request. Approval of enrollment is still required before classroom materials become accessible.

Private instructor-student messages remain restricted to the relevant instructor and approved learner. Inbox previews, notification read state, and active conversation refreshes are separate workflows. Browser regressions must verify the behavior while switching threads and receiving replies, because opening an active thread can legitimately mark a message read.

Settings now include persisted account display-name changes and the applicable student preferences, alongside existing export/import and cloud recovery. Conflict handling preserves newer server data and provides explicit retry or recovery actions.

Sources: [enrollment helper](../lib/client/classroom-join.ts), [student messages](../features/studio/views/StudentMessagesView.tsx), [student notifications](../features/studio/views/StudentNotificationsView.tsx), [settings](../features/studio/views/SettingsView.tsx), [account profile service](../lib/server/account-profile-store.ts).

## 3. Instructor teaching workflows

The instructor destinations continue to use owner-scoped classrooms and the instructor's question bank. Classroom creation, enrollment review, questions, assignments/quizzes, resources, gradebook, rubric/feedback, attendance, calendar events, analytics, and private learner messages remain teacher workflows. A center connection does not turn the center account into an instructor.

Center Invitations now has two distinct decisions: approve aggregate classroom sharing, and approve a particular new institutional classroom's management proposal. A per-class approval permits the named center to manage acknowledged enrollment requests, schedule events, and attendance in that class. The instructor retains content, grading, private feedback, resources, and messages. Revoking either the class management grant or the overall center connection blocks center management while preserving teaching records and student memberships.

The classroom index preserves existing references when its bounded capacity is reached. New creation reserves its discovery entry before committing the class. Stable institutional proposal IDs make interrupted approval/setup retryable without creating another classroom.

Sources: [classroom workspace](../features/classrooms/ClassroomWorkspacePage.tsx), [classroom service](../lib/classrooms.ts), [teacher/student authorization](../lib/server/classroom-access.ts), [instructor proposal UI](../features/center/InstructorClassroomProposals.tsx), [institutional service](../lib/server/center-management.ts).

## 4. Parent consent and useful family views

Parents can request a student connection, withdraw a request or active connection, resend a pending invitation, and remove an inactive entry from their own list. Resending has a one-minute cooldown and a daily actor limit. Reminders preserve the current consent decision. Removing a list entry does not erase the student's authoritative decline or revocation. An email delivery result never grants access.

Approved legacy links continue to share aggregate progress only. The student must separately enable assignment summaries, either when approving the parent or afterward. Assignment Overview then shows actual classroom assignment titles, due dates, submission state, and numeric results for that child. It excludes question answers, private teacher feedback, notes, other learners, and classroom join codes. Turning assignment sharing off removes this additional view while aggregate sharing can remain approved.

Overview and Child Progress include clearly labeled completed-exam aggregates as well as practice metrics. Study Calendar represents scheduled task dates and recorded completion flags. Notifications and Connection Requests reflect actual pending, approved, declined, revoked, withdrawn, or unavailable relationships. The Plans & Gifts destination uses current approved parent links to select eligible students without loading their learning records merely to authorize a gift.

Sources: [parent workspace](../features/parent/ParentWorkspace.tsx), [assignment overview](../features/parent/ParentAssignments.tsx), [consent service](../lib/server/consent-links.ts), [consent projections](../lib/domain/consent-summaries.ts), [student consent controls](../features/connections/IncomingConnections.tsx).

## 5. Center reporting and institutional operations

### Summary sharing

An approved instructor connection exposes classroom-level activity, enrollment-seat counts, attendance totals, and scheduled events. The aggregate view does not expose student identities, individual grades, answers, private messages, or attendance notes. Calendar filters use actual event times; Sessions shows lesson/exam sessions rather than duplicating every deadline. Reports exports CSV, and Calendar exports an ICS snapshot. Both exports recheck current sharing permission before preparing the file.

Enrollment totals are labeled as seats: a learner in two classes contributes one seat in each. Missing attendance marks are not counted as absences. Activity counts are not presented as official SAT performance or financial results.

### Separately approved management

The Classrooms destination also contains the institutional workflow:

1. The center proposes a new empty classroom assigned to an already connected instructor.
2. The instructor explicitly approves that class and its enrollment/scheduling/attendance scope.
3. The learner acknowledges the named center's access when requesting enrollment.
4. The center approves or rejects that acknowledged request, manages calendar events, and records attendance.
5. The instructor can revoke the class grant. The classroom, learner access, grades, teaching content, and messages remain intact.

Existing standalone classrooms are not converted, and legacy aggregate-only connections acquire no management rights. A separate center API returns only the approved operational projection. Optimistic revisions reject stale edits. Attendance changes preserve private instructor notes; clearing a record with such a note is left to the instructor. Background consent refreshes preserve open form drafts and clear inaccessible data when access checks fail.

Sources: [center workspace](../features/center/CenterWorkspace.tsx), [management UI](../features/center/CenterManagedClassrooms.tsx), [record editor](../features/center/ManagedClassroomDetails.tsx), [domain authorization/projection](../lib/domain/center-management.ts), [center API](../app/api/center/classrooms/route.ts), [instructor decision API](../app/api/center/instructor-proposals/route.ts).

### Institutional scope still open

The implemented scope is class administration under explicit instructor and learner permissions. Institution-wide package sales, seat allocations tied to paid contracts, staff hierarchies/sub-administrators, multi-branch administration, instructor settlement/payouts, revenue splits, and institutional accounting are not implemented by these classroom grants. Parent/center private messaging and push/background notification delivery are also separate product work. No demonstration revenue, fabricated institution records, or payment placeholders are used to imply these capabilities exist.

## 6. Administration and the selected payment model

Existing administrator screens remain responsible for accounts, roles, staff requests, operational directories, content governance, security/activity, storage/backup status, analytics, and integration status. The primary administrator boundary remains relevant to administrator-role changes. Operational indexes and dashboards are bounded views; they should not be described as a complete census of every historical record.

The new Billing & Plans screen provides a versioned catalog and payment review/reconciliation. Student Plans & Billing and Parent Plans & Gifts share the purchase workflow with different beneficiary authorization. The owner selected **Paymob Egypt, EGP, and prepaid passes**. Checkout remains closed until the owner enters approved real prices and benefits and configures the merchant integration. An empty catalog and disabled checkout are honest configuration states.

The payment implementation includes frozen server-side plan/price snapshots, account-scoped retry identities, hosted checkout, authenticated callback handling, provider inquiry, buyer history, beneficiary pass views, and administrator reconciliation. The payment ledger and the one pass for an order are updated together. Test orders never confer an active live pass. Duplicate and delayed observations do not extend a term or undo a confirmed full refund.

There are **no automatic renewals or recurring charges**. A later purchase requires another explicit checkout. An additional purchase has its own term; automatic stacking is not implemented. Catalog benefit text does not itself create or enforce premium features. The operator must offer benefits that can actually be delivered, with any future feature restrictions implemented through explicit authorization.

Refund/void outcomes can be observed and reconciled; initiating refunds, chargeback/dispute handling, settlement reconciliation, merchant migration, and accounting exports remain outside this implementation. An authorized merchant uses the provider's operational tools for those actions. No real purchase, live merchant activation, or settlement is established by local fixtures.

Sources: [payment setup and operations](PAYMENTS-SETUP.md), [billing domain](../lib/domain/billing.ts), [billing engine](../lib/server/billing/engine.ts), [Paymob adapter](../lib/server/billing/paymob.ts), [administrator billing UI](../features/admin/AdminBillingPanel.tsx), [buyer UI](../features/billing/BillingWorkspace.tsx).

## 7. Persistence, recovery, and operational cost

The new completed-exam flow reserves an account-owned pending-completion reference before committing the terminal exam session. The terminal session is then written without an expiry. Recovery archives the complete result and publishes its history index before acknowledging the pending reference. History and workspace reads recover pending completions, so a failed archive/index write can be repaired after the active exam's 24-hour lifetime.

Active attempts retain their existing expiry. Reading an expired completed capability requires the matching owner. Still-valid legacy completions can be pinned to the authenticated owner; a concurrent losing claim has its stale pending reference removed without receiving the winning account's result. Immutable server-certified results take precedence over imported copies, while the prior import is retained where applicable.

The archive preserves currently available records and future completions. It cannot recreate reviews already removed by an earlier version; recovering those records requires an existing backup containing them.

This is additive storage. A completed attempt can exist as a permanent terminal recovery copy, an archived result, a recent workspace cache entry, and existing backup material. The additional durability increases storage volume and read/write work. Retention, capacity, provider quotas, backup cost, and any later compaction policy require an explicit operational decision. No historical records are automatically deleted to offset this cost.

New consent scopes, classroom metadata, proposal indexes, billing records, and profile data also use existing storage abstractions and conditional updates. Existing parent links default to aggregate sharing, and existing classrooms default to standalone behavior.

Sources: [completion outbox](../lib/server/exam-completion-store.ts), [exam service](../lib/server/mock-exams.ts), [archive store](../lib/server/exam-history-store.ts), [workspace hydration/save](../lib/server/workspaces.ts), [storage adapters](../lib/server/storage/index.ts), [architecture](ARCHITECTURE.md).

### Authentication reliability

Registration now persists the pending account before conditionally reserving its email index, with readback recovery for ambiguous writes. Concurrent attempts produce one indexed account. Existing accounts and mappings are preserved; old orphan reservations are not automatically reassigned. Redis rate limiting performs increment and expiration handling atomically and repairs a missing expiration on the next use. Email failures use shared, sanitized diagnostics rather than logging provider response bodies or pretending delivery succeeded.

Local verification covers verification, resend, reset, and interrupted registration behavior. Hosted delivery is still blocked by unavailable authenticated Vercel/Resend access in this working environment. This does not establish that the deployed app lacks credentials: its actual sender configuration and provider delivery logs have not been accessible. No real email was sent during this implementation.

Sources: [registration](../lib/server/auth/registration.ts), [email delivery](../lib/server/auth/email-delivery.ts), [Redis adapter](../lib/server/storage/redis.ts).


## 8. Executed validation

The following checks passed against the final local application code on **2026-12-05**. The combined HTTP/Chromium run completed with exit code 0. Subsequent changes to this report and the README do not alter application behavior.

| Gate | Result | Executed evidence |
| --- | --- | --- |
| Navigation inventory | VERIFIED | Runtime evaluation returned 24/13/9/10/16 distinct page IDs within the respective student/instructor/parent/center/admin navigation. Seven public route files were inspected. |
| Unit tests | PASSED | `npm test`: **429 passed, 0 failed, 0 skipped**. Focused archive/outbox, billing, consent, planner, profile and storage suites are included in this total. |
| TypeScript | PASSED | `npm run typecheck -- --incremental false` completed with exit code 0. |
| Production build | PASSED | `npm run build` completed successfully with the final history refresh, recovery, payment and interface changes. |
| Isolated HTTP integration | PASSED | Final combined run exercised auth, authorization, classroom content/files/grades, archive recovery after failed writes, parent assignment scopes, institutional consent/revisions, account profiles, AI tool context, billing callbacks/inquiry/refunds and data persistence. |
| Chromium baseline | PASSED | Public entry/pages, role navigation, classroom enrollment/assessment/grading/messages, protected-copy and historical backup recovery, mobile navigation, full 98-question SAT workflow, compact SAT workflow, Math tools, result review and learning handoffs completed. |
| Student completion browser | PASSED | Calendar source links, preview/apply/reload planning, preserved manual/completed work, profile conflict recovery, delayed conversation isolation, 26 archived reviews, complete JSON export, and an older 27th import appearing without reload while the same 20 recent-cache IDs remain. |
| Center completion browser | PASSED | Schedule create/edit/delete, attendance, downloaded CSV/ICS, instructor proposal approval, student disclosure cancellation/acceptance, enrollment, per-class revocation, preserved teacher/student access, and desktop/mobile light/dark layouts. |
| Billing completion browser | PASSED | Admin pricing, EGP checkout after a lost response/reload without a second provider intention, verified test receipts and refund amounts, approved parent gifts, administrator reconciliation, mobile and alternate-theme layouts. |
| Private exam-bank asset scan | PASSED | `npm run verify:exam-bank-client`: **87 browser JavaScript assets** checked for **93 private SAT answer explanations**, with no matches. |
| Source usage audit | COMPLETED | `npm run audit:source` retained two advisory unused candidates: `components/atoms/ProgressBar.tsx` and `components/molecules/FilterBar.tsx`. No unrelated files were deleted. |
| Whitespace and change review | PASSED | `git diff --cached --check`; no populated provider-secret assignments, test-inbox addresses, dependency changes or lockfile changes in the added diff. |
| Real services and production restore | NOT VERIFIED BY LOCAL FIXTURES | Merchant activation, actual inbox delivery, real AI-provider behavior, hosted permissions and provider-backed restoration require the checks below. |

The browser run used:

```sh
SAT_BROWSER_TESTS=1 SAT_TEST_ARTIFACT_DIR=/workspace/scratch/0437c5811cba/sat-test-artifacts npm run test:integration
```

The local execution environment used Node.js 24.22.3, Next.js 15.5.28 and Playwright 1.56.1 with Chromium. The repository's existing CI uses Node.js 22; remote CI has not run for this unpushed candidate. The dependency manifest and lockfile were preserved.

All accounts, provider callbacks, email deliveries and payment amounts in these tests are isolated fixtures. No real purchase or email was sent. Screenshots document exercised interface states; they are not production customer records. Manual inspection confirmed the adjusted form labels, classroom heading separation and representative 390px mobile layouts in the changed flows. This is not a full accessibility certification, all-browser compatibility matrix or production load test.

The baseline's unread-message check now navigates away before an instructor follow-up, so active-thread polling cannot consume the unread state it is trying to test. Stale result/practice heading assertions were updated to the actual interface copy. Deliberate reloads resolve protected workspace copies through the existing explicit recovery UI before later persistence workflows continue. No application feature or authorization assertion was removed to obtain the pass.

Test sources: [integration harness](../scripts/test-integration.mjs), [baseline browser acceptance](../scripts/test-browser-acceptance.mjs), [student browser runner](../scripts/test-student-completion-browser.mjs), [center browser runner](../scripts/test-center-completion-browser.mjs), [billing browser runner](../scripts/test-billing-browser.mjs), [history/outbox tests](../test/exam-history.test.ts), [billing tests](../test/billing.test.ts).

## 9. Remaining release work and owner decisions

| Area | Required evidence or decision |
| --- | --- |
| Final candidate | Local gates passed. Review this report and the committed diff; repeat affected checks after any source changes and run the repository's remote CI when the review branch is authorized. |
| Email | Authenticated Vercel/Resend configuration and delivery-log access is unavailable in this environment. Connect the intended hosting/mail service, then verify the sender/domain and actual verification, resend, reset and consent-reminder delivery to the authorized test inbox. Provider acceptance and local fixture success do not prove inbox delivery. Keep tokens, recipient addresses, and provider credentials out of release artifacts. |
| AI | Verify real configured provider calls, latency/error behavior, and the intended operating budget. Deterministic/local fixtures establish application contracts, not provider availability or educational quality. |
| Payments | Complete merchant approval, matching test credentials/integration IDs, reachable HTTPS callbacks, and sandbox transaction/refund/void cases. Obtain the owner's actual prices, durations, benefits, and refund terms. Keep new checkout disabled until these are ready; follow [PAYMENTS-SETUP](PAYMENTS-SETUP.md). |
| Storage and recovery | Perform a provider-backed restore rehearsal against the intended deployment, verify permissions and backup access, and account for permanent exam copies and growing histories. An isolated restore test does not establish production disaster recovery. |
| Content and claims | Confirm question/content provenance and permission, maintain accurate SAT practice/scoring claims, and verify current external resource links before public release. |
| Institutional commerce | Define any center package, seat contract, payout, settlement, tax/accounting, or staff hierarchy requirements separately before implementing or advertising them. Existing classroom grants confer no financial authority. |
| Deployment | The project brief requires explicit deployment approval. The repository has a Vercel deployment association and its hosted branch filters have not been inspected; a review-branch push may trigger a preview deployment. Obtain owner approval before pushing for preview. No push, merge, production migration, merchant enablement or deployment was performed. |

Historical development notes in [WORKFLOW-V2-STATUS](WORKFLOW-V2-STATUS.md), [DASHBOARD-WORKSPACES](DASHBOARD-WORKSPACES.md), and the [SAT beta runbook](SAT-BETA-RELEASE-RUNBOOK.md) provide context. Their earlier feature limits, navigation counts, and CI checkpoints describe earlier revisions; use this report and the final candidate's own evidence when assessing the newly implemented flows.

## 10. Changed-file inventory

The implementation changes **133 files**: **76 added** and **57 modified**. No files are deleted. The dependency manifest and lockfile are unchanged. Paths below are relative to the repository root; the implementation sections above link the principal files.

### Application routes and shell

```text
A app/api/account/profile/route.ts
A app/api/admin/billing/plans/route.ts
A app/api/admin/billing/reconcile/route.ts
A app/api/admin/billing/route.ts
A app/api/billing/checkout/route.ts
A app/api/billing/orders/[id]/refresh/route.ts
A app/api/billing/orders/[id]/resume/route.ts
A app/api/billing/orders/[id]/route.ts
A app/api/billing/paymob/callback/route.ts
A app/api/billing/plans/route.ts
A app/api/billing/route.ts
A app/api/center/classrooms/[id]/route.ts
A app/api/center/classrooms/route.ts
A app/api/center/instructor-proposals/route.ts
M app/api/classrooms/route.ts
M app/api/consent-links/route.ts
M app/api/exams/[id]/route.ts
A app/api/exams/history/route.ts
M app/api/exams/math-input/route.ts
M app/api/exams/route.ts
M components/Studio.tsx
M components/templates/WorkspacePageContent.tsx
```

### Workspace interfaces

```text
M features/academy/MistakePanel.tsx
A features/admin/AdminBillingPanel.tsx
A features/billing/BillingWorkspace.tsx
A features/billing/billing-view-model.ts
A features/center/CenterManagedClassrooms.tsx
A features/center/CenterReports.tsx
A features/center/CenterSchedule.tsx
M features/center/CenterWorkspace.tsx
A features/center/InstructorClassroomProposals.tsx
A features/center/ManagedClassroomDetails.tsx
M features/classrooms/ClassroomDetail.tsx
M features/classrooms/ClassroomList.tsx
M features/classrooms/types.ts
M features/classrooms/useClassroomsController.ts
M features/connections/IncomingConnections.tsx
M features/connections/types.ts
M features/connections/useConsentLinks.ts
M features/dashboard/RoleSettings.tsx
M features/dashboard/StudentDashboard.tsx
M features/dashboard/hybrid-content.css
M features/exams/MockExamsPanel.tsx
A features/exams/useExamHistory.ts
M features/exams/useMockExam.ts
A features/parent/ParentAssignments.tsx
M features/parent/ParentWorkspace.tsx
M features/studio/model.ts
M features/studio/navigation.ts
M features/studio/useStudioController.ts
M features/studio/useWorkspace.ts
M features/studio/views/PlanView.tsx
M features/studio/views/SettingsView.tsx
M features/studio/views/StudentMessagesView.tsx
M features/studio/views/StudentNotificationsView.tsx
M features/studio/views/StudentTeachersView.tsx
A features/study/AdaptiveStudyPlanPanel.tsx
M features/study/CalendarPanel.tsx
A features/study/CourseworkList.tsx
M features/study/useStudyCalendar.ts
A features/study/useStudyCommitments.ts
```

### Domain and server services

```text
M lib/academy.ts
M lib/classrooms.ts
A lib/client/classroom-join.ts
A lib/domain/account-profile.ts
M lib/domain/analytics.ts
A lib/domain/billing-checkout.ts
A lib/domain/billing.ts
A lib/domain/center-management.ts
M lib/domain/completed-mistakes.ts
M lib/domain/consent-links.ts
A lib/domain/consent-summaries.ts
A lib/domain/dashboard-tasks.ts
A lib/domain/exam-history.ts
A lib/domain/learning-evidence.ts
M lib/domain/mock-exams.ts
M lib/domain/study-agent.ts
A lib/domain/study-commitments.ts
A lib/domain/study-planning.ts
M lib/domain/study.ts
M lib/domain/types.ts
A lib/server/account-profile-store.ts
A lib/server/auth/email-delivery.ts
M lib/server/auth/email-verification.ts
M lib/server/auth/password-reset.ts
A lib/server/auth/registration.ts
M lib/server/auth/service.ts
A lib/server/billing.ts
A lib/server/billing/engine.ts
A lib/server/billing/http.ts
A lib/server/billing/paymob.ts
A lib/server/center-management.ts
M lib/server/consent-links.ts
A lib/server/exam-completion-store.ts
A lib/server/exam-completions.ts
A lib/server/exam-history-store.ts
A lib/server/exam-history.ts
M lib/server/mock-exams.ts
M lib/server/storage/redis.ts
M lib/server/study-agent.ts
A lib/server/study-commitments.ts
M lib/server/workspaces.ts
```

### Regression tests and local fixtures

```text
A scripts/fixtures/paymob.mjs
A scripts/test-billing-browser.mjs
A scripts/test-billing-integration.mjs
M scripts/test-browser-acceptance.mjs
A scripts/test-center-completion-browser.mjs
A scripts/test-center-integration.mjs
A scripts/test-completion-integration.mjs
M scripts/test-integration.mjs
A scripts/test-profile-integration.mjs
A scripts/test-student-completion-browser.mjs
A test/account-profile.test.ts
M test/admin-route-security.test.ts
A test/agent-coursework.test.ts
A test/billing-checkout.test.ts
A test/billing-fixture.ts
A test/billing-view-model.test.ts
A test/billing.test.ts
A test/center-management.test.ts
A test/consent-summaries.test.ts
A test/dashboard-tasks.test.ts
A test/email-delivery.test.ts
A test/exam-history.test.ts
A test/learning-evidence.test.ts
M test/navigation.test.ts
A test/registration.test.ts
M test/storage.test.ts
A test/study-planning.test.ts
```

### Configuration and documentation

```text
M .env.example
M README.md
A docs/COMPLETION-ROADMAP.md
A docs/PAYMENTS-SETUP.md
```
