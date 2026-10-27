# SAT Studio — 90-feature inventory and balanced delivery plan

Audited branch: `dev` of `abodulla/sat` on 2026-10-27. This is an evidence-based **source audit**, not proof of production readiness or complete browser-level acceptance testing. All changes here and all future implementation work remain on **the existing dev branch**, unless the owner explicitly instructs otherwise. `main` is not changed.

## Source-audit status definitions

- **Existing:** The underlying workflow or feature has identifiable source implementation (still requires end-to-end acceptance testing).
- **Partial:** Some UI, data model or simplified workflow exists, but one or more essential requirements remain missing.
- **Not built:** The selected user-facing workflow has no implementable end-to-end version (there may be adjacent primitives).

**Count:** 26 existing, 42 partial, 22 not built, **90 total**. This is not a percentage-complete estimate; an existing feature may still have defects and a partial feature may require substantial work.

## Source evidence

- Exam questions, module routing, deadlines and review: `lib/domain/mock-exams.ts`, `lib/server/mock-exams.ts`, `features/exams/`, `test/mock-exams.test.ts`.
- EST I and ACT current coverage: `lib/domain/exam-blueprints.ts`, `features/exams/ExamBlueprintPanel.tsx`.
- Practice and study progress: `features/studio/views/`, `features/academy/`, `features/study/`, `lib/domain/study.ts`.
- Teacher/student workflows: `lib/classrooms.ts`, `features/classrooms/`, `lib/server/teacher-bank.ts`, `lib/domain/teacher-intelligence.ts`.
- Persistent state and permissions: `lib/server/workspaces.ts`, `lib/server/auth/`, `lib/server/storage/`, `docs/ARCHITECTURE.md`.
- Checks: `.github/workflows/validate.yml` runs typecheck, tests, build and integration checks for `dev`.

## Feature-by-feature results

### Exams and practice (1–10)

| # | Feature | Source-audit status | Evidence / remaining gap |
|---:|---|---|---|
| 1 | 98-question adaptive SAT simulator | **Partial** | 98-question, four-module timed exam exists; adaptive route and numeric-entry Math within full exam absent. |
| 2 | EST I simulator | **Partial** | EST I blueprint is displayed; no end-to-end EST I test. |
| 3 | ACT simulator | **Partial** | Enhanced ACT blueprint is displayed; no end-to-end ACT test. |
| 4 | EST II subject exams | **Not built** | No EST II subject blueprint, question bank, or runner. |
| 5 | Topic-based practice | **Existing** | SAT topic and difficulty filters with practice sets. |
| 6 | Custom quizzes | **Existing** | Teachers can compose classroom quizzes and activities. |
| 7 | Timed and untimed modes | **Existing** | Practice supports both; exams and assigned attempts use enforced timers. |
| 8 | Realistic exam navigation | **Partial** | Module timer, questions, navigation and flags exist; full official-style flow/breaks remain. |
| 9 | Desmos graphing calculator | **Partial** | Safe graphing utility exists; not actual Desmos integration. |
| 10 | Teacher-approved generated exams | **Not built** | No AI exam generation or teacher approval/publishing workflow. |

### AI, teaching, personalization (11–20)

| # | Feature | Source-audit status | Evidence / remaining gap |
|---:|---|---|---|
| 11 | AI SAT tutor | **Partial** | Chat uses an optional server-side model; fallback is guided/rule-based. |
| 12 | AI Mistake-to-Mastery | **Partial** | Mistake notebook/recovery verification exists; automatic AI diagnosis and remediation absent. |
| 13 | AI-generated checked questions | **Not built** | No generation, validity checking, or human approval. |
| 14 | Personalized study plan | **Partial** | Basic weakest-area plan, calendar and recommendations; no comprehensive scheduler. |
| 15 | Score prediction | **Partial** | Clearly unvalidated score trend range; no statistically calibrated prediction. |
| 16 | Adaptive difficulty | **Partial** | 32-question adaptive-difficulty mini mock; not SAT-length adaptive routing. |
| 17 | Stepwise explanations and hints | **Partial** | Question explanations and tutor guidance; no consistent interactive hint ladder. |
| 18 | SAT, EST and ACT tutor | **Partial** | SAT/general teaching context only; not exam-specific EST or ACT tutoring. |
| 19 | Misconception pattern diagnosis | **Partial** | Mistake labels and review logs; no reliable automatic diagnosis. |
| 20 | Next learning recommendation | **Existing** | Weakest-area practice recommendation and study actions. |

