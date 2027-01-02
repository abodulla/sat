# Functional test results · Agent 2

Audited application revision `d603c14b9b72c45700dcbeb957841307946505a1`. The checkout at `e87569d7f090c8415ae9f54fbc81305126353a51` adds only the seven Agent 1 reports. A replacement audit session verified that diff and used the existing local production build, Node 24.22.3, Next.js 15.5.29 and Playwright Chromium. All accounts, stores, mailboxes, payment responses and model responses used for execution were disposable or simulated.

The commands below omit local paths to the browser installation and private evidence directories. Each browser worker had its own artifact directory. Dynamic was disabled except for isolated policy tests.

## T1 · Baseline checks

| Command | Result |
| --- | --- |
| `npm test` | PASS 905/905, zero skipped or cancelled |
| `npm run typecheck -- --incremental false` | PASS |
| `npm run audit:source` | PASS with 12 advisory candidates lacking incoming imports. No files removed. |

## T2 · Local accounts

`npm run test:local-auth -- --require-browser` passed. The suite covered 53 mail-policy cases, invitation and verification, interrupted enrollment, a separate guardian identity, login and reset, old session invalidation, switching accounts and cross-device study. The learner reached diagnostic, plan approval, practice, saved review and offline reconnect. The default configuration rejected chat writes. The local outbox establishes no external delivery.

## T3 · Integration and acceptance

- `SAT_BROWSER_TESTS=0 npm run test:integration` **failed**. The core worker received 503 instead of 401 for an older session at `scripts/test-admin-factor.mjs:69`. Access remained denied. The parallel worker logged passing Phase 2 isolation, publishing and approval cases, Phase 3 role restrictions and Phase 4 classroom, scheduling and capacity checks.
- `SAT_BROWSER_TESTS=0 SAT_ACCEPTANCE_TESTS=1 npm run test:integration -- --core` **failed later**. The factor test passed, including one success and one refusal for simultaneous submissions. The fixture also passed staff review, permissions, classroom APIs, learner records, exam grading, consent, commercial operations and recovery. Two diagnostic browser journeys passed. Instructor classroom creation then timed out at `scripts/test-browser-acceptance.mjs:502` (FUNC-B01). Subsequent browser stages received no credit from this command.
- The initial 503 remains unexplained. Other workers were running concurrently. A passing repeat cannot establish the cause. The feature matrix keeps factor enforcement partial.

## T4 · Practice browser

`SAT_BROWSER_TESTS=1 npm run test:integration -- --phase-3` passed all four AI cases. Light at 1366 and 820 px and dark at 360 and 390 px covered interrupted grading, bookmarks, guided revision, plan changes, offline reload, double reconnect, mini exams, audio shutdown and sign-out cleanup.

## T5 · Classroom browser

`SAT_BROWSER_TESTS=1 npm run test:integration -- --phase-4` initially stopped during fixture login with 503 instead of 200. The same command was retried independently.

On retry the four instructor, student, center and parent browser checks passed at desktop and mobile sizes in both themes. The overview, resilience, targeting, extension and makeup cases also passed. The run then **failed** at `scripts/phase4-teaching.mjs:392`. An exact text search for the adjusted zero score timed out after ten seconds. The original browser command never reached the later family and scheduling scenarios.

A minimal Playwright reproduction using the AI gradebook cell structure from `features/classrooms/TeacherGradebookPanel.tsx` reproduced zero exact matches. The hidden mobile label made the DOM text `Result0/2` while the visible text was `0/2`. This identifies a test issue (FUNC-B03). The API grading evidence remains separate.

## T6 · Phase 8C policy

The default suite included the false setting. Separate invocations of `node --experimental-strip-types --test test/workspace-experience.test.ts` with the public Dynamic flag unset, blank, uppercase TRUE and malformed passed 3/3 each. Lowercase true passed 5/5. Only the latter enabled Dynamic. Store tests checked five roles and zero preference writes for rejected changes.

