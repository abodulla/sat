# SAT Studio Phase 8 acceptance

## Phase 8A design integration on 3496e6a

The signed-in overviews use the supplied 1440 × 960 desktop frames. The Dynamic file and AI offline reconstruction were decoded locally, including layer dimensions, fonts and colors. The original AI cloud design returned HTTP 403. The ten AI renders establish the offline comparison only. Each role was also checked against the corresponding original image or background. Keep the design archive, comparison sheets and test captures outside the checkout.

The app bar is 76 px tall at the reference width. The default Dynamic navigation is 252 px wide. The AI rail reserves 80 px, with a 320 px sticky assistant. A mobile inline assistant returns focus to its trigger on dismissal. Both modes use the bundled Inter variable font on overviews. The ribbon, folds, 21 other overview assets and two student backgrounds already exist in the project. The math and weekly goal diagrams use inline SVG. Appearance settings and reduced motion remain independent of layout and theme.

| Workspace | Integrated behavior |
| --- | --- |
| Student | Default order puts score and tasks together, with tasks first in AI. Quick actions and up to five direct classroom assignment links precede secondary study details. Custom ordering and hiding still use saved section IDs. An unfinished personal tutor question can survive reload in account-scoped tab storage. |
| Instructor | The clocktower leads into later classes, lesson materials and feedback. Performance comes from recorded submissions. Class setup and enrollment remain available in teaching details. |
| Parent | A connected learner controls the selected score, section meters, agenda, released feedback and authorized totals. The family assistant keeps drafts in memory within the current consent scope. |
| Learning center | The hero summarizes shared activity across the center. The branch filter controls availability. A horizontal mobile branch list leads to four hourly slots, including continuing reservations. Checking availability opens scheduling without booking. |
| Administrator | Queue ownership and the unassigned filter lead to the case workflow. Sign-in counts and a storage read are labeled separately. See [measurement dependencies](DASHBOARD-WORKSPACES.md) for unavailable platform metrics. |

### Comparison and verification

The production build and browser suites use disposable local accounts. Use `SAT_BROWSER_TESTS=1` and set `SAT_TEST_ARTIFACT_DIR` outside Git. The core worker includes `--overviews`. It writes per-viewport PNGs, full pages at 390 and 1440, and `matrix.json` with independent required and supplementary arrays. The phase-2 worker includes `--phase-8-ui` and writes the signed-in destination matrices. Count the populated overviews within the existing required matrix.

The implementation keeps full role navigation, area tabs, Help, account, save and sign-out controls. It uses live authorized values and empty states. Longer records, four-hour schedules, permissions, guided replies and secondary workflows can extend below the design frame. The beta stays invitation-only with checkout and community closed.

Local checks on Node 24.22.3 with locked dependencies passed typechecking, 900 unit tests, the production build and a scan of 175 browser assets for 1,539 private explanations. The source audit reported 12 advisory candidates. Local authentication passed with 53 mail policy cases. A separate six-assignment fixture checked five visible links at 320, 390, 768, 980 and 1440 px in both modes, including direct navigation to the second and fifth assignments. The full browser matrices and visual comparisons are reported separately in the external evidence bundle.

## Historical Phase 8A combined overview review

The local candidate builds on `4f2157a41bac51100de3ec3ae6934ad17be8e9fd` on `dev-compined-workspaces`, with the navigation and recovery work from `2152ab4` and the overview redesign from `88b0551`. The verification package identifies the local commit. Older results below describe their own revisions.

| Workspace | Dynamic comparison | AI comparison |
| --- | --- | --- |
| Student | The default focus and target row precedes tasks, topic evidence and shortcuts. Saved card order, hiding and reset keep the two defaults distinct. | The separate focus banner, weekly goal, illustrated background and study guidance remain visible. The assistant switches to guided responses with the provider off. |
| Instructor | The clocktower, next class, two illustrated later classes and grading queue follow the reference. A class without recorded performance shows unavailable accuracy. | The rail leaves room for class actions and a review suggestion. A pending submission drives the suggestion in the captured fixture. |
| Parent | The learner picker, desk, section cards, agenda, released-note state and permitted totals follow the reference. Unique names now fit without an unnecessary email. Ambiguous names show the distinguishing email first. | The selected learner controls the explanation and review action. Switching learners clears the old draft. An unshared attendance panel explains its state. |
| Learning center | The Cairo banner keeps organization totals above the branch cards and filtered timetable. The three-branch fixture checks every occupied or open cell against the original reservation interval. Continuing sessions have a distinct label. Sessions crossing into the next date retain authorized names without inflating today’s totals. | The staff action uses the current scope and available slot. A room suggestion still needs manual confirmation. |
| Administrator | The observatory, queue cards, activity graph and storage check reflect actual authorized data. Urgent items include alerts and overdue responsibilities. | The reviewer prompts lead to the daily briefing. The unassigned action now applies the same open-case predicate as the count. |

All eight supplied role mockup halves were compared independently. The student references cover backgrounds, with layout order defined by the existing component. The working views keep full navigation, theme, Help and account actions, use local illustrations and adapt the fold to live content. They do not reproduce sample names, numbers or claimed service availability. The assistant moves inline at phone widths. See [measurement dependencies](DASHBOARD-WORKSPACES.md) for unique users, uptime and backup completion.

### Local validation