### Student study (21–30)

| # | Feature | Source-audit status | Evidence / remaining gap |
|---:|---|---|---|
| 21 | Student dashboard | **Existing** | Scores, progress, goals, and study shortcuts. |
| 22 | Daily practice | **Existing** | Daily practice goals and plan. |
| 23 | Target scores | **Existing** | Target-score setting and gap display. |
| 24 | Weak skill detection | **Existing** | Per-category accuracy and weakest-area indicators. |
| 25 | Vocabulary flashcards | **Not built** | No vocabulary deck with review sessions. |
| 26 | Grammar rule library | **Not built** | No structured browseable grammar lesson library. |
| 27 | Math concept library | **Not built** | No structured concept/lesson library. |
| 28 | Spaced repetition | **Partial** | Due-review schedule is heuristic; no full item-level scheduler. |
| 29 | Mistake notebook | **Existing** | Review incorrect questions and record causes. |
| 30 | Streaks and badges | **Existing** | Study streaks and badges exist. |

### Teacher intelligence (31–40)

| # | Feature | Source-audit status | Evidence / remaining gap |
|---:|---|---|---|
| 31 | Teacher analytics dashboard | **Existing** | Per-class completion, topic and student insights. |
| 32 | Student reports for teachers | **Partial** | Classroom views expose student results; robust exportable reports absent. |
| 33 | Classroom comparison | **Partial** | Per-student classroom overview exists; deeper comparisons/cross-class metrics absent. |
| 34 | At-risk student support | **Partial** | Due-work and low-accuracy signals; no transparent intervention workflow. |
| 35 | AI lesson suggestions for teachers | **Not built** | No teacher-facing model-backed lesson recommendations. |
| 36 | Automatic objective grading | **Existing** | Server-side grading for question attempts. |
| 37 | Manual rubric grading | **Partial** | Teacher text feedback exists; structured rubrics and manual scores absent. |
| 38 | Reports and exports | **Partial** | History and results UI exists; full class/learner report exports absent. |
| 39 | Attendance | **Not built** | No attendance register or attendance rules. |
| 40 | Classroom announcements | **Not built** | No announcements module. |

### Classrooms (41–48)

| # | Feature | Source-audit status | Evidence / remaining gap |
|---:|---|---|---|
| 41 | Teacher classroom creation/invites | **Existing** | Teachers create rooms and provide private join codes. |
| 42 | Students join classrooms | **Existing** | Student access requests with teacher approval. |
| 43 | Assignments to classes or subsets | **Partial** | Class-wide assignments available; individual/group targeting absent. |
| 44 | Assignment deadlines | **Existing** | Due dates and server-enforced eligibility. |
| 45 | Submission history | **Existing** | Submitted attempts and scores available in classroom views. |
| 46 | Reminders | **Partial** | Study calendars and due dates; no dependable notification delivery. |
| 47 | Classroom calendar | **Not built** | Personal study calendar exists, not shared class schedule. |
| 48 | Teacher–student feedback conversations | **Partial** | Instructor written feedback exists; no threaded conversation. |

### Question authoring (49–58)

