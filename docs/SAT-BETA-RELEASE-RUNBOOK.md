# SAT Studio SAT beta release runbook

The current beta candidate is SAT-only and lives in draft PR #39 (`dev-dashboard` → `dev`). Do not deploy unfinished work.

1. Verify GitHub Actions unit, static audit, build, API integration and Chromium browser jobs on the exact final commit.
2. Check student registration/login/logout and role isolation with newly created test accounts.
3. Validate instructor approval by an admin. Confirm the instructor can create classes, admit students, create original quizzes and grade submissions, but cannot access other instructors' classes.
4. Validate the first primary admin can promote a trusted account to admin and that every non-primary admin receives 403 when trying to grant admin privileges.
5. Inspect the three dashboards on real phone/tablet/desktop sizes. Check real account names and data, empty states, updates, loading and error behavior.
6. Run a full 98-question original SAT-style practice session, including timer, pause/break, reload and finished review. Do not describe educational difficulty routing as official SAT calibration.
7. Back up a controlled test account and restore safely without touching real student records.
8. Verify AI provider availability, API error behavior and approval-only use of the agent.
9. Run a hosted threat/privacy review and plan retention, parent/student consent, staff identity verification, off-site backup restoration and monitoring.
10. When approved, merge into `dev`, then merge to `main` and make one deliberate production deployment. Recheck all authentication and persistence workflows after release.

Any historical non-SAT storage stays untouched until a separately approved migration.
