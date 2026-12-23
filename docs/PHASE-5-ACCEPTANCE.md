# Phase 5 acceptance

**Open.** The owner specified 23 mandatory Beta requirements and 3 conditional Trial checks. The row definitions, IDs and Trial activation rules are missing from the available attachments and checkout. No official rows have been signed off. No Trial has been enabled for this work. The scenario evidence below is available for mapping once the source is supplied.

Started from `874d232` on `dev-compined-workspaces` and incorporated the concurrent documentation update `cbb7df7` during local validation. The [student journey](PHASE-5-STUDENT-JOURNEY.md), [auth implementation notes](FINAL-AUTH-ONBOARDING-REPORT.md), [roadmap](COMPLETION-ROADMAP.md) and [handoff](CODEX-HANDOFF.md) describe work without an authoritative numbered Phase 5 list. The [32-row acceptance table](PHASE-4-ACCEPTANCE.md) belongs to Phase 4. The counts are from the owner’s instructions. The tracked branch and issue search supplied no row definitions.

## Acceptance status

| Scope | Dynamic | Studio AI | Decision |
| --- | --- | --- | --- |
| 23 mandatory Beta requirements | 0 signed off | 0 signed off | Blocked on the original IDs and descriptions. These are unassessed, not failures. |
| 3 conditional Trial checks | Not run | Not run | No enablement confirmed. Leave disabled. |
| 17 provisional scenarios | 17 passed locally | 17 passed locally | Evidence only. No substitution for the Beta checklist. |

## Provisional scenario evidence

Numbers in the implementation column refer to the original 17 scenarios in order. Dashes in the ID column reserve the official mapping until the source is supplied. “Shared” means the same API or pre-login flow serves both layouts and is counted once. Browser checks use Chromium, fictional accounts and isolated local services. Each test name refers to a file in `scripts/` with the `.mjs` extension unless stated otherwise.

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

## Reading the results

- Shared API checks exercise the server independently of the active layout. Public registration, verification, recovery and administrator provisioning happen before a workspace is selected.
- Each mode exercised a student diagnostic, guided plan review, approval, calendar completion, tutor handoff and persisted score history. A separate run checked credentials with two sessions and a failed write. Chromium opened a new session after changing the password, confirmed appearance persisted, verified the new email and checked for unchanged study data.
- The role checks used invitations and approvals against disposable local records. In both layouts an instructor applicant was denied teaching settings until an administrator approved the exact pending request. The same verified account then reached classroom creation with its completed setup preserved. Pending connections had no shared data. Repeating a request left one relationship. Approving a parent did not share assignments. Approving a center connection did not transfer a classroom.
- A commercial fixture verified adaptive plan quota exhaustion, exact retries and rejection of direct generated-task writes after plan restrictions changed. With the allowance exhausted in Studio AI and the feature excluded in Dynamic, each browser saved a manual task and read it back after reloading.

## Persistence and recovery

- The tab draft explicitly allows registration fields and excludes passwords, verification links, photo bytes and consent. Verified setup compares account, role, revision and stage before accepting a recovered response. Conflicting updates still require a reload.
- Student guidance distinguishes self-reported results and observed answers. Applying a new generated schedule uses the existing adaptive plan entitlement. Saved tasks remain available for manual scheduling and completion.
- Background circles use the existing visual effects preference and animation entitlement for students. Defaults, active exam surfaces and stored appearance revisions are preserved.
- Settings requires the active account header and current password. An email change also requires a fresh code from the new mailbox and disconnection of a linked Google identity. Only a conditional account write activates the new address. Retired or incomplete email lookups cannot authorize identity or relationship actions. A successful credential change invalidates all existing sessions.
- The account ID, study history, permissions and commercial records stay in place. No schema migration or account backfill is required. Email reservation and account storage are separate conditional operations. An interrupted storage service may leave a reserved but unusable address requiring reconciliation.

## Local checks

- Both browser workers exited successfully. The core run included the 98-question SAT, compact exam, interrupted exam recovery, classroom assignments, backup restore, consent and role changes. The second worker included all eight non-student first-use journeys. The final manual-planner assertions were verified separately on the rebuilt application.
- The local core worker took about 22 minutes while sharing resources with other tests and builds. The GitHub browser job has a 20-minute limit. Its actual runtime and status remain unverified.

- TypeScript with incremental compilation disabled and the production Next.js build passed. The asset scan checked 147 JavaScript assets for 1,539 private answer explanations.
- The student workspace sweep recorded 1,024 viewport checks across both designs and themes. Tablet inspection found decorative artwork overlapping dashboard content. After the CSS correction a separate production build passed the asset scan. Six focused checks covered both designs at 320, 820 and 1,440 px with no horizontal overflow. The full sweep ran against the earlier CSS.
- All 791 unit tests passed, with zero failures and skips. The first run flagged the source register after a diagnostic display helper changed. Regenerating the register changed only that file’s digest. No question or answer changed.
- The dependency audit reported zero vulnerabilities. The source audit reported 11 advisory candidates for manual review.
- Focused Phase 5 HTTP and Chromium checks passed in both modes, including concurrent credential changes in the HTTP fixture, four legacy setup paths and eight current setup paths. Center approval updates the submitted organization details and revision before setup completes.
- The classroom role checks covered the four non-student workspaces with keyboard navigation, persisted display settings, light desktop and dark phone layouts. Separate coverage verified 200% zoom, reduced motion, offline and conflicting changes, revocation, authorization during exports and password recovery in both modes.
- Chromium local authentication passed with 53 mail-policy cases, private outbox delivery, verification, resend, reset and invalidation. A connection reset in the first run exposed an unhandled Playwright error. The session-read handler now retries connection resets only on GET and records a sanitized failure if inspection cannot finish.

## Reproduction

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

## Release decision

Keep Phase 5 open. Attach the official rows, map each one to the evidence above, test remaining gaps and confirm any Trial enablement before running conditional checks. Hold the batch for the authorized branch until mandatory coverage is established. GitHub `quick`, `security`, `test` and `browser-acceptance` must then pass on the exact published revision. Phase 6 has not started. No deployment or external delivery was performed.
