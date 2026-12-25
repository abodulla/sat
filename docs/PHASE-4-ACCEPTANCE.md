# Phase 4 classroom acceptance

The local candidate starts at `5cb180df4992dcd380bbe2f073f2c746686a501a` on `dev-compined-workspaces`. These results apply to the working tree. Formal approval still requires quick, security, test and browser-acceptance on the exact candidate revision. No hosted service or deployment is part of this check.

## How to reproduce

Use the pinned Chromium setup in [validate.yml](../.github/workflows/validate.yml) and a local production build. Run the focused worker with the following command.

```sh
SAT_BROWSER_TESTS=1 SAT_TEST_ARTIFACT_DIR="$(mktemp -d)" npm run test:integration -- --phase-4
```

The default integration command and the normal `--phase-2` browser worker also call [testPhase4](../scripts/test-phase-4.mjs). The runner uses loopback services, invited fictional accounts, isolated storage and a simulated model. It persists each account’s workspace preference and checks the rendered variant in authenticated Chromium. Each PASS covers the workflow named in its row. Separate rule and API assertions supplement the browser checks.

### Evidence key

- [browserChecks and testPhase4](../scripts/test-phase-4.mjs) verify four roles, both modes, light and dark themes, keyboard controls, reload, reduced motion, 200% CSS zoom and widths of 320, 375, 390, 768 and 1366 pixels. Screenshots use `phase4-{dynamic|ai}-{role}-{theme}-{width}.png`.
- [overview](../scripts/phase4-overview.mjs) reproduces the effective deadline case. On an isolated build of the starting revision, the instructor saw one past-due activity while the guardian saw pending. The historical late submission case uses a disposable record because the live endpoint denies uploads after the deadline.
- [resilience](../scripts/phase4-resilience.mjs) checks keyboard focus, pending requests, offline failure and refresh, a permitted teaching draft, a forbidden family draft, manual work after simulated provider unavailability, and a stale session after account switching.
- [teaching](../scripts/phase4-teaching.mjs) covers the instructor and student UI. [family](../scripts/phase4-family.mjs) runs attendance, familyViews, operations and enrollment. [scheduling](../scripts/phase4-scheduling.mjs) runs memberships, makeup, coverage, reservations and assessment. [makeupRace](../scripts/phase4-makeup.mjs) exercises concurrent requests against the isolated HTTP server. Test names ending in `.test.ts` refer to the [unit suite](../test/).

## Local validation

Both the focused and default browser-enabled integration commands exited successfully. Each passed all 32 rows in both modes. The focused run generated 60 Phase 4 screenshots. The full run also covered 1,024 student viewport checks and the 98-question SAT journey with break recovery and numeric Math. The assignment toolbar now fits its container at 200% magnification. The original Studio AI student view measured 2,061 pixels on a 1,366-pixel viewport. After correction, the document width matched the viewport. New session notices include English dates and an explicit UTC time.

The non-incremental typecheck, 805 unit tests, production build, local-auth browser suite, source audit, dependency audit and whitespace check passed. The source audit listed 11 advisory candidates without incoming imports. No files were removed. The dependency audit found zero vulnerabilities. The client scan checked 147 JavaScript assets against 1,539 private explanations.

## Results

