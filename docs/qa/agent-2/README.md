# Agent 2 · Functional and backend QA

**PARTIAL · Hold beta approval.** Six of [seven cross-workspace journeys](CROSS-WORKSPACE.csv) passed within the tested local API scope. The instructor journey was partial because the navigation rail blocked classroom creation in Chromium. The unmodified combined run failed. See [test results](TEST-RESULTS.md) for the difference between local checks, diagnostic reruns and hosted evidence.

Audited [d603c14b9b72c45700dcbeb957841307946505a1](https://github.com/abodulla/sat/commit/d603c14b9b72c45700dcbeb957841307946505a1) on `dev-compined-workspaces`. A replacement Agent 2 session used disposable data and fresh checks against the same application code. No deployment or product change was requested for this publication.

## Feature coverage

The [feature matrix](FEATURE-MATRIX.csv) counts each named behavior once. Cross-workspace journeys and individual assertions overlap these rows and are counted separately. PASS is limited to the stated environment and expectation.

| Status | Checks |
| --- | ---: |
| PASS | 35 |
| PARTIAL | 3 |
| FAIL | 3 |
| MISSING | 0 |
| BLOCKED | 5 |
| NOT TESTED | 3 |
| INTENTIONALLY CLOSED | 3 |
| Total | 52 |

41 checks exercised. The three failures concern payment setup guidance and automated assertions for the gradebook and family calendar. These do not establish incorrect financial, grading or calendar data. No absent feature was confirmed in the tested scope.

[Four findings](BUG-TRACKER.csv) comprise zero P0, zero P1, three P2 and one P3. The instructor rail finding extends the UI issue recorded by Agent 1. The intermittent fixture responses remain under investigation and are excluded from confirmed defect counts.

See the [functional report](FUNCTIONAL-REPORT.md) for the five roles, exam and study results, academic inventory and F05 status. [Remaining work](REMAINING-WORK.md) identifies the independent reviews and hosted tests needed for release.
