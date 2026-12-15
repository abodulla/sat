# SAT Studio Phases 1 and 2 verification

Working branch `dev-compined-workspaces` started at commit `021ded68895078b0bfda747990e1e17da30b4d8a`.

**Phase 1 and Phase 2 passed the development acceptance gates. Phase 3 is ready to begin on the development branch.** The full validation workflow for implementation commit `7437c8fa18cde2c9c5aa07833a91b54101534508` passed `test`, `security` and `browser-acceptance`. Hosted operations and paid launch have separate gates listed below. [GitHub Actions run #1372](https://github.com/abodulla/sat/actions/runs/49561953072) · [All implementation files changed](https://github.com/abodulla/sat/compare/021ded68895078b0bfda747990e1e17da30b4d8a...7437c8fa18cde2c9c5aa07833a91b54101534508)

## Phase 1 · CI stabilization and platform audit

The starting commit passed the static, unit, build, API integration and security checks. Chromium acceptance failed during the pre-promotion workspace comparison. A legacy workspace may omit the vocabulary collection until the first save. The browser added, reviewed and removed a card in local UI state, then closed before the debounced workspace write reliably reached storage. The browser regression waits for successful writes and reads the returned workspace independently after adding, reviewing and removing the card. The promotion check still requires an explicit empty list after deletion and compares the remaining learning records. A unit test covers backup parsing for both the omitted field and an explicitly empty list. [Starting GitHub Actions run #1365](https://github.com/abodulla/sat/actions/runs/48759721647)

The [platform audit](PHASE-1-PLATFORM-AUDIT.md) and [feature inventory](PHASE-1-FEATURE-INVENTORY.csv) track the eight public pages, five role workspaces, their controls and remaining operational dependencies.

Classroom and consent requests now carry the displayed account context. Stale tabs receive a conflict before the server reads or writes records under the current cookie. Passive message reads leave unread state intact. The [account and security audit](PHASE-1-ACCOUNT-SECURITY.md) lists the affected routes, account tests, and hosted boundaries.

## Phase 2 · Student workspace parity

Both designs use the same role-authorized destinations and account-keyed workspace content. AI Workspace uses its sidebar and shared page views. Dynamic Workspace uses grouped navigation, a reorganized overview, and layouts for the exam catalog and Question Bank that adapt independently to available space. The timed exam view keeps the active attempt and save controls in a shared focused presentation. The exit menu explains where to change the workspace design after saving and returning to the workspace.

The [student verification report](STUDENT-WORKSPACE-VERIFICATION.md) describes the viewport and theme matrix and the captured browser artifacts.

## Change references

| Change | Repository files |
| --- | --- |
| Vocabulary save and legacy regression | `scripts/test-platform-pages-browser.mjs`, `scripts/test-integration.mjs`, `test/vocabulary.test.ts` |
| Account data protection and instructor inbox | Classroom, consent, notification and backup routes under `app/api/`, origin checks in `lib/http.ts`, and affected signed-in callers under `features/` and `components/` |
| Student layout and keyboard behavior | `features/dynamic/DynamicWorkspaceShell.tsx`, `features/dynamic/dynamic-pages.css`, `features/studio/CommandPalette.tsx`, `features/exams/ExamSessionHeader.tsx` |
| Browser matrix and state-preservation evidence | `scripts/test-student-workspaces-browser.mjs`, `scripts/test-student-completion-browser.mjs`, `.github/workflows/validate.yml` |

The [vocabulary repair](https://github.com/abodulla/sat/commit/ddec994fbc694a4ee0bae80cf946bfb89ffb9baf) triggered [run #1366](https://github.com/abodulla/sat/actions/runs/49558231289). The [branch validation history](https://github.com/abodulla/sat/actions/workflows/validate.yml?query=branch%3Adev-compined-workspaces) lists subsequent runs. Match the full commit SHA when reviewing results. The browser job records its SHA, run link, attempt, and status in the run summary and in `verification.md` inside the `sat-browser-artifacts` archive.

## Verification results

| Command | Local result |
| --- | --- |
| `npm ci` | Passed with the workspace npm cache. |
| `npm run typecheck -- --incremental false` | Passed after preserving the timed quiz request's timeout option. |
| `npm run audit:source` | Passed. The scan reported 12 advisory unused-component candidates. |
| `npm audit --omit=dev --audit-level=high` | Passed with zero reported vulnerabilities. |
| `npm test` | 481 passed. |
| `npm run test:local-auth -- --require-browser` | Passed on retry, including Chromium registration, email verification, password reset and session invalidation. |
| `npm run build` | Passed on `7437c8f`. |
| `npm run verify:exam-bank-client` | Passed on `7437c8f`. The scan checked 101 browser JavaScript assets for 247 private answer explanations. |
| `npm run test:integration` | Passed on `32a0311` with isolated accounts and service fixtures. |
| Browser-enabled `npm run test:integration` | Passed the full suite in Actions on `7437c8f`. The local matrix also passed all 512 viewport checks on `4bf7732` before the instructor selector and compact navigation follow-ups. |

[Run #1369](https://github.com/abodulla/sat/actions/runs/49559041917) on `32a03119f75237b42e319741955e3b35e70f99c8` passed the test and security jobs. Its browser job passed the local-auth suite in Chromium, the production build, and the private exam-asset scan before the new navigation drawer check failed. The [motion correction](https://github.com/abodulla/sat/commit/4bf77323715e1e6fd1da12720dc785949ffea283) is exercised by [run #1370](https://github.com/abodulla/sat/actions/runs/49560468285).

Run #1370 passed all 512 student viewport checks and the public route checks. Its instructor check exposed that re-selecting the current classroom cleared the room detail without triggering a reload. The [classroom selector fix](https://github.com/abodulla/sat/commit/a3bce00a6b076b8ad4379e64983816fec6a0d228) keeps the selected room and its inbox mounted. Screenshot review also found the Dynamic tab labels touching at 820px. The [compact navigation fix](https://github.com/abodulla/sat/commit/7437c8fa18cde2c9c5aa07833a91b54101534508) gives each tab room for its label and adds checks at 820px and 360px. [Run #1372](https://github.com/abodulla/sat/actions/runs/49561953072)

Run #1372 exercised all five roles, 12 public routes, and both student designs at four widths in both themes. It completed the vocabulary and classroom persistence checks, the adaptive planner and profile draft checks, and both the full-length and compact exam journeys. The browser artifact contains 407 files, including the viewport matrix, individual screenshots, interaction captures and `verification.md` with the exact revision and run. [Browser job](https://github.com/abodulla/sat/actions/runs/49561953072/job/152603980415) · [Screenshot and test artifact](https://github.com/abodulla/sat/actions/runs/49561953072/artifacts/16892896222)

## Hosted verification

The application and browser tests use disposable accounts, loopback services, and isolated provider fixtures. The hosted checks still require a separately authorized staging environment with designated accounts and storage.

| Surface | Hosted evidence required |
| --- | --- |
| Identity and email | Delivery of verification and reset links, plus secure-cookie and origin checks through the staging proxy |
| Storage and recovery | Authorized classroom file round trip and an isolated restore drill using the intended storage provider |
| AI services | Authorized Tutor and Study Agent sessions using designated staging credentials |
| Billing | Approved pricing, sandbox payment, signed callback, receipt, reconciliation and refund |
| Content governance and support | Item rights and academic review, approved policy pages and a monitored support channel |

All account and recovery evidence concerns SAT Studio records. Hosted billing and checkout readiness require separate approval. [Beta release runbook](SAT-BETA-RELEASE-RUNBOOK.md)
