# Phase 6 academic acceptance · Agent 1

Agent 1 began on `7fce62b` and integrated the academic changes on [c9f8656](https://github.com/abodulla/sat/commit/c9f86566a47704cb3d4526c07176ea4b285bb3b5) on `dev-compined-workspaces`. The results below cover local validation only. The invitation-only beta, checkout, community, plan controls and F05 approval remain unchanged.

## Local acceptance matrix

| ID | Requirement | Dynamic | Studio AI |
| --- | --- | --- | --- |
| S12 | Progress and analytics | PASS | PASS |
| A06 | Confidence tracking | PASS | PASS |
| A14 | Weekly recap | PASS | PASS |
| I15 | Class learning reports | PASS | PASS |
| I16 | Homework-to-Mastery | PASS | PASS |
| T03 | Distractor analysis | PASS | PASS |
| T08 | Rubric calibration | PASS | PASS |
| T16 | Reteaching outcomes | PASS | PASS |
| AD12 | Corrections and regrading | PASS | PASS |
| X10 | Disputed answers | PASS | PASS |

**Dynamic 10/10 · Studio AI 10/10** for these local academic checks. These verdicts apply to the ten assigned requirements only. The AI checks use local fixtures and provider-independent explanations.

## Local validation

| Check | Result |
| --- | --- |
| TypeScript with incremental compilation disabled | Passed |
| Source audit | Passed with 11 advisory unused-component candidates. No removals. |
| Unit tests | 827 passed, zero failures or skips |
| Dependency audit, production packages, high threshold | Zero known vulnerabilities reported |
| Production build and private exam-bank scan | Passed. Scanned 153 JavaScript assets for 1,539 protected explanations. |
| Phase 6 API and Chromium | Both passed in isolated processes with disposable accounts and loopback fixtures. Tested practice receipt expiry after filing, exam archive projections, same-ID version isolation and a new classroom submission invalidating approval. |
| Phase 4 and 5 browser regressions | Both passed. Includes classroom grading and release, role restrictions, approval and withdrawal, scheduling, family summaries, center exports and onboarding. These runs used the earlier build on `7fce62b`, before the final header, receipt-retention and copy refinements. |
| Patch and whitespace | Clean diff. Patch application checked against the unmodified base with a temporary Git index. |

The integration runner invokes the academic suite for both `--phase-6` and the default `--all`. The combined `--all` run awaits Agent 2. Run the dedicated checks after installing the project’s locked dependencies and the browser tooling specified by the repository.

```sh
npm run typecheck -- --incremental false
npm run audit:source
npm test
npm audit --omit=dev --audit-level=high
npm run build
npm run verify:exam-bank-client
env -u SAT_BROWSER_TESTS npm run test:integration -- --phase-6
SAT_BROWSER_TESTS=1 SAT_TEST_ARTIFACT_DIR="$(mktemp -d)" npm run test:integration -- --phase-6
SAT_BROWSER_TESTS=1 npm run test:integration -- --phase-4
SAT_BROWSER_TESTS=1 npm run test:integration -- --phase-5
git diff --check
```

**Visual checks.** The six widths were 320, 375, 390, 768, 1366 and 1920 CSS pixels. The additional 200% CSS zoom check ran at 1366 pixels. Chromium checked keyboard focus, reduced motion, page width and control fit in light and dark. The first run caught a clipped Studio AI header on Help at 200%. The academic pages now use the available header width for controls. Inspected mobile dispute submission, approval, progress, attempt filtering, calibration and homework evidence, plus the corrected magnified header. The calibration test now finds the combobox by its accessible name. These targeted checks do not constitute a full accessibility audit.

## What to check

- **Student progress.** Open Analytics to compare practice, exam results, skills, confidence and current versus previous Monday-to-date practice. Score history keeps entered results separate. The estimate is a 95% Wilson interval for practice accuracy after eight fresh independent responses per section. It does not convert question counts into scaled SAT scores. Explanations and practice actions work without a provider. In Studio AI the authorized Study Agent can also request the weekly evidence.
- **Practice.** Record optional confidence before feedback, separately from guessing or help. The offline practice path retains it through reconnect. A retry returns the locked declaration. The workspace rejects edits to saved confidence. Timed exams have no new controls.
- **Instructor analytics.** The class report counts assigned pairs, distinct participants and released questions separately. The owner can open supporting attempts with detailed reporting access. Distractors use a minimum of three distinct respondents per version with no subgroup drill-down. Numeric-answer summaries and skips remain separate.
- **Follow-up.** Attach a lesson to an independent homework mistake after release. The learner completes it and takes fresh skill checks. A shared reservation prevents reuse between personal and classroom checks. One skill cannot have overlapping active paths in a classroom. The comparison shows matched learners, missing evidence and the dates of the activity. A corrected source closes obsolete checks.
- **Calibration.** An owner and approved grading delegate independently score the same sample against four criteria. Compare only after both submit. The owner records a reasoned decision. The reference decision does not automatically publish a score or overwrite human rubric history.
- **Disputes.** Open Answer disputes and corrections in Help, student mistakes, instructor feedback or admin security. A learner can dispute a released answer. Classroom owners review classroom cases. The primary administrator reviews personal cases. The server binds approval to the reviewer, case, key, reason, affected records and next revision. A single conditional write commits the decision and audit. Reversal is restricted to isolated test storage.

## Expected and observed evidence

| Scenario | Expected | Observed |
| --- | --- | --- |
| Entered score, graded set and correction | Keep entered scores and counts fixed, update accuracy and confidence groups once | The isolated API checks retained the entered score and one practice. The revised response counted once in overall, high-confidence and current-week results. |
| Missing or assisted work | No invented growth or mastery credit | Focused tests covered unmatched weeks, empty evidence, guesses, repeated questions and assistance. |
| Class report | Separate assignment, learner and question denominators | The fixture counted one of four assigned pairs, two of two participants and one graded response. Removal withdrew drill-down access. |
| Reteaching and calibration | Retain original grade and private rubric until authorized review | Two eligible learners, one participant, one matched follow-up and one missing follow-up. The grader comparison showed a two-point disagreement. Original rubric remained unchanged. |
| Dispute and approval | Rejection and preview make no academic changes. Concurrent retries count once. | An interrupted write left no grade change. Three simultaneous approvals and a retry produced one revision from 0/1 to 1/1. Reversal restored 0/1 in the isolated copy and retained both events. |

## Reporting handoff

Read the [academic contract](PHASE-6-ACADEMIC-CONTRACT.md) before combining changes. The academic routes are `/api/academic-review`, `/api/classrooms/[id]/learning-report` and `/api/classrooms/[id]/evidence`. All use current server identity and account-bound requests. Reuse `correctionFixture` with current authorized parent, center and administrative reports and CSVs. Register reporting tests in `scripts/phase6-academic.mjs`. Verify both release and withdrawal after combining the changes.

**Still open.** The other agent’s presentation and reporting changes are absent. Cross-agent reports, CSV integration and the combined suite have no verdict. Hosted AI, real mail and live services were excluded. The independent review of F05 SAT dates is still required. No Phase 7 work is included.

## Changed files

- `app/api/academic-review/` — `route.ts`
- `app/api/account/learning-feature/` — `route.ts`
- `app/api/classrooms/[id]/evidence/` — `route.ts`
- `app/api/classrooms/[id]/learning-report/` — `route.ts`
- `app/api/exams/history/` — `route.ts`
- `app/api/practice/grade/` — `route.ts`
- `app/api/questions/` — `route.ts`
- `components/templates/` — `WorkspacePageContent.tsx`
- `docs/` — `PHASE-6-ACADEMIC-CONTRACT.md`, `PHASE-6-AGENT-1-ACCEPTANCE.md`
- `features/academic/` — `ReviewBoard.tsx`, `review.css`
- `features/academy/` — `StudyAgentPanel.tsx`
- `features/classrooms/` — `ClassroomDetail.tsx`, `ClassroomWorkspacePage.tsx`, `StudentClassroomDetail.tsx`, `TeacherIntelligencePanel.tsx`, `TeachingEvidence.module.css`, `TeachingEvidence.tsx`, `class-learning.css`
- `features/permissions/` — `PermissionPanel.tsx`
- `features/studio/` — `PracticeReflection.tsx`, `student-ui.css`, `useLearningFeature.tsx`
- `features/studio/views/` — `AcademicProgress.tsx`, `HistoryView.tsx`, `InsightsView.tsx`, `PracticeView.tsx`, `practice-session.css`, `student-analytics.css`
- `lib/domain/` — `academic-evidence.ts`, `academic-progress.ts`, `academic-review.ts`, `class-learning-report.ts`, `practice-reflection.ts`, `student-analytics.ts`, `teacher-intelligence.ts`, `teaching-evidence.ts`
- `lib/server/` — `academic-calculation.ts`, `academic-records.ts`, `academic-review.ts`, `academic-version.ts`, `desk-revision.ts`, `exam-history-store.ts`, `lesson-desk.ts`, `practice-draw.ts`, `practice-receipts.ts`, `study-agent.ts`, `teaching-evidence.ts`, `workspaces.ts`
- `scripts/` — `phase3-offline.mjs`, `phase5-layout.mjs`, `phase6-academic.mjs`, `phase6-corrections.mjs`, `phase6-student.mjs`, `phase6-teaching.mjs`, `test-integration.mjs`
- `test/` — `phase6-corrections.test.ts`, `phase6-student.test.ts`, `phase6-teaching.test.ts`
