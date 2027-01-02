# Functional audit · Agent 2

**PARTIAL · Hold beta approval.** Tested the application at `d603c14b9b72c45700dcbeb957841307946505a1` on `dev-compined-workspaces`. Four findings cover classroom access by pointer, incomplete payment setup guidance and two outdated browser assertions. External readiness remains open even where local checks passed.

## Accounts, persistence and role boundaries

Invitation-only enrollment, verification, reset, invalidation of older sessions, interrupted registration and account switching worked with the private outbox. An initial administrator factor check returned a storage-related 503. A repeat rejected the older session with 401 and accepted just one simultaneous use of the factor. The early response granted no access. Repeatability still needs investigation.

The loopback integration suite exercised the application against a Redis-compatible fixture. Local-file tests separately confirmed one winning conditional write under contention, persistence on reopen and expiry. Daily archives retained the first eligible save per UTC day for 14 dates, excluded active exams and isolated sibling accounts. A five-role restoration rehearsal reported zero tracked losses. A separate local rehearsal rejected stale rollback, damaged data and duplicate restoration. Hosted recovery evidence is outstanding.

The [seven journeys](CROSS-WORKSPACE.csv) follow the review script in `docs/WORKFLOW-V2-STATUS.md` and apply current consent rules. Six passed within their local API scope. The instructor journey remains partial.

| Role | Observed behavior |
| --- | --- |
| Student | Pending enrollment withheld class details. Approved learners received tasks without private question data. Practice retries retained one grade. |
| Instructor | Original bank snapshots, assignment timing, private previews, rubric updates and released feedback survived API checks. In the unmodified browser run the sidebar blocked Create classroom after returning from the question bank (FUNC-B01). |
| Parent | No progress before approval or after revocation. Score expiry during export and pending work respected separately authorized attendance and sibling access. |
| Learning Center | Instructor acceptance alone exposed no classroom. Explicit classroom grants, branch separation, capacity races, attendance-only duties, bookings and withdrawal were exercised. |
| Administrator | Independent approval, stale decisions, suspension, temporary grants, account deletion and revocation passed local checks. Thirteen administrative read routes denied both guests and students. |

## Exam simulator and study

| Capability | Evidence and boundary |
| --- | --- |
| Full fixed and adaptive | Each format uses 27 + 27 Reading and Writing items at 32 minutes per module and 22 + 22 Math at 35 minutes per module. Both ten-minute break guards rejected early return and accepted the boundary. Adaptive threshold routes, domain quotas and numeric Math passed. |
| Forms and sections | Two protected 98-item forms and four independent sections account for 392 distinct items. Four section slices reuse full-form items. The API recorded ten attempts across these paths. |
| Compact, module and mini | Both compact variants use four eight-item modules at 10, 10, 12 and 12 minutes. The four individual module shapes and both five-item, seven-minute mini formats passed configuration checks. Interrupted mini exams resumed and produced a single receipt in four Chromium cases. |
| Saving and timing | Two-device testing covered extended expiry, reconnect, stale timers, the last confirmed answer and retry. Imported or restored work retained historical exam receipts. Physical-device endurance and completion of full and compact exams in the browser remain unverified. The diagnostic run stopped at Edit feedback before calculator, graphing, break recovery and final results could be checked in that path. |
| Question Bank and Practice | All 180 filter combinations preserved the requested practice setup apart from free-text search, which intentionally stays in the bank. Replay, hints, bookmarks, interrupted grading, offline reload, reconnect and sign-out cleanup passed. |
| Learning and assessment | Diagnostic results led to an approved plan, lesson and revision tasks. Independent mastery verification rejected early evidence at 24 hours and accepted qualifying evidence after 48 hours. Original choice snapshots, Math numeric validation and all 625 four-axis rubric combinations passed domain checks. |

## Phase 8C, AI and payments

The AI interface remained separate from service entitlements. A historical Dynamic selection survived rejected writes across all roles. A Dynamic-only student with AI denied had no eligible layout while Dynamic was closed. An explicit AI layout grant did not unlock Tutor. Grant expiry, suspension, reactivation and plan expiry were checked with a synthetic clock.

Guidance tests covered role-appropriate actions across five workspaces. Teacher and learner data remained scoped in the tested fixtures. Agent tool tests used graded evidence and produced proposals without committing changes. A model fixture received diagnostic context. The Tutor fallback and Agent unavailable paths are distinct in the source. Actual provider quality, latency and usage charges require approved external tests.

Simulated EGP orders covered price revisions, buyer and beneficiary separation, parent gifts, duplicate callbacks, refunds and test isolation. Independent checkout approval is missing from two setup checklists (FUNC-B02). The service correctly withheld checkout when the adapter alone was enabled. Live purchases, Dynamic activation and community participation remain intentionally closed.

## Academic content and F05

| Inventory | Count |
| --- | ---: |
| Current questions | 1,297 |
| Practice choice / numeric drills / diagnostic / mastery / protected exams | 637 / 24 / 32 / 212 / 392 |
| Vocabulary and flashcards / lessons / lesson checks | 352 / 37 / 74 |
| Videos with transcripts / challenges / guides / assessment assemblies | 10 / 10 / 5 / 11 |
| Active / legacy / archived | 1,796 / 144 / 106 |
| Total review entries across 37 files | 2,046 |

The 637 practice choices comprise 235 easy, 294 medium and 108 hard items. The catalog covers 30 skills across eight domains. Academic and rights decisions remain pending across the 2,046 records. All 144 legacy entries lack rights declarations. The bundle check found no matching protected explanations in 175 browser assets. Automated inventory and matching cannot confer rights clearance or official scoring validity.

F05 uses a private, revision-controlled registry in `lib/server/reviewed-sat-dates.ts`. Ten synthetic cases passed, including handling conflicting and withdrawn records. The audit could not confirm any independently approved current official date. Keep date availability blocked until the registry owner and reviewer provide evidence.

See [test results](TEST-RESULTS.md) for commands and execution limits, and [remaining work](REMAINING-WORK.md) for release decisions.
