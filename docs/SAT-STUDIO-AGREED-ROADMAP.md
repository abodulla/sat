# SAT Studio — Agreed Development Roadmap and Status

Updated January 2, 2027. Public-safe project handoff, based on shared project decisions and tracked repository evidence. This is not a complete workspace export or a fresh execution of the test suite.

## Release strategy

- Build an initial working web release to introduce SAT Studio to users.
- Prioritize functional core and advanced features over comprehensive UI redesign.
- Collect additional features and deliver them in later releases.
- Phases organize work; do not require every phase to be fully completed before the initial release. Select features by release needs and dependencies.
- Preserve completed work; verify current code and tests before making changes.
- All development commits must target `dev-compined-workspaces` only. Do not modify or push to other branches.
- Students, parents, instructor applicants and learning centers can register without an invitation. Verify email before sign-in. Keep administrator registration disabled, instructor approval and hosted center review in place. Keep live checkout, community access and unapproved provider features disabled. Real invitations, production data writes, deployment and activation require separate authorization.
- AI Workspace is currently the default for all five roles. Dynamic remains implemented and tested, but is disabled by default. Preserve both layouts and historical preferences.

See [project instructions](../PROJECT-INSTRUCTIONS.md), [branch and validation rules](../AGENTS.md), [workspace availability](WORKSPACE-AVAILABILITY.md) and [beta status](../BETA_STATUS.md).

## Status definitions and evidence

- **Done:** implementation and relevant development/local acceptance are documented. Does not imply hosted or commercial readiness.
- **Pending:** implementation or a review exists, but required evidence, formal acceptance, configuration or human approval remains.
- **Remaining:** a release activity or feature requirement has not been completed or its original specification has not been recovered. Unverified is not synonymous with unimplemented.

