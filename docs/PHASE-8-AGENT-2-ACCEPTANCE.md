# Phase 8 · Agent 2 acceptance

Scope began at `1b100ff` on `dev-compined-workspaces`. The application ran locally against disposable accounts, isolated Redis and loopback email, AI and payment fixtures. No invitation, digest, order or provider request went to an external service. Public community access and checkout stayed closed.

## Critical journeys

The two layouts use the same protected routes and records. A mode result combines the saved layout's browser journey with its server checks. Provider delays, simultaneous writes and interrupted storage are injected at the API or fixture layer. The test scripts cited below live in [scripts](../scripts/).

| ID | Dynamic | Studio AI | Evidence and observations |
| --- | --- | --- | --- |
| Q05 | Pass | Pass | `phase8-classroom.mjs` exhausts a disposable Free allowance before submission. Replaying a join and targeting overlapping groups leaves one membership per learner and one original activity. The learner sees the individual extension and extra time. Early reads withhold feedback. Release exposes one zero-grade submission while the second learner remains ungraded. Concurrent follow-ups resolve to one new activity. It keeps eligible recipients and accommodations and avoids both original forms. |
| Q06 | Pass | Pass | `phase8-parent-center.mjs` and `phase7-parent-center-browser.mjs` use two guardians and siblings with distinct scopes. Withdrawing scores invalidates both senders’ previews and clears the open draft. The delayed digest and CSV omit scores. Attendance survives without the private note. The independent grants and prior delivered conversation survive. `phase5-communication.mjs` also holds a model response and a family read across withdrawal and checks denial and an unchanged commercial record. |
| Q07 | Pass | Pass | `phase8-parent-center.mjs` races two requests for the last seat, checks the waiting list and retry, rejects a second booking and denies the revoked coordinator’s attendance edit. A branch move and return invalidate an old classroom revision. `phase5-center.mjs` and `phase6-center.mjs` check separate duties, withheld classes, exports and retained records. |
| Q08 | Pass | Pass | `phase8-admin.mjs` covers self-promotion, separate nomination, candidate request, racing primary approvals, stale accounts and loss of authority during reads and edits. `phase6-corrections.mjs` exercises impact preview, interrupted and duplicate approval, effective results, historical answers, reversal and audit. When an instructor raises a classroom concern, the affected learner must independently request the review before the owner can proceed. A learner can also decline. The classroom owner or primary reviewer still performs the applicable human review. |
| Q09 | Pass | Pass | `phase7-billing.mjs` checks Free, Plus, Pro, overlapping personal and family passes and sponsorship expiry. It compares records and net receipts through failed, pending, delayed and repeated callbacks, partial and full refunds, stale replays and reconciliation. `phase7-parent-center.mjs` checks gift ownership, delivery retries and seat expiry without deleting study tasks. |
| Q10 | Pass | Pass | `phase8-agent.mjs`, `phase7-support.mjs`, `test-student-phase7-browser.mjs` and `phase4-resilience.mjs` cover restricted prompts, protected exams, timeout, plan replacement in flight, outage, fallback, duplicate requests, account changes and explicit reject/approve. A proposal carries a revision of the account, saved work and schedule evidence. The client checks it before applying. Stale proposals leave tasks unchanged. The learner can add personal tasks only. Teacher deadlines stay under classroom control. |

## Original workflow coverage

