# Phase 6 combined acceptance

26 December 2026 · `abodulla/sat` · `dev-compined-workspaces` · development batch based on `ee740b700105841846b660a44725af46388f1640`

This is local evidence for the combined application. The [earlier academic checks](PHASE-6-AGENT-1-ACCEPTANCE.md), [Phase 4](PHASE-4-ACCEPTANCE.md) and [Phase 5](PHASE-5-ACCEPTANCE.md) describe their own revisions. No integration patch was supplied. The new cross-role test uses a single course for all five readers. Registration remains invitation-only. Checkout and community remain closed.

## Evidence by requirement

Each row names the relevant script under `scripts/` and the observation required for a pass. The browser suite uses the same signed-in routes as the isolated HTTP fixtures. No live provider or hosted records participate.

| ID | Expected behavior and observed evidence | Script and browser checkpoint | Dynamic | Studio AI |
| --- | --- | --- | --- | --- |
| S12 | Practice estimates and section results follow eligible responses. Repeated and assisted answers stay separate. | phase6-student · progress | PASS | PASS |
| A06 | A submitted confidence choice remains locked and unknown confidence is distinct. | phase6-student · progress | PASS | PASS |
| A14 | Weekly comparisons use comparable periods and offer a practice handoff. | phase6-student · progress | PASS | PASS |
| I15 | Instructor counts, released supporting attempts and filtered learners reflect corrections and removal. | phase6-student · learning-report | PASS | PASS |
| I16 | An assisted answer does not count. A fresh answer and a delayed check establish mastery without rewriting homework. | phase6-teaching · classroom-mastery | PASS | PASS |
| T03 | Options stay hidden below three respondents. Skips and frequent distractors remain distinct. | phase6-teaching · teaching-review | PASS | PASS |
| T08 | Independent assessments stay blind until both are submitted. Only the owner resolves the difference. | phase6-teaching · teaching-review | PASS | PASS |
| T16 | Before and after rates use matched learners. A correction updates the baseline and retains independent checks. | phase6-teaching · teaching-review | PASS | PASS |
| P04 | Parent estimates agree with the student calculation. Withdrawing score access removes estimates and invalidates the prior download. | phase6-family · family-academic | PASS | PASS |
| P05 | A permitted learner shows a pending delayed check and a verified skill. The original result stays 0/1 until a separate correction. | phase6-family, phase6-cross-role · family-academic | PASS | PASS |
| F11 | Student reviews the exact monthly text. Rejection, expiry, a different recipient, stale grades and withdrawal block delivery. Concurrent retries produce one local receipt. | phase6-family, phase6-cross-role · monthly-approval | PASS | PASS |
| C14 | The same three grades reach classroom, section, follow-up and CSV totals. A reversal restores the original totals. | phase6-center, phase6-cross-role · center-academic | PASS | PASS |
| L11 | Only current eligible learners respond once. Small and open samples stay hidden. Final aggregates omit identities and text. | phase6-center, phase6-center.test.ts · academicCenter | PASS | PASS |
| L12 | Meetings bind a period and report revision. A conflicting slot fails. Reassignment, completion, discussion and loss of staff access persist. | phase6-center · academicCenter | PASS | PASS |
| L15 | Three enrolled learners and one waiting request give a range of three to four. Removing the request lowers demand without adding a learner. | phase6-center, phase6-center.test.ts · center-academic | PASS | PASS |
| AD01 | Approval, case and service actions lead to their authorized records. Empty owners and deadlines stay explicit. | phase6-admin · owner-briefing | PASS | PASS |
| AD12 | A preview leaves grades unchanged. New submissions and new report approvals invalidate the token. Concurrent approval applies one revision. Reversal restores submissions and retains both revisions. | phase6-corrections, phase6-cross-role · correction-preview | PASS | PASS |
| AD13 | Distinct starts, completions, first reviews and follow-up use learner sets. Corrected points change without duplicating completions. | phase6-admin, phase6-cross-role · admin-learning | PASS | PASS |
| X01 | The briefing deduplicates pending decisions, removes resolved or unauthorized entries and provides manual actions. | phase6-admin · owner-briefing | PASS | PASS |
| X10 | The learner files a released question version with evidence. A human reviewer assigns and decides. The learner sees the saved outcome. | phase6-corrections · open-dispute | PASS | PASS |

## Data and permission boundaries

