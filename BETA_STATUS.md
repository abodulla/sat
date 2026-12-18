# SAT Studio private beta

**Closed.** Working branch `dev-compined-workspaces`, baseline `8c10fcc7d99ba29dfdd7ead0f9abae2b6e1408c1`. Preserve the invitation gate and keep checkout and community access closed. No real invitations, payments or production writes.

## 0 · Preparation

[Preparation register](PREPARATION_STATUS.md) and [baseline validation](https://github.com/abodulla/sat/actions/runs/50179515177) are historical evidence. New local checks use isolated storage and accounts. The dedicated Vercel project's latest ready staging deployment at inspection was [6bc19e8](https://sat-studio-staging-nqmfu8ael-abdallahmoaz506-2547.vercel.app) from dev-v2-dashboard. No deployment authorization was supplied. Git deployment is disabled for this branch.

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

Lessons includes a bilingual Geometry Lab with adjustable lengths, selectable parts, step playback, static proof, exact-skill handoff and a Tutor draft for confirmation. Lab resume state passes through the workspace and backup validator. It grants no academic credit. The bank adds 136 Math choices and reserves 196 new items for four section exams. The section API rejects standalone bank access as a full form. The earlier form slices remain available and are excluded from the independent count. The practice catalog has 637 items (250 Math, 387 Reading and Writing), including a core of 250 per section for mixed draws. Extended vocabulary items remain searchable. Structural checks caught a changed-number slope duplicate, replaced with a rate-of-rise interpretation. The [review register](docs/review/README.md) now covers 2,046 records. All editorial decisions remain pending.

## 4 · Instructor

Published activities support student preview without opening an attempt or revealing keys. An instructor can confirm one same-skill follow-up per activity, excluding questions already assigned in that room. Private notes use a separate instructor, classroom and submission key with stale-write checks. Copying text to feedback does not publish it. Save feedback releases the reviewed text to the learner. The 40-question shortage test now uses hard Reading and Writing (27 available), since hard Math now has 81. The same rejection is required. Scheduled solution release, extensions and cross-class deduplication remain separate work.

## 5 · Family and center

The Families page simulates two guardians with separate, initially private settings using fictional data only. The signed-in guardian projection and live revocation path are unchanged. The center calendar now holds a separate inventory of physical rooms and equipment. Filter by location, minimum seats, equipment, step-free access and a future time. Reservations use conditional storage updates and half-open time ranges. Cancel a reservation before removing its room. Booking space does not create a class, enroll a learner or grant roster access. Delegated staff, linked timetable capacity, sponsored seats and broader institutional workflows still need end-to-end verification.

## 6 · Administration and community

Help now accepts support, incident and academic reports. Administrators can claim cases in Security, review the audit trail and respond. Incident and correction responses require a second administrator. A closed case never edits a question or certifies its rights. The current beta inbox is bounded to 500 cases and still needs an operator retention and escalation policy. Community replies require a visible parent, use an alias, go through moderation and lose quoted context on blocking or removal. Unread IDs, muting and quiet hours apply to community panel alerts. Chat is hidden for saved active exams. Keep both chat gates off until moderator coverage is confirmed. No peer direct messaging or attachments were added.
