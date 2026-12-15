# SAT Studio workspace review

This review covers the changes from [855ff1d](https://github.com/abodulla/sat/commit/855ff1d50fc15fb5d4c8dde6a0dda9b9d93b0f8f) applied to `dev-compined-workspaces` at `b1d25c4`. The combined branch retains both student workspace designs, saved appearance preferences, account-scoped requests, sign-in and onboarding, and plan eligibility checks. The public site already included Help, pricing, terms, privacy and refunds.

## Where to go

The public routes are `/`, `/digital-sat`, `/students`, `/teachers`, `/families`, `/resources`, `/about`, `/help`, `/pricing`, `/privacy`, `/terms` and `/refunds`. Help groups account recovery, personal study, consent and billing questions in one searchable place. It is linked from the public site and sign-in, and available from the sidebar, top bar and keyboard search in all five workspaces. Support links use the configured contact when available. A separate contact shell would duplicate that path.

| Role | Menu entries | Key changes |
| --- | ---: | --- |
| Student | 23 | Next action before analysis, earlier checklist, question bank handoff, calculator under SAT Resources, pending enrollment status and access to personal backups |
| Instructor | 13 | Compact overview with pending enrollment and feedback counts, direct classroom controls and shorter settings |
| Parent | 8 | A selected learner follows the parent across views. Each new screen fetches current permissions. Assignment summaries require separate student consent. |
| Learning center | 9 | Existing classes precede the proposal form. Instructor connections and individual classroom approvals remain separate. |
| Administrator | 15 | Distinct primary and delegated authority, account storage status and focused staff review |

The 68 entries are role menu positions. Help is shared outside each menu. Signed-in destinations use the existing workspace router. Further breakdown into separate pages would duplicate tools already available from a task or its detail view.

## Data boundaries

- The teacher list groups by the existing opaque per-student identifier and falls back to a single room per group when unavailable. Only approved rooms provide an entry button. Both enrollment paths use the center disclosure.
- Choosing a different family screen retains only the selected link ID in the account-keyed workspace. A failed consent fetch displays no learner details. The selector is reconciled to currently approved links.
- Profile & Settings keeps JSON and score exports, confirmed JSON imports and daily snapshot recovery together under Data & recovery. The two restore paths have different active-exam behavior. See [dashboard contracts](DASHBOARD-WORKSPACES.md).
- The simulator describes its own timing and recovery window. The exam runner, question content, answer keys and scoring are unchanged. The timed math tools and study calculator are separate.
- No changes to provider credentials, local mailbox policy, approval or consent endpoints, checkout gates, billing records or callback verification.

## Remaining launch checks

The [existing launch notes](PHASE-10-LAUNCH.md) document planned offers. The owner must confirm the offer, benefits, legal and refund wording, operating support address and fulfillment arrangements before any live opening. Paymob stays closed to live purchases. Confirm merchant access, hosted callback verification, reconciliation and refunds with authorized provider access before launch. A test order cannot grant live access.

Hosted verification, recovery and invitation delivery need a configured sender and authorized delivery test. AI coaching needs a configured provider and a live check. Hosted storage, restore drills, monitoring and operational readiness remain separate checks. Isolated fixtures use loopback services. They cannot establish production availability.

The Cloud network disallowed direct requests to the College Board and Khan Academy. The simulator numbers were checked against the implemented blueprint. Recheck [College Board structure](https://satsuite.collegeboard.org/sat/whats-on-the-test/structure), [Bluebook](https://satsuite.collegeboard.org/practice/practice-tests/bluebook) and the external resource links from an allowed network before publishing.

## Local evidence

Use the locked dependencies and Playwright setup in `.github/workflows/validate.yml`. All accounts, payment callbacks, messages, storage, AI responses and local mailbox data in these tests are disposable. Keep screenshots and logs outside the repository.

| Check | Local result |
| --- | --- |
| `npm run typecheck -- --incremental false` | Passed |
| `npm audit --omit=dev --audit-level=high` | No known vulnerabilities reported |
| `npm run audit:source` | Completed with 11 advisory candidates. No source was removed based on this scan. |
| `npm test` | 503 passed |
| `npm run test:local-auth -- --require-browser` | Passed 53 policy cases, HTTP and Chromium verification, resend and reset checks |
| `npm run build` | A clean production build passed with 11 existing CSS compatibility warnings. |
| `npm run verify:exam-bank-client` | 113 browser assets checked against 247 private explanations |
| `npm run test:integration` | Passed with isolated Redis, email, model and Paymob fixtures |
| Browser-enabled integration | Passed in Chromium across 12 public routes, 68 role menu entries, shared Help and the full account, study, classroom and payment journeys |

For browser acceptance set `SAT_BROWSER_TESTS=1` and point `SAT_TEST_ARTIFACT_DIR` at a temporary directory before running `npm run test:integration`. The page sweep covers public links, in-page anchors, role-specific navigation, light and dark themes, search and all 12 Help shortcuts. The deeper tests cover the 98-question and compact exams, personal records, restoration, classroom workflows, permissions and simulated billing.

The first page sweep found a mobile overflow in Score Progress. A populated results table expanded the page to 577 px at a 360 px viewport. The table now scrolls within its own labeled, keyboard-focusable region. Selecting Add to study plan from a completed exam opens the unscheduled task list, leaving the student in control of the date.

The student workspace tests recorded 512 viewport checks across AI Workspace and Dynamic Workspace in both themes, including switching designs with a question in progress. The browser checks used phone widths of 320, 360 and 390 px, an 820 px tablet, an 1100 px laptop and a 1440 px desktop. Screenshot review covered the family permissions preview, Help, classroom lists, all five overviews and a populated results table. At 320 px two instructors with the same long name remain distinct, with entry available only for an approved classroom. Browsers now load the existing SVG tab icon directly, avoiding a failed default icon request.

The browser tests also check the exact saved lesson attempt and removal of the last vocabulary card. They compare the complete learner record before promotion, after promotion and again after signing in. A stale test originally compared the final account against its state before the lesson.