| # | Feature | Source-audit status | Evidence / remaining gap |
|---:|---|---|---|
| 49 | Central question bank | **Partial** | Instructor-specific bank exists; shared moderated bank absent. |
| 50 | Teacher question builder | **Existing** | Teacher can author, edit, tag and publish original MCQs. |
| 51 | Question upload from documents/images | **Partial** | Private classroom file attachments exist; import into question bank absent. |
| 52 | Automatic question tagging | **Not built** | Manual tags only. |
| 53 | Difficulty labels | **Existing** | Question difficulty labels and practice filters. |
| 54 | Grouped passage items | **Partial** | Per-question passage support; no reusable linked passage set model. |
| 55 | Math graphs and equations in questions | **Partial** | Graphing utility; no complete structured graph/equation authoring. |
| 56 | Question version and approval | **Partial** | Question revisions and draft/publish/archive; no second-person approval. |
| 57 | Question quality reports | **Not built** | No reviewer quality/ambiguity analysis pipeline. |
| 58 | Reusable quizzes | **Partial** | Teacher bank questions are reusable in activities; reusable whole-quiz templates absent. |

### Analytics and mastery (59–68)

| # | Feature | Source-audit status | Evidence / remaining gap |
|---:|---|---|---|
| 59 | Score charts | **Existing** | Student score-trend chart and history. |
| 60 | Skill analytics | **Existing** | Topic/category accuracy and mastery view. |
| 61 | Time per question analytics | **Not built** | Session/module timing only. |
| 62 | Difficulty analytics | **Partial** | Difficulty-aware question selection, without detailed performance breakdown. |
| 63 | Compare exams | **Partial** | Historical trend and exams; no detailed side-by-side comparison. |
| 64 | Score-target gap | **Existing** | Latest score versus saved target. |
| 65 | Readiness and confidence | **Partial** | Readiness map and learning indicators; not validated readiness/confidence score. |
| 66 | Weekly/monthly summaries | **Partial** | Calendars and history support review; no consolidated periodic summary/report. |
| 67 | Careless versus knowledge-gap trends | **Partial** | Student-selected mistake causes; no robust aggregates/intervention views. |
| 68 | Mastery after review | **Existing** | Recovery verifies new correct answers on distinct questions. |

### Motivation (69–74)

| # | Feature | Source-audit status | Evidence / remaining gap |
|---:|---|---|---|
| 69 | XP and levels | **Not built** | No XP/level progression. |
| 70 | Badges | **Existing** | Optional learning achievements. |
| 71 | Opt-in leaderboard | **Existing** | Nickname-only, opt-in classroom leaderboard. |
| 72 | Challenges | **Not built** | No defined practice challenges. |
| 73 | Milestones | **Partial** | Achievements exist, but configurable milestone journeys absent. |
| 74 | Streak recovery | **Not built** | No deliberate streak-repair mechanic. |

### Security, storage and reliability (75–80)

| # | Feature | Source-audit status | Evidence / remaining gap |
|---:|---|---|---|
| 75 | Role-based authorization | **Partial** | Student/teacher route checks exist; admin and granular roles absent. |
| 76 | Transactional storage and backups | **Partial** | Some compare-and-set protections; classroom writes and recovery are not transactional. |
| 77 | Authentication and recovery | **Partial** | Password login/session flows exist; comprehensive recovery/security lifecycle missing. |
| 78 | Audit logs | **Not built** | No durable role-scoped action history. |
| 79 | Admin tools | **Not built** | No management console for moderated operations. |
| 80 | Tests and performance | **Partial** | Typecheck/unit/build/integration CI exists; e2e accessibility/load/security audits absent. |

### Advanced learning experiences (81–90)

| # | Feature | Source-audit status | Evidence / remaining gap |
|---:|---|---|---|
| 81 | Battle mode | **Not built** | No competitive practice mode. |
| 82 | Learning Detective | **Not built** | No interactive debugging/reasoning quest. |
| 83 | Exam-day simulation | **Partial** | Timed four-module mock exists; missing full SAT break/tools/test-day details. |
| 84 | Smart retest | **Partial** | Different-question practice/recovery exists; no programmed retest workflow. |
| 85 | What-if score planner | **Existing** | Interactive scenario calculator and study-task actions. |
| 86 | Adaptive learning path | **Partial** | Recommendations and mastery map exist; no evolving prerequisite-driven path. |
| 87 | Teacher AI assistant | **Not built** | No teacher-assistant workflow. |
| 88 | Moderated peer matching | **Not built** | No matching, moderation or safety controls. |
| 89 | Explain-your-reasoning learning flow | **Partial** | Tutor prompts support explanation; no structured capture/feedback workflow. |
| 90 | Readiness map | **Existing** | Eight SAT skill domains with measured/unassessed indicators. |


