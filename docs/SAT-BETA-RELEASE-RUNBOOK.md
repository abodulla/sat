# SAT Studio SAT beta release runbook

## Phase 9 internal review

Phase 9 is an internal review of SAT Studio on `dev-compined-workspaces`, the only authorized development and push branch. Follow [AGENTS.md](../AGENTS.md). Use isolated test accounts for rehearsal. Keep the feedback prompts below internal unless the owner changes the no-outreach instruction.

### Usability and educational accuracy

| Reviewer | Tasks | Evidence to record |
| --- | --- | --- |
| Student | Find a first practice exercise, finish it and use the review to choose a next step. Start a timed exam, flag a question, reload and resume. Find an assignment and its feedback. | Completion with or without help, point of confusion, expected and actual behavior, and device or viewport. |
| Instructor | Create an original quiz, enroll a fixture learner, post the quiz, grade an attempt and confirm the feedback appears in the learner's workspace. Independently solve items across both SAT sections before reading the keys. | Item ID, skill, independent answer, whether each distractor is clearly wrong, and any discrepancy in the explanation or difficulty label. |

For each issue, record the build, role, task, reproduction steps, expected and actual behavior, severity, and retest outcome. Prioritize mismarked answers, lost work and blocked core tasks. The exam-format check covers 54 Reading & Writing and 44 Math questions, 134 testing minutes and a 10-minute break. SAT Studio reports practice accuracy. Use [College Board's SAT structure](https://satsuite.collegeboard.org/sat/whats-on-the-test/structure) as the format reference.

The internal review corrected a vocabulary choice (`rw04`), three sentence-boundary items (`rw10`, `rw11`, `rw-extended-013`), a quadratic question with two positive roots (`math-extended-030`), and a recurring-decimal answer prompt (`grid-19`). Item IDs and recorded correct answers were preserved. The full-length exam setup now states the total time to allow, including the scheduled break.

### Feedback and pricing

- **Student prompts.** Rate ease of use and overall satisfaction separately from 1 to 5. Which task was hardest? Which explanation helped you decide what to study next? What would make you come back? Record the number of responses with any aggregate.
- **Instructor prompts.** Which item or explanation would you revise? Where did assigning or grading work take more effort than expected? Include the task or item ID so the concern can be reproduced.
- **Pricing prompts.** For an approved example pass, ask the learner or payer to explain the EGP price, duration, included benefits and renewal terms in their own words before asking what they would pay. Record stated willingness to pay separately from actual purchase behavior. The checkout design supports one-time EGP passes. The launch offer still needs approved prices, durations, deliverable benefits and merchant verification. See [Payments setup](PAYMENTS-SETUP.md).

No student or instructor responses were available for this review. Automated task completion measures whether the workflow works under the test conditions. Student satisfaction and willingness to pay require responses from real participants.

## Release verification

1. Verify GitHub Actions unit, static audit, build, API integration and Chromium browser jobs on the exact final commit.
2. Check student registration/login/logout and role isolation with newly created test accounts.
3. Validate instructor approval by an admin. Confirm the instructor can create classes, admit students, create original quizzes and grade submissions, but cannot access other instructors' classes.
4. Validate the first primary admin can promote a trusted account to admin and that every non-primary admin receives 403 when trying to grant admin privileges.
5. Inspect the three dashboards on real phone/tablet/desktop sizes. Check real account names and data, empty states, updates, loading and error behavior.
6. Run a full 98-question original SAT-style practice session, including timer, pause/break, reload and finished review. Do not describe educational difficulty routing as official SAT calibration.
7. Back up a controlled test account and restore safely without touching real student records.
8. Verify AI provider availability, API error behavior and approval-only use of the agent.
9. Run a hosted threat/privacy review and plan retention, parent/student consent, staff identity verification, off-site backup restoration and monitoring.
10. Keep all development and pushes on `dev-compined-workspaces`; do not merge into or push to another branch. Only with separate release approval, deploy the exact reviewed and validated commit from the authorized branch using the approved hosting release mechanism. Recheck all authentication and persistence workflows after release. This runbook does not authorize deployment.

Any historical non-SAT storage stays untouched until a separately approved migration.
