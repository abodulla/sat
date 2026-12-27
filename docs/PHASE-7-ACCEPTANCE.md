# Phase 7 combined acceptance

The integration starts at `4c4b480` on `dev-compined-workspaces`. It includes the [student and instructor](PHASE-7-AGENT-1-ACCEPTANCE.md), [administrator](PHASE-7-AGENT-3-ACCEPTANCE.md) and [parent and center](PHASE-7-AGENT-2-ACCEPTANCE.md) changes. Those reports describe earlier revisions. Use the combined checks below for the integrated application.

## Reproduce

Use Node 22.18 or newer, locked dependencies and the Playwright 1.56.1 Chromium installation specified in the validation workflow. Run from the repository root.

```sh
npm run build
npm run verify:exam-bank-client
npm run test:integration -- --phase-7
SAT_BROWSER_TESTS=1 SAT_TEST_ARTIFACT_DIR="$(mktemp -d)" npm run test:integration -- --phase-7
```

The full suite and the core CI worker each include the dedicated Phase 7 command when run separately. It starts with a fresh login and isolated storage. The instructor cases use released work from the teaching fixture. The administrator cases run in a separate process so they can restart the server and verify persistence. A failed worker fails the parent command.

The root document hosts the workspace through login and in-app navigation. It allows same-origin microphone requests. The tutor still requires consent and a browser grant. The test uses Chromium's synthetic audio device with the real response header. Other routes keep the microphone disabled. Signed-in Help uses the server-selected audience and discards earlier updates on denied access.

## Acceptance matrix

Paths below refer to scripts in `scripts/`. The two columns refer to local checks on the same build, with shared API checks and mode-specific browser journeys.

| ID | Check | Test | Dynamic | Studio AI |
| --- | --- | --- | --- | --- |
| S16 | Reject a proposal, approve once, verify saved work, usage limits and outage guidance | test-student-phase7-browser | PASS | PASS |
| A03 | Edit, delete and confirm handwriting, exclude active exams | test-student-phase7-browser, phase7-student-api | PASS | PASS |
| A04 | Require consent, deny permission, type, grant, discard, stop and delete a transcript | test-student-phase7-browser | PASS | PASS |
| A12 | Match two willing learners, withdraw, report and block privately | phase7-student-api, test-student-phase7-browser | PASS | PASS |
| A13 | Resume a battle after reload, reject stale answers and keep identities private | phase7-student-api, test-student-phase7-browser | PASS | PASS |
| I17 | Limit citations to authorized class work, edit, discard and explicitly publish drafts | phase7-instructor | PASS | PASS |
| T06 | Approve anonymous questions, reject unauthorized reviews, report and block | phase7-instructor | PASS | PASS |
| P11 | Preview overlapping gifts, retry a callback and preserve sharing permissions | phase7-parent-center | PASS | PASS |
| F12 | Schedule, edit, cancel and retry delivery once | phase7-parent-center | PASS | PASS |
| C15 | Confirm a batch, recover an interrupted write and preserve personal coverage on expiry | phase7-parent-center | PASS | PASS |
| C16 | Link drafts to reports, require confirmation and reject stale suggestions | phase7-parent-center | PASS | PASS |
| L16 | Deduplicate enrollment, deduct existing coverage and leave seat records unchanged | phase7-parent-center | PASS | PASS |
| AD07 | Review private cases, redaction, appeals and suspension during exams | phase7-support | PASS | PASS |
| AD14 | Compare effective plans, expiry, history and preserved coursework | phase7-billing | PASS | PASS |
| AD15 | Reconcile failed, duplicate and delayed callbacks with receipts | phase7-billing | PASS | PASS |
| AD16 | Verify usage during outages, duplicate requests and quota limits | phase7-support | PASS | PASS |
| AD18 | Check outages, fallbacks, ownership and recovery | phase7-operations | PASS | PASS |
| AD19 | Restore isolated records, respect later revocations and rehearse rollback | phase7-operations | PASS | PASS |
| AD20 | Approve Help notices and compare visible messages with each authorized feed | phase7-operations, phase7-layout | PASS | PASS |
| X11 | Compare draft family prices without changing public offers | phase7-billing | PASS | PASS |
| X12 | Replace period estimates without granting seats | phase7-billing | PASS | PASS |
| X13 | Redact reusable replies, approve independently and review before sending | phase7-support | PASS | PASS |
| X14 | Approve private incident updates and check recovery without public delivery | phase7-operations | PASS | PASS |
| X15 | Compare English explanations, versions, safety, estimated costs and failures | phase7-support | PASS | PASS |
| X16 | Require an owner, deadline and evidence before closing actions | phase7-operations | PASS | PASS |

## Local verification on 27 December 2026

Dynamic and Studio AI each passed 25 of 25 requirements. Node 24.24.0, Next.js 15.5.29, Playwright 1.56.1 and Chromium 141.0.7390.37 were used. Type checking, the production build, 868 unit tests with no skips, 14 local authentication checks and the complete API integration suite passed. The client scan checked 169 browser assets against 1,539 protected explanations. The production audit reported no known vulnerabilities. The source audit listed eleven advisory candidates.

The dedicated Phase 7 browser run passed in both modes. The student checks also passed a focused rerun after integrating the extra consent and disposal assertions from `4c4b480`. Its header rules matched the tested build. Separate browser sessions exercise denial and simulated capture. Denying or discarding sends no recording. Stopping and transcribing sends exactly one. The one-use plan rejected a second transcription with HTTP 429. The Help checks compare administrator, center and student content with their authorized responses, including retry after denial.

Browser coverage includes both themes, reduced motion, keyboard controls, 320–1920 CSS pixels and 200% CSS zoom. The complete earlier-phase browser regression suite is reserved for CI on this revision. The local full Chromium profile could not create its singleton socket. Phase 7 and authentication used the pinned headless shell.

## Recovery layout follow-up

[Validation of the first integration build](https://github.com/abodulla/sat/actions/runs/52122289880) reported page overflow during Studio AI recovery in dark mode at 1366 pixels and 200% CSS zoom. The backup metrics exceeded their grid and the page title overlapped the content. The metrics now adapt to the card width, and the admin search control adapts to the space left by the sidebar. The browser test still checks full page width and also checks the title and metrics independently.

The revised production build, protected-content scan and focused administrator operations suite passed locally in both modes and themes. The zoomed recovery screenshot was inspected. Use the validation run on the new revision for final status.

## Scope

All accounts, media completions, charges, deliveries and recovery records are isolated fixtures. No live provider quality, production restore, public community access or checkout is certified. Registration remains invitation-only. Phase 5 F05 still requires independently reviewed SAT dates. Formal sign-off requires all four validation jobs on the exact candidate.