## Balanced implementation order (work stays on dev)

### Release A — Protect data and complete SAT fundamentals

1. **Storage and access first:** #75, #76, #77, #78, #80. Introduce transactional classroom operations and tested migration/backups. Preserve old record formats and isolate teacher/student access; add audit records for sensitive actions.
2. **SAT exam parity:** #1, #8, #9, #83. Complete SAT-length adaptive modules, numeric-response Math within the runner, flagging/return-to-review, server-deadline and break handling. SAT-style practice must remain explicitly independent and uncalibrated; do not promise official scaled scores.
3. **Teacher grading correctness:** #37, #43, #56. Make existing classroom authoring and submission history safe as capabilities expand.

**Acceptance gate:** all legacy workspace and classroom fixtures load without data loss; concurrent updates never silently erase a class/student response; teacher-only routes reject student requests; timed SAT answers cannot be edited after server deadline; all 98 practice items are unique within each attempt and the Math response mix is validated; build/integration tests pass.

### Release B — Learn from mistakes and deliver real teaching value

Prioritize #11–#14, #17–#20, #25–#29, #49–#58, #68, #84–#86, #89. Use teacher-reviewed, original/licensed item content; deterministic validation before any AI item is assigned. Deliver lesson libraries, explain–retry–review flow, tailored practice, teacher question management, and progress checks. Never represent generated material or predictions as official exam content.

**Acceptance gate:** incorrect answer opens an accurate explanation, structured cause, different approved follow-up question, later review, and verified recovery record; authorized instructors can import/review/publish questions without exposing answer keys early; old workspace history remains usable.

### Release C — Teacher and classroom operations

Prioritize #31–#40, #41–#48, #59–#67, #87: permission-checked reporting, rubrics, targeted assignments, submissions, reminders, class calendars, announcements and usable teacher AI assistance where configured.

**Acceptance gate:** a teacher can create a class, admit a student, assign specifically scoped work, receive and grade a submission, send feedback, review mastery, and export a privacy-safe class report. Student data and feedback are not disclosed across classes.

### Release D — Expand to EST I, ACT, then EST II

Prioritize #2, #3, #4, #18, with the exact exam rules/content rights independently checked before implementations are labeled exam-realistic. Separate blueprints, modules, answer types, scoring and item banks; avoid reusing SAT scoring assumptions.

**Acceptance gate:** each supported format has a reproducible question blueprint, valid timing/answer types, original or authorized questions, fully working start/save/submit/review flows and independent reporting.

### Release E — Advanced analytics, motivation and optional social features

Complete #15, #16, #30, #69–#74, #81, #82, #88, #90 and remaining quality gaps. Competitive/social features are optional, moderated, privacy-aware and disabled by default where appropriate. Score projection and readiness remain clearly labeled estimates unless validated.

**Acceptance gate:** opt-in and opt-out work; no private identifiers appear on rankings; XP cannot be trivially duplicated by repeated writes; performance and accessibility budgets are tested; no student is forced into peer matching.

## Data-preservation and merge rules

- Commit further work **only on `dev`**. No new branches. No merge or production deployment without explicit owner instruction.
- Preserve browser keys `sat-studio-mode-v2`, `sat-studio-local-v2`, `sat-studio-demo-v2`; Redis prefix `sat-studio:next:v2:`, Blob prefix `sat-studio-accounts-v3/`, cookie `sat_session_next`.
- Add schema migrations with back-compat, restore tests and rehearsed backups before changing any existing cloud record shape or storage provider.
- Maintain the existing dark navy/lime design and present student/teacher workflows; expand via components rather than replacing the app.
- Only original or properly licensed SAT/EST/ACT questions can be stored or served. Always distinguish independent practice from official, calibrated assessments.
- `README.md` describes current MVP concurrency limitations. Do not claim school-grade production readiness without load, privacy, security and safeguarding review.
