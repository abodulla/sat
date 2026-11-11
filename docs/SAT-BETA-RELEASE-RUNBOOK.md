# SAT Studio — SAT-first beta release runbook

**Scope:** the existing private `abodulla/sat` application. Leave EduSphere untouched.
`dev` -> PR #38 -> `main` -> **one approved production deployment**.
This is a beta release procedure, not a certification that all 90 planned
features or full EST I / ACT simulators are complete.

## 1. Required release evidence

Record the commit SHA and an explicit PASS/FAIL for each check.

1. GitHub PR #38 has two successful jobs on the exact merge SHA: `test`
   (TypeScript, unit, production build, API integration) and
   `browser-acceptance` (real Chromium, student/teacher flow, SAT recovery,
   historical backup restore, small viewport). The isolated Redis fixture is
   **not** a production database.
2. Create a temporary test learner and test instructor in a controlled hosted
   environment. Verify joining/approval, assignment, grading, feedback and
   session isolation. Use original exam questions only.
3. Start an unfinished full SAT-style exam. Confirm per-question autosave,
   refresh, sign-out/re-login resume, module timer and rejection of late changes.
   Test a simulated interrupted connection and a second device.
4. Download an authenticated historical workspace snapshot from Settings.
   Confirm an earlier score and study task are present. Restore to a separate
   **test account** after deliberately changing its progress, then reload and
   verify both records and the new cloud revision. Never use real user data
   for destructive recovery drills.
5. Independently confirm off-site backup availability, encryption,
   restore credentials, a documented retention policy, and a **successful
   test database restore**. SAT Studio's per-account daily snapshots do not
   include classrooms, sessions, teacher banks or the entire storage service;
   those snapshots alone are NOT a disaster recovery plan.
6. Complete a role-scoped privacy/security review, including logs, access
   control, authentication abuse, lost devices and retention. Record any
   critical findings; no unresolved critical finding permits release.
7. Verify the real AI provider with a **synthetic** prompt, no student data,
   and an approved credential in the maintainer's environment:
   `npm run verify:agent-live` using `AI_GATEWAY_API_KEY` (or
   `OPENAI_API_KEY`). It makes one small authenticated request and requires
   a real function/tool call. It does **not** claim to have executed the
   agent's application-side tools. Never put keys in chat, code or CI logs.
   Then verify one signed-in test learner AI Agent run with the real hosted
   provider, workspace-scoped tools and explicit approval before tasks save.
8. Review mobile and keyboard usability, message clarity and error recovery.
   Original SAT-style results are not official College Board scores.
9. Capture the approved Git SHA, sign-off, backup location and rollback
   procedure before making production changes.

## 2. Production release — only after approval

- Confirm the target is the existing Vercel project and that `main` is the
  intended production source branch. Do not alter organization ownership.
- Verify environment variables and storage references without displaying
  secrets. Confirm a real external provider is configured.
- Merge reviewed `dev` PR #38 into `main` only after all release gates pass.
- Deploy **once** to the existing production target, avoiding an additional
  deployment for every development commit.
- Run smoke tests: `/api/health`, login/logout, private workspace, classroom
  roles, SAT autosave/resume, protected teacher bank, restore download,
  account-specific isolation and the AI Agent. Never test destructive actions
  on real student accounts.
- If a critical post-release failure occurs, stop onboarding and roll back
  the deployment without deleting or restoring over newer student data.
  Investigate cloud writes before replaying any old snapshot.

## 3. Release decision

Mark **NO GO** if any mandatory validation, hosted role check, real AI call,
security review or off-site recovery drill is missing. The release goal is a
stable SAT beta for a trusted teacher, not a guarantee of zero bugs.
Keep EST I and ACT expansion scheduled after the SAT beta is stable.
