# Academic evidence for reporting

This contract covers the Phase 6 academic changes based on `c9f8656`. Verify reporting consumers in the combined checkout. The API is for academic review only. Reporting clients should continue using their own permission-scoped summaries.

## Reading grades

- An attempt is a submitted classroom response set, completed practice or completed exam. Use the source, room or learner, attempt ID and submitted/completed instant. Preserve the existing ID through corrections. For classroom aggregates use the latest valid submission per enrolled student and assignment. Exclude old enrollments, out-of-scope recipients and withdrawn access.
- `questionVersion(item)` fingerprints the captured ID, section, domain, skill, text, choices, scoring rule, explanation and diagram. The response is separate. Do not group by title or question ID alone. `originalVersion` links a reteaching lesson to its initial version.
- `room.submissions` contains effective objective grades and reviews. The private room ledger preserves the original answer, key, score, approver, reason, time, revision and affected attempts in the same conditional write. Human rubrics and calibration decisions are separate. Do not serialize the room, its ledger, teaching evidence, grant information or private feedback into family, center, administrative or CSV responses.
- Use `getWorkspace` for authorized account calculations. The versioned workspace and exam history API also project effective records. Stored personal practice and archived exam snapshots remain original. Do not reapply deltas to effective records or count a revision as an attempt. Personal corrections are scoped to the affected learner’s verified attempts. Classroom corrections are scoped to the assignment and exact version. Neither edits the global bank.
- Check `released(activity, now)`, assignment eligibility and current role, enrollment, delegation, management scope and consent at read and export time. A missing activity or an unreleased solution supplies no answer evidence. Existing parent assignment sharing and classroom-specific center approval remain mandatory.

## Denominators

| Metric | Calculation |
| --- | --- |
| Participation | Distinct learners who started or submitted work divided by assigned eligible learners |
| Completion | Complete student–assignment pairs divided by eligible non-excused pairs |
| Accuracy | Correct responses divided by graded questions, including skips. Report skips separately. Exclude missing and unreleased evidence. |
| Distractors | One released response per learner and version. Suppress groups under three. Numeric responses have no option distribution. |
| Confidence | Answered practice questions per declared level, including an unknown group. Guessing is independent. |
| Weekly comparison | Monday 00:00 UTC through now versus the same elapsed period seven days earlier. Compare a skill only with at least two fresh independent answers in each period. |
| Reteaching | Distinct assigned, lesson-completing and matched learners by skill. Compare initial and fresh delayed follow-up accuracy only within matched learners. |

No evidence means unavailable. Report sample sizes. Preserve entered SAT scores separately from practice accuracy and its Wilson interval. `independent(item)` requires an answer without assistance, guessing or a review flag. Verify fresh exposure, release, skill match, lesson completion and authorization separately. Classroom mastery requires two independent correct checks for standard or five for advanced, including a correct check issued at least 48 hours after initial success. It never replaces the homework grade.

## Review and integration

`GET /api/academic-review?scope=…` lists authorized sources and released evidence. Send the signed-in account in `X-SAT-Account`. POST also requires the normal same-origin request header. Submit with source, attempt, version, reason and evidence. The classroom owner or primary administrator for personal evidence self-assigns, then accepts or rejects. Acceptance changes no grade. Preview with dispute, key (zero-based option string or numeric answer) and reason. Approve with identical fields, token and explicit confirmation. A stale preview must be repeated. Isolated loopback tests can preview and approve a reverseOf revision. Reversal appends another revision.

Import `correctionFixture` from [phase6-corrections.mjs](../scripts/phase6-corrections.mjs). Pass the reporting fixture’s authenticated call helper, classroom ID as scope, enrolled learner, classroom owner as reviewer, submission ID as attempt, replacement key and an async inspect(stage, preview) callback. Verify authorized report and CSV values at preview, approved and reversed. Invoke the returned async function to reverse on the isolated copy. Test withdrawal separately. Register Agent 2’s suite in [phase6-academic.mjs](../scripts/phase6-academic.mjs) after combining the checkouts.