A scratch `access.mjs` fixture using the actual entitlement engine and a synthetic clock reopened seven account states. Baseline, Dynamic-only plan, explicit AI grant, suspension, reinstatement, grant expiry and plan expiry all resolved correctly. Tutor access still returned 403 without a separate benefit.

## T7 · Academic inventory and simulation

- `npm run review:content` passed. A separate CSV tally used the item, coverage and file manifests under `docs/review/`. Counts appear in the [functional report](FUNCTIONAL-REPORT.md).
- `npm run verify:exam-bank-client` passed for 175 JavaScript assets against 1,539 private explanation fingerprints. This checks known text only.
- `node --experimental-strip-types check.mjs` verified 392 unique protected items, 12/12 timing and size configurations, 2/2 break boundaries and 10/10 synthetic F05 registry cases. The date cases included missing, conflicting, revoked, reissued and invalid records.
- `node --experimental-strip-types learning.mjs` covered 180 filter mappings, 90 choice authoring cases, 57 numeric Math acceptances, 33 numeric Reading and Writing rejections and 625 rubric combinations. Published snapshots resisted later edits. Draft snapshots, missing required source information and section mismatches were rejected.

## T8 · Recovery and payment controls

Supplemental commands used local launchers outside Git. The names identify the executed checks for evidence review. They are not package scripts. Each ran with `node --experimental-strip-types` in disposable storage.

| Launcher | Observation |
| --- | --- |
| `rehearse.mjs` | Local recovery preserved revoked access restrictions and rejected damaged input, duplicate restore and stale rollback. Separate 24-way create and compare-and-set races each produced one winner. Both persisted on reopen. Expiry allowed replacement only after the deadline. |
| `archive.mjs` | 15/15 first saves accepted, 15/15 duplicate saves refused, 14/14 in-window values preserved, oldest date excluded and no active exams archived. Sibling reads were empty. Verified the requested 15-day storage lifetime. |
| `paycheck.mjs` | Default closed, configured test adapter alone closed, simulated independent approval plus test adapter available, staging live mode closed and disabled adapter closed. No provider calls. See FUNC-B02. |

The T3 five-role recovery simulation reported zero lost tracked records, two revoked relationships and zero provider requests. No hosted backup or live rollback was performed.

## T9 · Diagnostic runs outside Git

To isolate the failures, scratch copies of the test launchers used the same application build. The first scratch startup could not locate the build and stopped before any checks. Pointing it to the existing build allowed execution. These results do not change the failed command statuses above.

- `SAT_BROWSER_TESTS=0 SAT_ACCEPTANCE_TESTS=1 node scripts/test-integration.mjs --core` moved the pointer away from the navigation rail after opening My Classrooms and allowed it to collapse. Creation and role navigation passed. The rail then intercepted Edit feedback after switching from Gradebook to Feedback. This stopped the diagnostic run at the equivalent of line 1048 in the original script. The full and compact browser exams and downstream core workers were not reached.
- `SAT_BROWSER_TESTS=1 node scripts/test-integration.mjs --phase-4` checked the displayed grade in the result column and separately verified the original exact text match count. It confirmed the visible zero grade, zero matches for the original locator and a correct filtered export. The teaching scenario then passed.

**Scope** marks unavailable external evidence, deliberate policy closures and unexecuted checks. Journey references J01–J07 point to [CROSS-WORKSPACE.csv](CROSS-WORKSPACE.csv). Logs, diagnostic launchers, credentials, snapshots and screenshots are excluded.

The diagnostic Phase 4 run also passed attendance correction, attendance-only delegation and revocation, family sharing withdrawal, extension and released-summary checks. It then timed out at `scripts/phase4-family.mjs:463`. The selector expects a classroom name, separator and event title in a single string. AI mode renders the title and room in separate elements. In a minimal Chromium reproduction the joined expression matched zero entries and checking both fields in the same row matched one. The later absence check uses the same expression (FUNC-B04). Actual arrival and cancellation of the event remain unverified in that browser path.
