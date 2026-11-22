# SAT Studio Hybrid V2 — functional workflow review

## Product decision

The user approved the standalone Hybrid prototype's **design**, not a numbered
workflow stepper. That strip and its redundant dashboard tiles were removed.
Every visible navigation item should open a functional feature screen or an
honestly labeled service-status page. SAT-only scope is preserved.

## Current reviewable flows

### Students
- Account signup (student), sign-in and verified email recovery (mail provider needed)
- Dashboard and focused SAT-style exam runner: attempt, save, module review and results
- Practice & question bank -> saved mistakes -> lessons -> tutor/agent
- Planner, daily plan, calendar, vocabulary, saved questions, analytics, history
- **My Assignments**: choose an approved classroom, inspect actual activities,
  due dates and results; open that assignment to complete/review it in the
  existing classroom service. No class without instructor approval appears.

### Instructors
- Role approval by admin; independent private teaching dashboard
- My Classrooms: create, invite, approve, manage resources/announcements
- **My Students**: actual roster and pending requests with enrollment actions
- **Assignments & Quizzes**: real activity list, due dates, submission counts,
  create activity through the live classroom composer
- **Question Bank Builder**: author, edit, publish, archive original questions
  through the instructor bank service
- **Gradebook & Feedback**: real filters, private CSV and feedback in class
- **Class Analytics**: existing submission-based intelligence panel
- **Sessions & Calendar**: real CRUD for authorized classroom events

### Administrators
- Dashboard: real indexed accounts and service status
- Manage accounts: exact account lookup, audited role changes
- **Staff Approvals**: approve/decline real requests; primary-only admin grants
- **Permission Activity**: bounded indexed-account audit, with coverage caveat
- **Security Center**: live account/storage/AI service status and permissions

## Reviewer walkthrough

Use at least one test student, one admin-approved instructor and one authorized
admin in a nonproduction test environment; avoid real learner records. A fresh
workspace without classes is expected to show useful empty states.

1. Instructor: create classroom, save invitation code, draft and publish an
   original bank question, create an assignment, and schedule a calendar event.
2. Student: join using class code. Before approval, confirm that assignment
   contents are not visible. Instructor approves. Refresh student workspace.
3. Student: open My Assignments, complete assignment, review feedback/result.
4. Instructor: review the submission in Gradebook, add feedback, export CSV.
5. Student: practice SAT questions, inspect mistakes, create study task, use
   calendar and attempt the focused SAT exam. Check reload and resume.
6. Admin: inspect the pending instructor request and approval permissions.
   Confirm a student cannot open the admin and instructor routes.
7. All roles: review light/dark, responsive layout, keyboard navigation and
   honest empty/error states. Discuss confusing copy or next actions.

## Known limitations / release gate

- Password reset mail requires a verified sender and Resend configuration.
- Parent / learning-center backends are not active or impersonated.
- This does NOT certify all 202 planned requirements or automated course content,
  subscriptions, Google Meet calls or real AI availability.
- Audit history is bounded and not a full security-event log.
- Run browser/CI, mobile/light/dark screenshots and hosted security/storage tests.
- No merge, deploy, data migration or production permission changes until
  explicit approval.
