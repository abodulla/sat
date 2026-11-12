# SAT Studio release-readiness checklist — November 13, 2026 target

This document tracks acceptance criteria; it is not a claim that all features are complete.
Release only a reviewed, successful build from main. Preserve all existing student work
and deploy to production once per approved release batch.

## Implemented in dev PR #38 (tested with current GitHub Actions)

- [x] Distinct learner, instructor and administrator landing screens.
- [x] Existing student/instructor classroom permissions remain server-enforced.
- [x] Administrator status API uses a trusted account UUID allowlist, not self-registration.
- [x] Server-scored original EST I literacy and math mini-drills.
- [x] Server-scored original enhanced ACT English, Math, Reading and optional Science mini-drills.
- [x] Mini-drill answers hidden from GET responses; explanations revealed after submission.
- [x] Attempt history stored independently for each authenticated learner (most recent 40).
- [x] AI agent tool for private EST I / ACT mini-drill performance summaries.
- [x] Server-side and domain tests for role boundaries, drill grading and history isolation.

## Release order — SAT first

SAT reliability and release checks still control the next production deployment.
The new EST I and ACT *short timed practice* workflows are implemented on dev
but are not advertised as full-length exam-equivalent products. Existing
student data and original SAT features remain unchanged.

### SAT exam and learning gates

- [x] 98 original SAT-style practice questions per attempt; 27/27 R&W, 22/22 Math.
- [x] Server-enforced module deadlines and 10-minute SAT-length break, with explicit Math resume.
- [x] Educational adaptive-difficulty second modules, six original numeric Math items per module.
- [x] Hidden correct answers until exam completion, saved explanations and topic-based results.
- [x] Fix: skipped multiple-choice answers and blank Math responses show as unanswered.
- [x] Fix: synchronous answer draft prevents rapid React updates from losing earlier answers.
- [x] Fix: per-question server autosave prevents stale whole-module saves from erasing other responses.
- [x] Recovery: on reload, offer a choice between browser-only answer edits and the server copy, with no silent overwrites.
- [x] Recovery: prohibit answer restoration after module expiry and preserve timed server submission.
- [x] Chromium real-browser fixture: signed-in learner and instructor enrollments, SAT quiz autosave/reload, teacher feedback, SAT-length exam recovery, sign-out and reauthentication.
- [x] Cloud recovery browser acceptance: explicit save-local-copy / discard confirmation and preservation of server-confirmed unfinished SAT exams.
- [x] Authenticated AI Agent API fixture test: real HTTP transport to an isolated loopback provider, learner-scoped tools, prompt data isolation and approval-only task proposals.
- [x] Auth security integration tests: distributed sign-in guesses limited per account, instructor invitations limited per signed-in learner.
- [ ] Verify multiple browser sessions, slow connections, reload, deadline expiry and interrupted saves against the real hosted backend.
- [x] SAT classroom quiz autosave: private per-student question drafts, reload/re-login recovery, CAS-safe concurrent writes, and no timer restart.
- [x] Instructor assignment validation: reject requested question counts larger than the available original question set.
- [x] API integration checks: teacher-only authoring, student-only draft writes, cross-login recovery, double-submission prevention and saved feedback.
- [ ] Verify signed-in student practice history, classroom assignments, instructor review and student role permissions from the browser.
- [ ] Verify a real model-backed AI Agent run with permissioned tools, a real provider request and explicit learner approval before writing tasks.
- [x] Recovery feature: authenticated per-student daily cloud workspace snapshots with 14-day download window, expiring storage, and no live exam access tokens.
- [ ] Test off-site backups and full service restoration: daily account snapshots are a limited recovery aid, not a disaster-recovery system.
- [ ] Complete independent security, privacy, data-recovery and accessibility review before calling this a production-ready school platform.

SAT Studio's full-length exam is **original SAT-style practice**, not official College
Board scoring or its proprietary adaptive algorithm. Never present its raw accuracy
as a scaled SAT prediction. Existing exams, progress and the other exam tools remain
intact while SAT gets priority.

## Separate EST I and Enhanced ACT workflows — independent short simulations

- [x] Remove the duplicate combined EST/ACT page from primary navigation; add distinct SAT, EST I and ACT exam tracks.
- [x] Collapse optional secondary study tools into **More Tools** rather than deleting any student data or previously saved results.
- [x] EST I timed Literacy → Math workflow with server-confirmed answer autosave, section navigation, resume, final private review and account-scoped results.
- [x] ACT timed English → Math → Reading workflow with optional Science, independent account-scoped session and history.
- [x] Preserve legacy EST/ACT section mini-drill history in each exam's **Section drills & older history** tab; AI recommendations open the correct track.
- [x] Isolate student sessions and reject wrong exam/section/question IDs, invalid choices, expired answer saves and unauthorized review access.
- [x] Unit, API integration and Chromium browser acceptance tests for EST/ACT separate starts, section advancement, restore, optional Science and history isolation.
- [ ] Expand the original question bank beyond **four questions per section** and implement full-length official-format exam coverage, passage complexity and score validity verification.
- [ ] Verify EST/ACT workflows against the real hosted storage provider and multiple devices before public launch.

## Still required for a complete production school platform

- [ ] Confirm a real AI model request succeeds with configured AI Gateway credentials, provider quota and authenticated test user. Isolated provider integration tests are green, but a commercial model's live availability has NOT been verified.
- [ ] Full administrator account provisioning, verified staff identity, audit logging, recovery, moderated permissions, and student privacy review. The current administrator page is an operational overview only.
- [ ] Full-length timed EST I: current official outline is Literacy 85 questions/90 minutes and Math 50 questions/75 minutes, with optional essay. Create sufficient original licensed question banks before claiming exam equivalence.
- [ ] Full-length enhanced ACT: official core English 50/35, Math 45/50, Reading 36/40 and optional Science 40/40. The short timed section workflow exists; it still needs a complete original bank, realistic passages and full-length validation before being described as a full exam.
- [ ] Role-by-role browser acceptance tests for registration/login, classroom membership, question authoring, assignments, student submissions, review, and real AI agent actions.
- [ ] Backups, administrator event logs, retention and recovery, abuse controls, and accessibility/security review at school scale.
- [ ] Verify production smoke tests for publicly accessible landing page, authentication, storage health, private admin API, exam responses and model-backed agent.

## Deployment gate

- Branch: dev; PR #38 targets main.
- GitHub Actions validation is necessary but not sufficient for deployment.
- The main branch and live Vercel release are unchanged by this PR until the merge/deployment is explicitly carried out.
- Keep the existing Vercel ignored-build-step gate so multiple commits do not trigger multiple production builds.
- Never add provider credentials, invitation codes or admin identifiers to Git history.

## Primary exam reference links (not copied content)

EST Egypt FAQ: https://egypt.estests.com/faqs
ACT official sections: https://www.act.org/content/act/en/products-and-services/the-act/test-preparation/act-exam-sections-and-structure.html