- Node 24.22.3, locked dependencies, Playwright 1.56.1 on loopback. The integrated rerun used Chromium Headless Shell 141.0.7390.0 from an external test-only installation of `@sparticuz/chromium` and system Chromium 156 for native profile zoom. The pinned browser CDN returned HTTP 403. An earlier system-browser run stalled evaluating mobile Help controls. The suite now checks their rectangles with a bounded locator and initializes locale preferences only on the fixture origin. The source audit lists 12 candidates for manual review. Typecheck, 894 unit tests, the production build, dependency audit and private answer scan passed. The content check covered 2,046 records and flagged 144 outstanding legacy rights declarations.
- The dedicated provider-disabled browser worker runs once from browser-enabled `--core`, including the default combined run and the existing CI split. It checked 80 populated layouts, all 22 overview SVGs and two student backgrounds, reduced motion, keyboard interaction, double-size reflow and mobile assistant focus. The 40 full-page captures use 390 and 1440 px. Eight additional captures use the reference frame sizes.
- The public check verified 96 public and 32 account layouts. Desktop navigation links now have a 32 px minimum height. Question Bank subject artwork extends beyond the card by design, so the signed-in test checks actual text rectangles for clipping.
- The Q11/R25 local rehearsal checked three practices, four exams, four assignments, three submissions, five account identities and roles, two revoked grants and an invalidated session. The final fixture restored 645 records in 271 ms and rolled back in 200 ms with no lost records or outbound provider requests. Fixture sizes and timings vary.
- Signed-in routing, headings, reload, keyboard search, drawer focus and Help were exercised on 73 destinations across two modes and themes. Geometry passed on all 1,168 required combinations at 320, 390, 820 and 1440 px, plus 1,752 additional checks. The empty-account route sweep and populated overview checks use separate fixtures. The 80 overview combinations are included in the requested total.
- Local authentication passed for invited registration, resumption, verification, recovery, expiry, isolation and offline reconnect. One interrupted grading replay exceeded its 15-second save wait. The unchanged rerun verified the original receipt and exactly one saved result in both modes. The browser suites include forced colors, reduced motion and native 200% zoom on selected workflows. The 98-question SAT, compact exams, assignment submissions, private feedback, seat contention, grant withdrawal and checkout retries used disposable accounts and isolated providers.

### Evidence and limits

Use an external `SAT_TEST_ARTIFACT_DIR` with `SAT_BROWSER_TESTS=1 npm run test:integration`. The two workers emit `matrix.json`, `workspace-{role}-{mode}-{theme}.json`, `{role}-{mode}-{theme}-{width}.png` and `{role}-{mode}-reference.png`. The handoff package includes only selected fixture captures and sanitized checks. Use the exact candidate SHA in GitHub Actions for CI status.

No hosted restore, real provider testing, physical device run or native assistive technology review was performed. F05, independent academic approval, rights clearance, support staffing and release decisions remain separate. The beta remains invitation-only with checkout and community closed.

## Historical Phase 8 baseline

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
| R25 | Q11 restores an isolated copy, compares attempts, roles and grants, then rolls back. The rehearsal must leave outbound email, model requests, payment intentions and transactions unchanged. See the [local drill](../scripts/phase8-recovery.mjs). Hosted recovery requires a separate rehearsal. |
| R26–R28 | Agent 2 rows for protected tutoring, scoped assistance and atomic commercial usage |

The 28 documented workflows have evidence in both layouts or their shared contracts. The [Phase 5 register](PHASE-5-ACCEPTANCE.md) still blocks F05 pending independently reviewed SAT dates. Synthetic reminder tests cannot approve a calendar. [Phase 6](PHASE-6-ACCEPTANCE.md) and [Phase 7](PHASE-7-ACCEPTANCE.md) record 20 and 25 passing rows respectively.

## Decisions

| Decision | Status | Remaining evidence |
| --- | --- | --- |
| D01 Identity | HOSTED VERIFICATION REQUIRED | Real mailbox, Google redirects, factors, session lifecycle and administrator enrollment |
| D02 Content and rights | HUMAN APPROVAL REQUIRED | Independent solutions, fairness, accessibility, calibration, provenance, licenses and approved dates |
| D03 Saved work and exams | HOSTED VERIFICATION REQUIRED | Multi-device writes, timing, expiry and persistence on intended private storage |
| D04 Permissions | HOSTED VERIFICATION REQUIRED | Cross-campus roles, revocation and concurrent requests on hosted storage |
| D05 Plans and AI | HOSTED VERIFICATION REQUIRED | Provider reliability, quality and metering, merchant sandbox reconciliation, owner-approved terms, benefits and prices |
| D06 Accessibility | HUMAN APPROVAL REQUIRED | Representative users, physical devices, native assistive technology and high contrast |
| D07 QA | LOCAL PASS | Defined cases only. R25 uses the shared Q11 recovery contract. Require four successful jobs on this commit for checkpoint sign-off. |
| D08 Recovery | HOSTED VERIFICATION REQUIRED | Independent backups, write fencing, restore, reconciliation, rollback, delivery isolation and recovery targets |
| D09 Staffing | HUMAN APPROVAL REQUIRED | Named support, moderation, escalation, incident response and review owners with confirmed coverage |

## Validation and findings

**Local result.** Dynamic and Studio AI each passed 11 of 11 critical journeys and all seven task areas. Clean install, non-incremental typecheck, production build, source audit, content check and production dependency audit completed. All 879 unit tests passed with no skips. No production dependency vulnerabilities were reported. None of 1,539 private explanations appeared in 175 browser JavaScript assets. Local auth passed 53 policy checks plus Chromium sign-up, reset, session and device journeys. Both the API-only and browser-enabled `--all` commands passed. The final browser recovery drill restored 644 of 644 confirmed keys in 477 ms and verified rollback in 504 ms.

**Recommendation.** Ready for private staging review once all four validation jobs pass on the same revision. No reproducible P0, P1, P2 or P3 defect remains open in this scope. The hosted and human decisions above remain release gates. This review grants no deployment, registration, community or payment approval.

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
