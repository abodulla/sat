# SAT Studio Phase 8 acceptance

**Scope.** Local regression on `dev-compined-workspaces` from `b74cbf8805af22ce2605ede0ce34b5630aa619f4`. [Baseline CI](https://github.com/abodulla/sat/actions/runs/52315576323) passed four jobs for that input. The final commit and its own validation run belong in the handoff. No deployment, hosted write or external delivery was performed. Invitations, staff approval, checkout and community restrictions remain in effect.

## Integration

The branch contains `9ab81c5` for consent, classroom release, access and AI, and `ca046d0` for student continuity. The changes since then include `fc65420` for partner conflicts, accessibility and performance, `3699b58` for reflow and theme initialization, `067bd27` for forced colors and announcements, and `b74cbf8` for guidance, planner access and navigation. This batch extends recovery and registers the standalone UI checks with the integration workers.

The seven rows follow the numbered areas in [BETA_STATUS.md](../BETA_STATUS.md). A local pass applies to the tested behavior. Shared public screens, server races and storage checks run once where both layouts call the same implementation.

| Task | Dynamic | Studio AI | Evidence |
| --- | --- | --- | --- |
| 1 Identity | Pass | Pass | Twelve public routes, Help, invitation and verification, recovery, onboarding, role destinations and switching |
| 2 Learning | Pass | Pass | Student bank, practice, bookmarks, guesses, mistake recovery, study plan, calendar, score chart and analytics |
| 3 Lessons, exams and inventory | Pass | Pass | Geometry, video, library, vocabulary, full and compact exams, accommodations, review and protected content |
| 4 Instructor | Pass | Pass | Enrollment, authoring, assignments, gradebook, release, reports, schedule, teaching assistance |
| 5 Family and center | Pass | Pass | Parent grants, sibling separation, calendars, gift simulation, branches, rosters, rooms, delegation, capacity, forecasts and withdrawal |
| 6 Administration and community | Pass | Pass | Grants, correction and reversal, audit, cases, moderation, usage, licensing, monitoring, recovery and internal communications |
| 7 Assistance, language and access | Pass | Pass | Tutor, agent, study partners and battles, keyboard, English dates, light and dark themes, layout persistence and Help |

## Critical checks

| ID | Dynamic | Studio AI | Local checkpoint |
| --- | --- | --- | --- |
| Q01 | Pass | Pass | Local auth and onboarding, interrupted invitation, role isolation |
| Q02 | Pass | Pass | Private outbox, invalid, expired and reused links, session revocation, provider failure and cancellation |
| Q03 | Pass | Pass | Phase 3 replay and offline grading, mode switch and deduplication |
| Q04 | Pass | Pass | Core and Phase 3 exams, two sessions at extended expiry, autosave recovery, one receipt and protected answers |
| Q05 | Pass | Pass | Phase 8 classroom release, exhausted allowance, held feedback, recipient overlap and concurrent follow-up |
| Q06 | Pass | Pass | Family withdrawal during export and generation, independent guardians and siblings |
| Q07 | Pass | Pass | Branch and instructor authority, final seat race, stale edits and revoked staff |
| Q08 | Pass | Pass | Independent grants, correction, regrading, replay, reversal and audit |
| Q09 | Pass | Pass | Simulated callbacks and refunds, personal, gift and sponsored expiry, retained history |
| Q10 | Pass | Pass | Timeout, denied and repeated requests, revoked access, manual fallback, stale proposals and metering |
| Q11 | Pass | Pass | Private preview, restore, reload and undo, five-role reconciliation, denial and rollback |

[Student and public checks](PHASE-8-AGENT-1-ACCEPTANCE.md), [cross-role checks](PHASE-8-AGENT-2-ACCEPTANCE.md) and [recovery measurements](PHASE-8-AGENT-3-ACCEPTANCE.md) include the detailed assertions and their limits. Q11 recovered all 641 confirmed keys in 246 ms and verified rollback in 195 ms in the API drill. Both withdrawn grants and the invalidated session stayed denied.

## Workflow reconciliation

| IDs | Traceable evidence |
| --- | --- |
| R01–R04 | Agent 1 rows for discovery, publishing and Help, identity and setup |
| R05–R08 | Agent 1 rows for daily study, resources, Geometry Lab and practice |
| R09–R12 | Agent 1 rows for assessment, mastery, progress and continuity |
| R13–R18 | Agent 2 rows for staff approval, delegation, material versions, release, scheduling and grading |
| R19–R24 | Agent 2 rows for family consent and delivery, centers, orders, privileged review and corrections |
| R25 | **Unverified.** The original workflow register entry containing the scenario and acceptance criteria is missing. Agent 2 goes from R24 to R26. Searches of the branch, its tracked history, test contracts, supplied instructions and repository issues and PRs found no definition. |
| R26–R28 | Agent 2 rows for protected tutoring, scoped assistance and atomic commercial usage |

The 27 documented workflows have evidence in both layouts or their shared contracts. The [Phase 5 register](PHASE-5-ACCEPTANCE.md) still blocks F05 pending independently reviewed SAT dates. Synthetic reminder tests cannot approve a calendar. [Phase 6](PHASE-6-ACCEPTANCE.md) and [Phase 7](PHASE-7-ACCEPTANCE.md) record 20 and 25 passing rows respectively.

## Decisions

| Decision | Status | Remaining evidence |
| --- | --- | --- |
| D01 Identity | HOSTED VERIFICATION REQUIRED | Real mailbox, Google redirects, factors, session lifecycle and administrator enrollment |
| D02 Content and rights | HUMAN APPROVAL REQUIRED | Independent solutions, fairness, accessibility, calibration, provenance, licenses and approved dates |
| D03 Saved work and exams | HOSTED VERIFICATION REQUIRED | Multi-device writes, timing, expiry and persistence on intended private storage |
| D04 Permissions | HOSTED VERIFICATION REQUIRED | Cross-campus roles, revocation and concurrent requests on hosted storage |
| D05 Plans and AI | HOSTED VERIFICATION REQUIRED | Provider reliability, quality and metering, merchant sandbox reconciliation, owner-approved terms, benefits and prices |
| D06 Accessibility | HUMAN APPROVAL REQUIRED | Representative users, physical devices, native assistive technology and high contrast |
| D07 QA | LOCAL PASS | Defined cases only. R25 needs the original register row. Require four successful jobs on this commit for checkpoint sign-off. |
| D08 Recovery | HOSTED VERIFICATION REQUIRED | Independent backups, write fencing, restore, reconciliation, rollback, delivery isolation and recovery targets |
| D09 Staffing | HUMAN APPROVAL REQUIRED | Named support, moderation, escalation, incident response and review owners with confirmed coverage |

## Validation and findings

**Local result.** Dynamic and Studio AI each passed 11 of 11 critical journeys and all seven task areas. Clean install, non-incremental typecheck, production build, source audit, content check and production dependency audit completed. All 879 unit tests passed with no skips. No production dependency vulnerabilities were reported. None of 1,539 private explanations appeared in 175 browser JavaScript assets. Local auth passed 53 policy checks plus Chromium sign-up, reset, session and device journeys. Both the API-only and browser-enabled `--all` commands passed. The final browser recovery drill restored 644 of 644 confirmed keys in 477 ms and verified rollback in 504 ms.

**Recommendation.** Ready for private staging review once all four validation jobs pass on the same revision. No reproducible P0, P1, P2 or P3 defect remains open in this scope. R25 is an evidence gap. The hosted and human decisions above remain release gates. This review grants no deployment, registration, community or payment approval.

- Local Node 22.24.0, locked dependencies and Playwright 1.56.1. The CDN returned 403. Cached Chromium 141 handled headless checks. Its shell ignored profile zoom. System Chromium 156 supplied the full browser for native 200% zoom with a measured 680 CSS px viewport at 1360 px. Assertions were preserved.
- [UI evidence](PHASE-8-UI-QUALITY-ACCEPTANCE.md) includes the earlier Firefox, WebKit, Orca and axe runs. The earlier initial JavaScript measurement fell from 602,860 to 554,672 gzip bytes. Those measurements were not repeated. Current Chromium coverage includes responsive navigation, forced colors, focus, the planner, partner conflict, chart labels and role filters.
- The advisory audit lists five unreferenced presentation components (Badge, ProgressBar, FilterBar, PublicFeatureCard and TabBar), four unmounted academy panels (Insights, Mastery, Mistake and Recovery) and two unmounted exam views (ExamBlueprintPanel and ExamJourney). No incoming imports or route registrations were found. These are cleanup candidates. The active study and exam flows have separate entry points. No files were removed.
- Structural review matched 2,046 records, 37 files and 1,297 current questions. The 144 legacy records without rights declarations are unresolved. Structural checks grant no academic or legal approval.

### Defects closed in this batch

| Severity | Count | Finding and regression |
| --- | ---: | --- |
| P0 | 0 | None identified |
| P1 | 1 | Failed restores could expose the wrong undo after a later matching edit. A conditional write now binds the checkpoint to one restore. The interrupted-write API regression checks this sequence. |
| P2 | 3 | Daily snapshots accepted unknown versions. The verifier and compatibility tests cover legacy, v1 and rejected versions. Standalone UI suites were missing from CI. The integration workers now invoke all five UI modules. The document continued smooth scrolling when reduced motion was requested outside the student layout. The root rule covers every role and the keyboard test verifies both computed behavior and position. |
| P3 | 1 | The restore warning incorrectly described completed practice as replaced. It now distinguishes editable records from preserved attempts and exams. |

The initial navigation sweep reproduced a 300 px final scroll position against initial readings of 0 and 2 px on separate pre-fix runs. The revised production build passed all 292 combinations of 73 destinations, two layouts and two themes at eight widths. The 1,024-case student matrix is a separate, overlapping check. No new route or redesign was needed.

## Reproduction

Run from a clean checkout with Node 22.18+ and the browser prerequisites in [validate.yml](../.github/workflows/validate.yml). Use fresh storage and separate artifact directories. The two integration workers share only the completed read-only production build. The core worker runs the full-store drill, Phases 5–7 and the staff UI checks. The second worker runs Phases 2–4 and the isolated Phase 8 browser worker. The local-auth suite separately invokes Phase 8 registration.

```sh
npm ci
tools="$(mktemp -d)"
npm install --prefix "$tools" --no-save --package-lock=false playwright@1.56.1
ln -s "$tools/node_modules/playwright" node_modules/playwright
node node_modules/playwright/cli.js install --with-deps chromium
npm run typecheck -- --incremental false
npm test
npm run review:content
npm run audit:source
npm audit --omit=dev --audit-level=high
npm run build
npm run verify:exam-bank-client
SAT_TEST_ARTIFACT_DIR="$(mktemp -d)" npm run test:local-auth -- --require-browser
npm run test:integration -- --all
SAT_BROWSER_TESTS=1 SAT_TEST_ARTIFACT_DIR="$(mktemp -d)" npm run test:integration -- --all
```