| ID | Implementation or fix | Dynamic | Studio AI | Test and evidence | Remaining blocker |
| --- | --- | --- | --- | --- | --- |
| S14 | Classroom work shows the assigned form, deadline, recovered answers and held review. | PASS | PASS | teaching · resume the timed quiz, submit twice across allowed rounds, then check the retry limit. testPhase4 · replay submission and verify one record. | None locally |
| I02 | Teaching queue and gradebook share learner deadlines, saved drafts, excusals and latest valid results. | PASS | PASS | overview · backdate the class by three hours, extend one learner to tomorrow, add an overdue recipient, filter overdue and late rows. teaching-overview.test.ts · edited deadlines and history. | None locally |
| I08 | Deduplicate groups and individuals. Limit extensions to enrolled recipients. | PASS | PASS | teaching · preview two unique recipients and publish. testPhase4 · overlap groups and an individual and reject an extension for an excluded learner. | None locally |
| I09 | Timed quizzes retain the assigned form, extra minutes and server start time. | PASS | PASS | teaching · interrupt autosave, reopen a 15-minute attempt, compare answers and start, retry once and withhold review. | None locally |
| I10 | Live lessons include a meeting link, shared material, poll and Geometry Lab. | PASS | PASS | teaching · schedule, join link, file, poll and cancel. browserChecks · select all eight shapes and end presentation. | None locally |
| I11 | Instructor corrections retain the private note and require a reason. | PASS | PASS | teaching · mark present, reject an unexplained change, correct to late and reopen. Check learner response for note leakage. | None locally |
| I12 | Class notices, pinned materials and guardian messages have distinct audiences. | PASS | PASS | teaching · toggle the pin, check immediate and scheduled posts, and send a family-only update. consent-summaries.test.ts · reject misleading notice titles. | None locally |
| I13 | Keep private drafts and notes separate from released feedback and the family summary. | PASS | PASS | teaching · withhold, preview, save a note, release review and feedback, then inspect the learner response. | None locally |
| I14 | Filter and export gradebook states. Preserve zero scores and revision history. | PASS | PASS | teaching · revise a key, adjust to zero, set missing, excused and incomplete, then read filtered CSV. overview · late and overdue drill-down. | None locally |
| T02 | Preview the delivery and published activity without creating an attempt. | PASS | PASS | teaching · inspect the delivery preview and student preview, verify pending work. browserChecks · classroom preview. | None locally |
| T04 | Use different matched forms while preserving each recipient’s allocation. | PASS | PASS | teaching · inspect four distinct preview items and different form IDs. operations · move a learner and compare assigned form. | None locally |
| T05 | Exit tickets have one attempt and a visible completion total. | PASS | PASS | teaching · publish a one-question ticket, submit once, and check one submitted, zero missing and no retry. testPhase4 · reject a repeat attempt. | None locally |
| T07 | Reusable feedback retains user text and removes known identifiers. | PASS | PASS | teaching · save templates in two languages, inspect redaction, preview the private draft and release. | None locally |
| T11 | Substitute teaching is limited to a specific lesson, file and time window. | PASS | PASS | coverage · open the handoff, mark attendance, then verify access expires. testPhase4 · reject stale file and register requests. | None locally |
| T12 | Workload warnings use effective deadlines and exclude excused work. | PASS | PASS | teaching · preview overlapping and non-overlapping deadlines and check that only aggregate information appears. | None locally |
| P06 | Guardian views show effective deadlines and withhold scores and summaries until release. | PASS | PASS | familyViews · filter, compare the extended due time, inspect released zero and withdraw permission. testPhase4 · check hidden scores before release. | None locally |
| P07 | Only authorized calendar notices and attendance updates reach the family. | PASS | PASS | familyViews and operations · verify correction, calendar, time change, cancellation and permission withdrawal. | None locally |
| C02 | Overview totals follow the selected branch, scope and classroom. | PASS | PASS | operations · compare branch and duty filters, visible membership totals and unmarked count. | None locally |
| C03 | Branch-specific rooms support separate reservations and an online session. | PASS | PASS | operations and reservations · isolate branches, reserve, reject collisions and cancel. testPhase4 · book two venues at the same time. | None locally |
| C07 | Roster import, active offers and waiting lists respect capacity and consent. | PASS | PASS | enrollment · join with disclosure, race the final seat, classify imports and accept an offer. center-management.test.ts · capacity protection. | None locally |
| C08 | Group transfers preserve work, deadlines and form assignments. | PASS | PASS | operations · create a group, review impact, move, reload and compare records. testPhase4 · replay the prior submission. | None locally |
| C09 | Reject scheduling conflicts. Keep instructor and family calendars in sync. | PASS | PASS | operations · schedule, test overlap, reschedule, cancel and check notices. browserChecks · download the calendar. | None locally |
| C10 | Corrections use the selected learner and date. Delegated access ends on withdrawal. | PASS | PASS | attendance · correct a mark, reload, accept attendance-only duties, revoke and deny a stale write. | None locally |
| C13 | Common assessments require separate approvals and participation. | PASS | PASS | assessment · propose, approve independently, participate and allocate seats. testPhase4 · reject duplicate approval and early release. | None locally |
| L01 | Substitute availability includes subject, branch, interval and attendance scope. | PASS | PASS | coverage · submit availability, filter eligible instructors and assign the lesson. | None locally |
| L02 | Temporary handoff limits materials and register access to the approved interval. | PASS | PASS | coverage · open the shared file and register, advance the fixture clock and confirm expiry. | None locally |
| L03 | Check absence, enrollment, credit, seats and commitments at offer and acceptance. | PASS | PASS | makeup · reject a conflicting offer and stale acceptance in Chromium, clear each conflict, refresh, then accept. makeupRace · conflict before offer and after offer, cancellation, accommodated exam, alternative, concurrent last seat, replay and preserved records. | None locally |
| L04 | Reservation confirmation carries all search requirements into each conditional write. | PASS | PASS | reservations · combine filters, change equipment, access, capacity and branch, race a booking and explicitly choose an alternative. phase4-scheduling.test.ts · final-write validation. | None locally |
| L05 | Suggestions distinguish observed evidence from missing information and require instructor review. | PASS | PASS | memberships · propose placement, confirm membership stays unchanged until approval and reload. | None locally |
| L06 | Group switches compare preferred starts at the time control’s minute precision. | PASS | PASS | memberships · request, resolve and verify the selected group. testPhase4 · retain previous submissions. | None locally |
| L07 | Seat allocation respects accessibility, available capacity and existing allocations. | PASS | PASS | assessment and browserChecks · inspect seating and reload. testPhase4 · reject duplicate allocation and check extended timing. | None locally |
| L08 | The same assessment and form appear across participating branches in local time. | PASS | PASS | assessment · compare Cairo and New York times and form references. testPhase4 · exclude the other class roster. | None locally |

## Reproduction notes

The local runs used Node 24.22.3, Playwright 1.56.1 and headless Chromium 156.0.8078.79. The focused and full integration suites used a disposable copy of the working source, with changed code and tests compared byte for byte against the checkout. The browser evidence uses synthetic names, activities and dates. The production build and client asset scan also passed in the working checkout.

```sh
npm run typecheck -- --incremental false
npm run audit:source
npm test
npm audit --omit=dev --audit-level=high
npm run test:local-auth -- --require-browser
npm run build
npm run verify:exam-bank-client
SAT_BROWSER_TESTS=1 SAT_TEST_ARTIFACT_DIR="$(mktemp -d)" npm run test:integration
git diff --check
```

## Scope and safeguards

The room search and reservation writer share one requirements check. Keep that check and the explicit room choice when reusing this workflow for P62. A stale search never substitutes another room. Makeup eligibility is rechecked against the selected classroom, other current enrollments and exam commitments before each conditional write. The storage provider serializes competing edits to the same classroom or calendar. It does not provide one transaction spanning all classrooms.

Family calendar notices require an explicit scheduling marker. Older unmarked announcements remain in classroom history. Their titles alone cannot establish permission to share them with a guardian. The interface uses English dates and retains user-authored text in its original language.