Repository inspected at `f58d15a613156635fc3b9a31de0da47851d8a343` on the authorized branch. Latest successful [validation run](https://github.com/abodulla/sat/actions/runs/52604374914) was December 29, 2026 at `fac152a066784a758f22bb21510201c95ab9dc76`: quick, test, security and browser-acceptance all succeeded. The December 30 [run](https://github.com/abodulla/sat/actions/runs/52805016020) at `3109844` was skipped. The current head is not independently certified by that earlier success. Ordinary development pushes can skip CI by policy. No validation marker, new workflow run, release or deployment is authorized by this status-only update.

The [workspace review](WORKSPACE-REVIEW.md) records 901 unit tests, 2,920 workspace browser checks across 73 role destinations, 96 public and 32 account layout checks, 53 email policy checks, production build, isolated API tests, and a client scan of 175 assets against 1,539 protected explanations. These are recorded results from that revision, not tests rerun for this handoff.

## Repository implementation sequence (Phases 0–10)

The tracked implementation sequence is not a verified one-to-one mapping of the original 15-phase conversation roadmap.

| Phase | Done / documented implementation | Pending and remaining | Evidence |
| --- | --- | --- | --- |
| 0 Preparation | Five roles, account isolation, invitation flow, persistence, offline retry, exam recovery, local backup/restore and undo; structural content checks and moderation controls | Independent academic/rights review, approved staffing, hosted storage and independent backup/restore rehearsal; preparation gate open | [Preparation register](../PREPARATION_STATUS.md), [recovery](PREPARATION-RECOVERY.md) |
| 1 Identity and platform | Account access, verification/reset, scoped onboarding, security and review gates, platform audit; development acceptance passed | Hosted email and identity, privileged factor provisioning, staff identity review | [Phases 1–2 verification](PHASES-1-2-VERIFICATION.md), [beta status](../BETA_STATUS.md) |
| 2 Learning and parity | Learning workflows, saved preferences, smart revision, role navigation and student workspace parity; development acceptance passed | Real-device and hosted evidence; academic review | [Phases 1–2 verification](PHASES-1-2-VERIFICATION.md) |
| 3 Educational content, practice and exams | Question bank, lessons, vocabulary, Geometry Lab, planner, offline sets, timed full/compact/section exams, recovery, results/history, shared AI and Dynamic data | Independent solving, rights, difficulty calibration and real-device/hosted persistence | [Practice and exams](PHASE-3-PRACTICE-EXAMS.md), [student workspace](PHASE-3-STUDENT-WORKSPACE.md), [content](PHASE-3-EDUCATIONAL-CONTENT.md) |
| 4 Teaching and entitlements | Classroom ownership, activities, timed quizzes, preview, assignment release, deadlines, private notes, feedback, scheduling, plan engine, admin controls, metered allowances | Formal acceptance on designated candidate and commercial/hosted approvals; no live checkout | [Classroom acceptance](PHASE-4-ACCEPTANCE.md), [completion report](PHASE-4-COMPLETION-REPORT.md), [entitlements](PHASE-4-ENTITLEMENTS.md) |
| 5 Family and center | Independent guardian consent, reports, calendar/reminders, appointments, room/branch reservations, capacity, delegated duties, sponsorship controls | F05 independently reviewed SAT date registry; multi-site operational trial; documented formal hold | [Phase 5 acceptance](PHASE-5-ACCEPTANCE.md) |
| 6 Academic reporting and corrections | Shared academic evidence, mastery, correction previews/reversals, independent review, family approvals, center reports, administrator analytics and support; 20 passing acceptance rows | Formal sign-off, F05 dependency, hosted permissions and data evidence | [Phase 6 acceptance](PHASE-6-ACCEPTANCE.md), [academic contract](PHASE-6-ACADEMIC-CONTRACT.md) |
| 7 Advanced features and operations | Confirmed AI proposals, handwriting/voice flows, opt-in peer matching and battles, teaching drafts, gifts, billing reconciliation, incident/support and recovery controls; 25 passing acceptance rows | Live AI reliability/quality, privacy, usage/accounting checks, moderator coverage, production recovery and formal sign-off; community/checkout remain closed | [Phase 7 acceptance](PHASE-7-ACCEPTANCE.md), [security and infrastructure](PHASE-7-SECURITY-INFRASTRUCTURE.md) |
| 8 Integration and quality | Both layouts across all five roles, AI default, overview redesign, responsive navigation, role-specific Help, accessibility and regression checks; 28 documented workflow reconciliations | Human accessibility/design review (original AI cloud design unavailable in recorded review), hosted and human gates D01–D09, latest candidate acceptance | [Phase 8 acceptance](PHASE-8-ACCEPTANCE.md), [workspace review](WORKSPACE-REVIEW.md) |
| 9 Internal review | Review runbook exists; several academic items corrected; local demonstration preparation, verification and restore commands exist | Complete internal rehearsal, independent educator feedback, record defects and retest, owner approval before any outreach; Windows/Edge dress rehearsal remains | [Beta runbook](SAT-BETA-RELEASE-RUNBOOK.md), [local demonstration](../DEMO-READY.md) |
| 10 Official launch | Launch checklist, policy/pricing pages, monitoring and deployment guidance | Approved domain/HTTPS, monitored support, policy and privacy decisions, approved pricing/terms, sandbox provider checks, reviewed release and explicit deployment authorization | [Official launch](PHASE-10-LAUNCH.md) |

## Done — feature groups

The following are documented implementation coverage, not an exhaustive per-feature sign-off.

| Area | Implemented / development-tested capabilities |
| --- | --- |
| Public web | 12 public routes, searchable Help, introduction, learning information and policy/pricing pages; public policy copy awaits approval |
| Student | Practice and filters, question bank, saved questions, vocabulary/flashcards, lessons/Geometry Lab, timed exams, numeric Math, flags, autosave/resume, history, analytics, mastery, planner/calendar, class enrollment, assignments, feedback, messages and recovery |
| Instructor | Owned/delegated classes, enrollment, activity/quiz building, preview, review release, individual deadlines, grading, feedback, notes, analytics, attendance, scheduling, approved follow-ups and draft controls |
| Parent | Per-child and per-guardian consent, permitted progress and assignments, calendars, reminders, appointments and gift preview; withdrawal and export isolation |
| Learning center | Staff and instructor permissions, branch/room availability, reservations, class capacity, approved management/reporting, attendance and sponsored seats |
| Administrator | Role/staff review, access grants, feature catalog and prepaid plan management, support/incident cases, learning analytics, correction review, audit and recovery |
| AI and access | Tutor/Study Agent, guided fallback, confirmation-only changes, role-restricted drafts, usage limits and safety checks; live service approval separate |
| Platform | Account-bound revisions, conflict recovery, export/import, isolated restore/undo, protected assessment keys, server-side authorization, both workspace designs and theme support |

Academic inventory per [beta status](../BETA_STATUS.md): 637 practice items (250 Math, 387 Reading and Writing), two 98-item full forms, one diagnostic, four independent section sets, 352 vocabulary terms/flashcards, 37 lessons, 10 video lessons, five guides and ten challenges. These counts are structural, not independent editorial approval. The latest workspace review reports 2,046 review records and 144 legacy records missing rights declarations. Do not expose protected prompts, answer keys or review packets.

## Pending — release gates and approvals

| Gate | Required evidence / action |
| --- | --- |
| Identity | Hosted email verification/reset, Google redirects, administrator second factor, account lifecycle and staff credential review |
| Educational quality | Independent solving, answer/distractor and explanation review, difficulty and fairness, provenance/licenses, accessibility, F05 approved SAT test dates |
| Saved work/exams | Intended storage, multi-device sync, offline/reconnect, time limits, expiry and durable history |
| Permissions | Hosted cross-role/cross-campus access, consent withdrawal, concurrent requests, scoped exports and staff revocation |
| AI and billing | Live provider reliability and academic quality, metering and outage recovery, approved benefits/prices/terms, Paymob sandbox signed callbacks and reconciliation/refunds |
| Accessibility | Representative users, physical phones/tablets, assistive technology, native zoom and high contrast |
| QA | Four successful validation jobs on exact reviewed candidate; defect log and targeted regression retest |
| Recovery | Independent backups, write fencing, isolated hosted restore, rollback, reconciliation and recovery targets |
| Staffing | Named support, moderation, privacy, academic review and incident escalation owners; coverage and retention approved |

Source: [Phase 8 decisions D01–D09](PHASE-8-ACCEPTANCE.md#decisions). Local implementation cannot substitute for these gates.

## Remaining — actionable sequence

1. Recover the original 15-phase roadmap, original master prompt and individual 161-requirement register from authorized project sources; map them to existing code/evidence without duplicating implemented features.
2. Select the feature-first initial release scope; distinguish implemented, locally tested, formally accepted, pending and remaining requirements. Fix functional blockers and protect data/permissions before optional UI polish.
3. Complete authorized independent academic and rights review, including the F05 date registry; keep unresolved content out of approved release scope.
4. Rehearse the local demo with synthetic accounts, both layouts where enabled, recovery, core student/teacher/family/center/admin journeys, and target hardware. Resolve defects and record results.
5. Obtain separate approval for a private staging review, configuration and intended service tests; complete hosted identity, storage, AI, permissions, backup/rollback, security, privacy and accessibility evidence.
6. Review the exact release candidate and complete required CI and human approvals under AGENTS.md. Do not trigger a release validation or deployment solely to update documentation.
7. Obtain explicit approval before activating paid access/community, contacting users or deploying. Track deferred functional enhancements and optional UI work for subsequent releases.

## Historical shared-project roadmap (15 phases)

December 23, 2026 shared-project snapshot, preserved for continuity only. The original plan described 86 core and 75 additional requirements (161 total): 68 passed phase testing, 28 partially verified, 65 awaiting verification (42.2%, 17.4%, 40.4%). These figures are historical and must not be treated as current completion or as proof that 65 features are unimplemented. No updated percentage can be calculated responsibly without the original requirement IDs and current evidence.

| Original phase | Previously reported scope | Historical status |
| --- | --- | --- |
| Preparation | Reliability and baseline | External checks pending |
| 1 | Access and preferences | Tests passed |
| 2 | Content and course building | Tests passed |
| 3 | Student practice and exams | Internally complete |
| 4 | Teaching and center operations | Partial |
| 5 | Family communication | Partial |
| 6 | Results and corrections | Partial |
| 7–15 | Original detailed descriptions not recovered | Unknown; see separate repository sequence for documented Phases 7–10 |

No invented requirements or phases. The tracked [97-entry feature inventory](PHASE-1-FEATURE-INVENTORY.csv) is a different source and must not be substituted for the 161-requirement register.

## Implementation rules and handoff

For each selected feature, define expected behavior, dependencies, access permissions, persistence, error handling and acceptance tests. Reuse existing implementation. Record revision and exact evidence; distinguish hosted checks from fixture tests. Prioritize functionality over optional presentation improvements, but preserve accessibility and usability. Keep private chats, credentials, personal data, student records and protected assessment material outside the public repository. Refer to the existing private backup process for authorized workspace migration; this document does not migrate personal memories or export other users' chats.