- Apply the [academic evidence contract](PHASE-6-ACADEMIC-CONTRACT.md). The correction preview replays the same submission update or personal projection as approval, recalculates dependent evidence and binds its revision to the decision. The reviewer sees no family identities. Small monthly counts are withheld.
- The monthly inbox is local only. Its conditional event log stores the student's approved text, recipient, reporting month and dependencies. Recheck the current grant, entitlements and content before reading, delivering or downloading. A correction or reversal changes the version even if the numeric total later returns to its original value.
- Anonymous course ratings use one eligibility key per enrollment and survey. Store counters without raw ballots or free text. Publish once at closure with at least three responses. Optional suggestions are fixed choices with their own minimum count.
- Review meetings use the instructor calendar lock. The online review does not reserve a physical room. Demand is a current classroom range, with distinct pending requests as the upper-bound addition. Missing capacity leaves unmet demand unknown.
- Administrative learning counts cover indexed classroom activities. A review starts at the first recorded opening of a released result. Existing sign-in and save totals stay separate. No historical review events are inferred. Small counts and small complements are withheld.

## Validation

Node 24.22.3, Next.js 15.5.29, locked npm install and Playwright 1.56.1. All tests use disposable storage and loopback services. The standard Playwright download returned HTTP 403. A separate temporary Chromium 141.0.7390.0 headless installation runs the browser checks without changing the project lockfile.

The runner invokes `phase6-academic.mjs` once in each of `--phase-6`, `--core` and `--all`. The Phase 2 worker stays separate. Run `npm run test:integration -- --phase-6` after building, then repeat with `SAT_BROWSER_TESTS=1` and a new `SAT_TEST_ARTIFACT_DIR`. Each responsive checkpoint tests the active control at 320, 375, 390, 768, 1366 and 1920 CSS pixels, plus 200% body zoom at 1366. The test switches themes, enables reduced motion, checks keyboard focus and compares the document and control widths with the viewport.

### Checks on this working tree

- TypeScript passed with incremental compilation disabled. The advisory source audit identified eleven candidates without incoming imports. No components were removed.
- All 836 unit tests passed with zero skips. The production dependency audit reported zero vulnerabilities. The production build passed. The exam-bank scan checked 159 client scripts against 1,539 private explanations.
- Both the dedicated Phase 6 API suite and the complete API suite passed. The full run includes the corrected reminder and temporary-role tests. Their fixtures now leave enough time for setup HTTP requests before the same expiry checks.
- The first browser run covered the academic, student and instructor checks. The family test originally looked for exact text on a wrapping label. The rendered section selector was present. Using its accessible combobox name fixed the locator. Both modes then passed the family, center, cross-role and administrative browser journeys in a focused rerun.
- Visually inspected the narrow dispute and approval forms, student analytics, parent accuracy range, center totals and export, and daily owner briefing. Focused controls and text fit the phone viewport. Test artifacts use disposable accounts.

- The subsequent complete Phase 6 Chromium run passed in one process. The dedicated Phase 4 and Phase 5 browser suites also passed. The persistent browser zoom check uses full system Chromium 156.0.8078.79. Its 1360 pixel test viewport measured 680 CSS pixels with a device pixel ratio of two.
- The local screenshot archive contains the 88 Phase 6 captures (eleven checkpoints × two modes × two themes × phone and zoom). It also includes the 320 px linked-room check and a 768 px parent assignment view from the regression runs. Only disposable test accounts were used.

### Regression coverage

| Scope | Dynamic | Studio AI | Evidence |
| --- | --- | --- | --- |
| Phase 4 | 32/32 | 32/32 | Dedicated browser suite, including scheduling, makeup, approvals, room suitability and last-seat races |
| Phase 5 mandatory beta | 23/23 | 23/23 | Center, family and account journeys |
| Family communication | 15/16 | 15/16 | Permissions, delivery, meetings and expiry. F05 has synthetic tests only |
| Conditional trials | 3/3 | 3/3 | Disposable trial scenarios in the Phase 5 suite |
| Regression scenarios | 17/17 | 17/17 | See [scenario definitions](PHASE-5-ACCEPTANCE.md#regression-scenarios) |

Formal approval remains pending. F05 still requires an independent approved SAT date registry. Fixtures cannot authorize dates. This development push has no validation marker. Require quick, security, test and browser-acceptance on the exact reviewed revision before progressing. No manual remote workflow or deployment.

## Browser and local authentication follow-up

On 26 December 2026, the combined changes based on `45db455` passed `npm run build` and all 837 unit tests.

- `SAT_BROWSER_TESTS=1 npm run test:integration -- --all` passed, including 1,024 student viewport checks and staff delegation and revocation in both designs. Classroom staff access and parent calendar panels now use distinct React keys. Keyboard response timing starts after focus reaches the control. The quiz fixture keeps the Question Bank test card unsaved.
- `npm run test:local-auth -- --require-browser` passed all 14 reported checks with disposable accounts and mail. Coverage included verified signup, independent phone login, offline recovery in both designs, reset, session invalidation and credential checks. The isolated development server keeps protected routes compiled. The harness inspects session and setup responses before navigation can discard them and never retries setup writes.
