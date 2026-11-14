# SAT Studio dashboard release checklist — dev-dashboard

**Status:** Draft PR #39, not merged or deployed. Work is SAT-only.

## Implemented for review

- [x] Three distinct student, instructor and admin dashboard layouts using shared components.
- [x] Student score, study and recent activity from private user data; no fabricated metrics.
- [x] Instructor class and question summaries from owner-scoped APIs.
- [x] Admin account overview, bounded directory and server-authenticated user management.
- [x] Primary admin exclusively controls promotion to administrator.
- [x] SAT-only navigation, registration default and current exam blueprints.
- [x] Retired EST I/ACT components, endpoints, question banks, AI tools and obsolete tests removed from the branch.
- [x] Existing historical persisted data is preserved. No storage deletion/migration.
- [x] Remove guest/demo entry points from sign-in.
- [x] Unit, typecheck, build, isolated API and browser acceptance jobs added to the validation workflow.

## Must verify on the exact release commit

- [ ] GitHub Actions test + browser acceptance jobs green on the **final** commit.
- [ ] Hosted manual UI checks for student, instructor and both primary/promoted admin identities on desktop/mobile.
- [ ] Verify fresh student sign-up, role permissions, login/logout and no cross-account workspace data access.
- [ ] Verify primary admin can approve a new admin and non-primary admins are refused.
- [ ] Instructor classroom join approval, quiz creation, grading, feedback and staff question bank security.
- [ ] Full SAT-style exam timed module autosave/reload, correction and recovery on real hosted storage.
- [ ] AI agent with a live authenticated model provider and approval before any mutation.
- [ ] Backup restoration, concurrent writes, rate limiting, cookies, CSP, and full audit-log review.
- [ ] Staff identity verification, privacy and consent review, retention/disaster recovery and payment review.
- [ ] Explicit decision to merge once into `dev`, then later to `main` and deploy in one controlled release.

**Do not claim that green isolated tests alone make this production ready.**

Any historical EST/ACT data cleanup must be separately approved and backed up.
