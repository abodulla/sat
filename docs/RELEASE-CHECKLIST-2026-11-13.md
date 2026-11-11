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

## Still required for a complete production school platform

- [ ] Confirm a real AI model request succeeds with configured AI Gateway credentials, provider quota and authenticated test user. The current code supports tool calls but cannot guarantee a provider connection without configuration.
- [ ] Full administrator account provisioning, verified staff identity, audit logging, recovery, moderated permissions, and student privacy review. The current administrator page is an operational overview only.
- [ ] Full-length timed EST I: current official outline is Literacy 85 questions/90 minutes and Math 50 questions/75 minutes, with optional essay. Create sufficient original licensed question banks before claiming exam equivalence.
- [ ] Full-length enhanced ACT: current official core has English 50/35 min, Math 45/50 min, Reading 36/40 min; Science 40/40 min optional. Add full independent items, timer enforcement, section transitions, optional components, and realistic adaptive/non-adaptive settings before claiming simulation.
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
