# SAT Studio Phases 1 and 2 verification

Working branch `dev-compined-workspaces` started at commit `021ded68895078b0bfda747990e1e17da30b4d8a`.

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