| ID | Cross-role evidence |
| --- | --- |
| R13 | Invitation, verified staff request, approval, pending access and later revocation in the core and Phase 4 fixtures. |
| R14 | Delegated duties and expiration in the core and Phase 5 checks. A connection alone grants no classroom rights. |
| R15 | `phase7-instructor.mjs` archives a teaching question, refuses stale archive and unauthorized version access, and compares the original version and released submission. |
| R16 | Q05 and `phase4-teaching.mjs` cover targeted delivery, extension, grading, feedback and export. A missing grade stays distinct from zero. |
| R17 | `phase4-scheduling.mjs`, `phase5-communication.mjs` and Q07 cover overlapping bookings, meetings and consent. Unmarked attendance stays empty after a denied absence. |
| R18 | `phase6-teaching.mjs` and Q05 check class-scoped comparisons, corrected evidence, blind grading, release and exclusion of private notes. |
| R19 | Q06 and `phase5-family.mjs` check separate assignment permission, consent scope, sibling isolation and withdrawal during export. |
| R20 | Family contact and calendar previews, queued summaries, independent guardian reports and current permissions are exercised in Q06. |
| R21 | Center review, instructor acceptance, enrollment disclosure, branch placement, duties and capacity are exercised in Phases 4–7 and Q07. |
| R22 | Q09 and the billing integration check order ownership, callback retries, gift authorization, retained personal coverage and receipts. |
| R23 | Q08 and `phase6-admin.mjs` cover independent decisions, temporary authority, restricted queues, deduplicated outcomes and revocation. |
| R24 | Phase 6 checks apply revised keys to released evidence once, preserve historical records and reverse on the isolated copy. Instructor material versions remain available to their owner. |
| R26 | Tutor guidance, protected study windows, scoped tool use, proposal review, rejection, explicit approval and a single saved task are covered in Q10. |
| R27 | Instructor drafts require explicit publication. Family summaries use only allowed aggregates. Center notices and timetable changes require current evidence and confirmation. Administrative assistance uses scoped cases or aggregates. |
| R28 | `test/phase8-agent.test.ts` races two deliveries against one remaining tool use. Tutoring and metered tools commit in a single account write. Repeated tools count once. Provider operational estimates and hourly attempt throttles are separate from commercial usage. A blocked reply may still involve provider work but spends no learner credit. |

## Decisions and boundaries

- **D04** Local evidence supports the tested role, consent, classroom and delegation boundaries. Current role and grant checks run again on sensitive operations. Conditional writes protect individual records. Separate storage keys do not form one distributed transaction. Withdrawing permission cannot recall previously delivered messages or downloaded copies.
- **D05** Keep commercial launch closed. Prices, benefits, customer terms, refund and support arrangements require owner approval. Merchant credentials, settlement, live provider quality, hosted delivery and hosted storage verification remain external. Test orders never activate paid access. No prices, account settings or service configuration were changed outside the fixtures.

## Local validation

The checked-in integration runner is unchanged. The new cases run through its existing Phase 5 communication, Phase 6 correction, and Phase 7 instructor, parent, center and administrator entry points. Run from the repository root with Node 24 and Playwright 1.56.1 plus Chromium. Use the configured local browser cache and a disposable artifact directory outside the checkout.

| Check | Evidence |
| --- | --- |
| Source and unit checks | `npm run typecheck -- --incremental false` passed. `npm test` passed 873 tests with zero failures or skips. `npm run audit:source` completed with 11 advisory import candidates. No components were removed. |
| Application | `npm run build` passed. `npm run verify:exam-bank-client` scanned 169 JavaScript assets for 1,539 protected explanations and found no matches. |
| API and persistence | `npm run test:integration -- --core` passed with isolated services. `--phase-2` passed, including publishing, review, scheduling, rights and withdrawal. |
| Browser | With `SAT_BROWSER_TESTS=1` and `SAT_TEST_ARTIFACT_DIR` set, `npm run test:integration` passed separately with `--phase-4`, `--phase-5`, `--phase-6` and `--phase-7`. The checks covered both layouts and themes, keyboard focus, reduced motion, phone, tablet and desktop widths from 320 to 1920 CSS pixels, and 200% CSS zoom. Screenshots of the Gradebook, learner confirmation and billing receipt were inspected. The matrix samples populated screens and specific controls. It does not certify a screen reader or native browser zoom. |

The final review extended the same session check to the prepaid catalog and private order reads. The Study Agent now checks access and relevant evidence again between model rounds. The final build was isolated from ongoing browser runs and compared against this checkout. On that build, the API workers for Phases 2 and 5 passed, including an actual loopback timeout, a replacement allowance during generation, a duplicate retry and stale task approval. The dedicated Chromium billing worker (`node --experimental-strip-types scripts/phase7-admin.mjs billing` with browser tests enabled) passed for both layouts. It denied a mismatched account and a grant withdrawal during catalog publication and order retrieval. Shared authentication, academic content, exam engines, layout and the integration runner were left to their respective owners.

During a parallel rerun of Phase 7, the Dynamic student matching test timed out waiting for “Find a study partner” after “Block and leave” (`test-student-phase7-browser.mjs`, line 254). This step passed in the first suite. The entire Phase 7 Chromium suite passed again on the final build in isolation with the same 20-second timeout. The cause remains unconfirmed. The matching implementation and the test were left unchanged.

This is local Agent 2 evidence. It makes no claim of GitHub workflow success, overall phase sign-off, live financial settlement or production readiness.
