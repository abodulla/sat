# SAT Studio private beta

**Closed.** Working branch `dev-compined-workspaces`, baseline `8c10fcc7d99ba29dfdd7ead0f9abae2b6e1408c1`. Preserve the invitation gate and keep checkout and community access closed. No real invitations, payments or production writes.

## 0 · Preparation

[Preparation register](PREPARATION_STATUS.md) and [baseline validation](https://github.com/abodulla/sat/actions/runs/50179515177) are historical evidence. New local checks use isolated storage and accounts. The dedicated Vercel project's latest ready staging deployment at inspection was [6bc19e8](https://sat-studio-staging-nqmfu8ael-abdallahmoaz506-2547.vercel.app) from dev-v2-dashboard. No deployment authorization was supplied. Git deployment is disabled for this branch. Automatic approval review rejected a protected Vercel health request because the tool could create or reuse a share link valid for up to 23 hours, expanding access without approval. Only deployment metadata was checked. No link was created here.

| Requirement | Reproduction and limits |
| --- | --- |
| WORK-01, SAVE | Local auth Chromium interrupted practice, both workspaces and recovery across sessions. A device must sync before another can resume. |
| BACKUP | Workspace backup and preparation tests cover restoration, undo, corrupt archives, revision races and permissions. Hosted restore and deployment rollback require an authorized isolated host. |
| ROLES, AC02 + WEB01 | Integration and local auth cover invitations, session recovery and role boundaries. Real inbox and Google redirects require provider configuration. |
| WEB08 | Billing tests use an isolated simulator. Checkout stays closed. |
| SHARING | Preparation integration and guardian browser checks cover independent permissions, concurrent withdrawal, sibling and export isolation. Verify streaming on the intended host. |
| ST04, REVIEW | Browser filter persistence and exact-skill recovery tests. Verified practice requires five distinct unassisted answers and a later session at least 48 hours after the first. |
| QA04 + WORK-04 | Rechecked 1,710 review records at baseline. Four full-form slices do not satisfy four independent section sets. Human academic and rights decisions remain outstanding. |
| CHAT-PREP | Test fixtures exercise moderation. Actual human coverage, escalation ownership and retention approval remain outstanding. |
| EXAM | Integration tests cover timing, extended time, concurrent completion, reconnect and receipts. Browser tests cover numeric entry and breaks. |

No separate 140-check or enabled-trials register was found in the supplied branch. The historical 97-entry feature inventory is a different document.

## 1 · Identity

Added role-scoped onboarding answers, opt-in draft restoration and a limited instructor statement for pending reviewers. These self-reports do not verify credentials. Administrator sign-in on Vercel or with SAT_STAGING=1 requires an operator-provisioned SAT_ADMIN_TOTP_KEYS server secret, a JSON map of authorized account UUIDs to unique random 160-bit uppercase Base32 keys. Provision each key separately and securely in the administrator's authenticator app before deployment. Use six-digit SHA-1 codes every 30 seconds. Never store this map in the repository. Administrator Google-only entry cannot bypass the password and code. Key or grant rotation invalidates the session. Isolated local development without this configuration retains existing access. RFC vectors, grant binding, malformed config and role-field rejection passed unit checks. Internal invitation governance and live provider validation remain open.

## 2 · Learning

Mistake-to-Mastery now has a Smart Revision Queue. It groups exact skills, prioritizes repeated misses, spaces recall and uses the current recovery cycle to schedule the delayed check. It hands off to the existing fresh-draw and grading APIs. No additional mastery credit comes from opening the queue. The admin report checks normalized stems, changed numbers, repeated diagram source and protected overlap without returning assessment content. Tests exercise sibling skills, duplicate IDs, the 48-hour boundary, numeric variations and diagram matching. Visual similarity beyond normalized diagram markup still needs a reviewer.

## 3 · Lessons, exams and inventory

Lessons includes a bilingual Geometry Lab with adjustable lengths, selectable parts, step playback, static proof, exact-skill handoff and a Tutor draft for confirmation. Lab resume state passes through the workspace and backup validator. It grants no academic credit. The bank adds 136 Math choices and reserves 196 new items for four section exams. The section API rejects standalone bank access as a full form. The earlier form slices remain available and are excluded from the independent count. The practice catalog has 637 items (250 Math, 387 Reading and Writing), including a core of 250 per section for mixed draws. Extended vocabulary items remain searchable. Structural checks caught a changed-number slope duplicate, replaced with a rate-of-rise interpretation. The [review register](docs/review/README.md) now covers 2,046 records. Before release, a separate sequence check found a shared 109-position answer pattern between the new Math practice questions and independent sections. Commit 7449dbd reshuffled the 172 unpublished section choice lists. The comparison verified every option set, keyed answer text, explanation and item ID against the previous edition. A regression rejects any common 12-answer run between those two sources. The review fingerprints changed. Use the current review packet only. All editorial decisions remain pending.

## 4 · Instructor

Published activities support student preview without opening an attempt or revealing keys. An instructor can confirm one same-skill follow-up per activity, excluding questions already assigned in that room. Private notes use a separate instructor, classroom and submission key with stale-write checks. Copying text to feedback does not publish it. Save feedback releases the reviewed text to the learner. The 40-question shortage test now uses hard Reading and Writing (27 available), since hard Math now has 81. The same rejection is required. The composer can hold answer reviews until the instructor releases them or a server timestamp passes. A grade stays visible while the review is held. The owner can extend a dated activity for the entire group without resetting timers, moving earlier or passing the scheduled release. Per-learner extensions and cross-class deduplication remain open.

## 5 · Family and center

The Families page simulates two guardians with separate, initially private settings using fictional data only. The signed-in guardian projection and live revocation path are unchanged. The center calendar now holds a separate inventory of physical rooms and equipment. Filter by location, minimum seats, equipment, step-free access and a future time. Reservations use conditional storage updates and half-open time ranges. Cancel a reservation before removing its room. Booking space does not create a class, enroll a learner or grant roster access. Centers can set a 1–200 student limit on a managed class. Both instructor and center approval check the limit inside the atomic edit. New requests may wait at capacity. No applicant gains access automatically. Delegated staff, linked timetable capacity, sponsored seats and broader institutional workflows still need end-to-end verification.

## 6 · Administration and community

Help now accepts support, incident and academic reports. Administrators can claim cases in Security, review the audit trail and respond. Incident and correction responses require a second administrator. A closed case never edits a question or certifies its rights. The current beta inbox is bounded to 500 cases and still needs an operator retention and escalation policy. Community replies require a visible parent, use an alias, go through moderation and lose quoted context on blocking or removal. Unread IDs, muting and quiet hours apply to community panel alerts. Chat is hidden for saved active exams. Keep both chat gates off until moderator coverage is confirmed. No peer direct messaging or attachments were added.

## 7 · Assistance, language and access

Tutor, Agent and coach now charge plan usage after a generated response and a session check. A guided outage response does not debit the plan. A duplicate operation identifier is rejected for 24 hours. Old clients without IDs and new attempts with new IDs cannot be correlated. Request throttles still count attempts. A delivered response lost after the server commits usage is a separate recovery risk. Study endpoints now reject saved active exams. G04 checks equivalence for integer linear equations locally in English or Arabic, declines unsupported notation and can copy work into a draft. It does not certify the starting equation or infer a misconception from an answer alone.

Role drafts require an operator to enable SAT_ENABLE_ROLE_DRAFTS=1 with a configured Tutor provider. Keep this disabled until data handling and the trial policy are approved. Every generation needs a user confirmation. Teaching materials use a controlled topic and an instructor tutoring allowance. Other roles have a request throttle and no new paid plan. Family prompts use currently permitted totals for a single learner. Center prompts use room capacities, accessibility and reservation counts. Admin prompts use assigned-case actions or aggregate queue counts. No private free text or IDs enter these provider prompts. The result is editable and cannot itself publish, schedule, enroll, message or approve. Case content, detailed timetable optimization and actual provider cost analysis remain outside this scope.

The English and Arabic menu switch covers public navigation, workspace navigation, page titles, role-constrained search and login controls. Arabic support remains partial in content, onboarding, status, settings and operational screens. The lab and step checker also have local language controls. No trial with an Arabic-speaking reviewer or assistive technology user has been certified.

The 120 deterministic tests in test/guidance-evaluations.test.ts passed locally. The distribution is 40 linear-equation cases, 30 word definitions, 20 Arabic notation cases, 20 ungraded-context omission cases and 10 configuration or throttle boundaries. This checks local helpers and prompt construction. No live academic result, 67/70 pass, model safety rate or provider accounting result may be inferred. Loopback integration separately exercises model outage, stale identities, role restrictions, confirmation, concurrent use, exhausted quotas and classroom answer redaction.

## 8 · Release audit

The runtime menus contain 23 student, 13 instructor, 8 parent, 9 center and 15 administrator entries. Shared Help is separate. The [old roadmap](docs/COMPLETION-ROADMAP.md) lists 24, 13, 9, 10 and 16 with seven public pages. The [historical checklist](docs/RELEASE-CHECKLIST-2026-11-13.md) covers another branch. A matching filename search on connected Drive also found no supplied 140-check register or trial authorization. Do not map these sources to 140 invented outcomes.

| Academic inventory | Available | Minimum | Qualification |
| --- | ---: | ---: | --- |
| Practice | 637 | 500 | 250 Math and 387 Reading and Writing. Mixed core uses 250 of each. |
| Full exams | 2 | 2 | 98 items each. Independently scored in local integration. |
| Diagnostic | 1 | 1 | 32 reserved questions. |
| Section sets | 4 | 4 | Two Math and two Reading and Writing, disjoint from both full exams. |
| Vocabulary | 352 | 300 | Also supplies the 352 flashcards. |
| Lessons | 37 | 30 | Each includes two checks. |
| Video lessons | 10 | 10 | Local silent WebM plus text. |
| Flashcards | 352 | 200 | Same terms as vocabulary. |
| Guides | 5 | 5 | Structured guides. |
| Challenges | 10 | 10 | Practice activities. |

Counts are structural. All new items need independent solving and human decisions on originality, rights, language and difficulty. The register distinguishes 1,297 current questions from 144 legacy records lacking declarations. The 196 section items and 196 full-form items are counted once. The extended vocabulary collection still makes the unfiltered catalog uneven.

| Gate | Evidence and remaining work |
| --- | --- |
| Identity | Local auth browser passed invited signup, refusal before verification, password reset, session revocation and cross-device recovery. Hosted email, Google login, factor provisioning, second-person privileged grants and account lifecycle trials remain open. |
| Academic | Structural inventory passes. Rights, calibration, independent review and Arabic content signoff are missing. |
| Saved work | Offline retry in Dynamic and Studio AI passed on loopback. Verify actual different devices and deployed storage. |
| Permissions | Integration covers enrollment, owner isolation, parent scope withdrawal during export, sibling isolation, staff decisions, chat moderation and case access. The last-seat race now admits one of two applicants and keeps the other waiting. Delegated staff and cross-campus operations remain unverified. |
| Plans and AI | Sandbox transactions only. Role fixtures and local checks cannot verify live provider reliability, charges or academic accuracy. |
| Accessibility | Automated scans and simulated viewports cannot certify assistive technology, physical touch, all RTL screens or 200% zoom. |
| Quality | Student matrix passed 1,024 browser viewport cases after fixing section controls that overlapped and overflowed on Dynamic. Report all unresolved findings before release. |
| Recovery | Local snapshots, import, conflict handling, undo and receipt tests. A hosted restore and rollback rehearsal remains due. |
| Staffing | Named live moderators, escalation owners, independent reviewers and support coverage are unconfirmed. Community remains closed. |

### Local evidence

The code at 1f8bcbf passed a production build and the loopback API suite. A dedicated isolated authenticator server rejected a previously issued session, denied password-only entry, and redeemed exactly one of two concurrent requests using the same valid code. Other regressions include concurrent admissions, hold and release across repeated submissions, renewed permissions before draft delivery, rejecting AI during saved exams, and two allowed Tutor responses under six concurrent requests.

The client bundle scan checked 120 JavaScript assets against 1,539 private explanations. Local Chromium with axe-core ran the WCAG 2.0, 2.1 and 2.2 A and AA rule tags on all 12 public paths plus login and registration. The rerun found zero automated violations there after fixing setup step names and the language switch. A single desktop loopback pass measured 75–477 ms to the load event on the public routes, median 141 ms. These are cold and warm localhost navigations, not field performance or a load test. No external monitoring or device results are implied. The five role dashboards, expanded Arabic Geometry Lab and Tutor also had zero violations under these rules. The keyboard search accepted Arabic queries in every role and hid user management outside administration. The Arabic lab fit 320 CSS pixels. Document width also stayed within a 640-pixel viewport at double pixel density on the 14 entry points and five dashboards. That reflow check does not certify native browser zoom or real hardware.

The expanded problem-solving bank invalidated two old result labels. Browser checks now assert exactly 82 domain problems and 14 probability problems and still require paging, correct selection, account isolation and persisted filters. Geometry Lab saves the explored square even after a reset, so the round-trip test asserts that exact record in addition to the previous workspace fields. The relevant workflow's results for this branch head are authoritative for full browser acceptance.

### Reproduction and continuation

The loopback suite used disposable records and inert service adapters. The last local ESLint 9 pass used typescript-eslint 8 and react-hooks 5 with the hook rules and checks for duplicate keys and branches, unreachable code, constant binary expressions, unsafe finally blocks, fallthrough and self-assignment. It reported no errors and 23 dependency warnings. The advisory source audit reported 11 candidates. Investigate these before deleting files or changing effect behavior.

Use a clean checkout of origin/dev-compined-workspaces and Node 22.18 or newer. Record git rev-parse HEAD. Install locked dependencies with npm ci. Run npm run typecheck -- --incremental false, npm test, npm run review:content, npm run audit:source and npm audit --audit-level=high. Follow [.github/workflows/validate.yml](.github/workflows/validate.yml) for Chromium, required local auth, production build, client bundle scan and both integration modes. Use separate directories for concurrent Next builds. The local Redis-compatible fixture, payment simulator, mail and model loopbacks must stay isolated. Never use live secrets for these checks.

Check all three validation jobs on the exact pushed SHA. Keep release closed until missing workflows are implemented and the nine gates have dated evidence. For authorized staging only, deploy the reviewed commit to the separate staging target, verify its source SHA and readiness with authenticated access, repeat the eleven journeys, rehearse rollback and preserve the operator evidence. Follow the [beta runbook](docs/SAT-BETA-RELEASE-RUNBOOK.md) for independent review before any invitation.
