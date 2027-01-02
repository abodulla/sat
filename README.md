# SAT Studio — SAT-only learning platform

**Starting on a new device or account?** Open [the project instructions](PROJECT-INSTRUCTIONS.md) for checkout, setup, product decisions and the last verified application revision. Read [AGENTS.md](AGENTS.md) before editing. Work only on `dev-compined-workspaces`.

Students, parents, instructor applicants and learning centers can register without an invitation. Verify email before sign-in. Keep administrator registration disabled, instructor approval and hosted center review in place. Live checkout and community access stay closed.

SAT Studio is a Next.js 15 / React 19 / TypeScript education application focused exclusively on Digital SAT preparation. It is an independent project and is not affiliated with or endorsed by the College Board.

> **Development status:** This README documents the existing application and the approved V2 target. A requirement described below is not automatically evidence that it has already been implemented. Check implementation reports and test results before treating a feature as complete.

## English interface and Desmos

Public pages, onboarding and workspaces use English. Old menu and Geometry Lab language preferences are ignored. User-provided content and saved progress are preserved.

Open **SAT Resources → Graphing Calculator**, expand **Calculator** on a Math practice or question bank item, or choose **Calculator** in a timed Math module. Reading and Writing has no calculator. The exam timer continues to run.

- Without an API key, the two Desmos buttons open the [College Board testing calculators](https://www.desmos.com/testing) in a new tab. The local calculator stays available offline.
- For an embedded calculator, provision a [Desmos API key](https://www.desmos.com/my-api) for your site and usage. Set `NEXT_PUBLIC_DESMOS_API_KEY` before `npm run build` and rebuild after any change. This browser-visible key must be suitable for client use. Never use a private credential or a demo key in a release.
- The embedded tools use the [v1.13 API](https://www.desmos.com/api/v1.13/docs/index.html) in sandboxed frames. Expressions stay in each calculator while switching modes or closing and reopening the drawer within a module. A new module or reload clears them. Loading failures offer a retry, an external link and the offline calculator. No question or answer data is passed into either calculator.
- Run `SAT_DESMOS_TESTS=1 npm run test:integration` after each build. For the embed path, build with a disposable test value. The browser test intercepts the provider script, exercises switching and recovery, and makes no live provider request. Verify the actual licensed API separately before release.

## Product direction

SAT Studio brings SAT practice, original timed examinations, learning resources, study planning, classroom collaboration and progress tracking into one platform.

- **Design source of truth:** the approved SAT Studio Hybrid / Midnight Navy prototype.
- **Product scope:** Digital SAT only. EST and ACT are excluded.
- **Core principle:** the prototype defines the visual language; the real application provides the workflows, business logic and data.
- **Data principle:** preserve existing learner records. Never replace real account data with prototype or hard-coded sample values.
- **Release principle:** development stays isolated until review, testing and explicit release approval.

## User workspaces

SAT Studio provides five role-based workspaces. See the [workspace review and validation notes](docs/WORKSPACE-REVIEW.md) for the current navigation, tested workflows and open release checks.

| Workspace | Main tasks |
| --- | --- |
| Student | SAT learning, practice, examinations, progress, planning and classroom participation |
| Instructor | Classrooms, students, assignments, quizzes, question authoring, grading and analytics |
| Parent | Student-approved progress and calendar, separate assignment sharing and gift orders |
| Administrator | User and role governance, approvals, security, content and platform operations |
| Learning Center | Approved instructor connections, classroom proposals, enrollment, schedules, attendance and reporting |

Help & guides is available at `/help` and inside every workspace. Account verification, staff approval and student or instructor consent remain mandatory where applicable.

### Identity, privacy and permissions

- Every workspace requires server-enforced authorization. Hiding navigation items in the browser is not access control.
- Student records remain private by default.
- A parent may view only information explicitly authorized by a student-approved relationship. The student must be able to revoke that relationship.
- A learning center may access only information authorized by the relevant instructor and applicable student permissions.
- Instructors may access only their own classrooms and enrolled students' permitted classroom information.
- Administrator operations must be restricted to authorized accounts. Granting or editing administrator access is reserved for the primary administrator.
- Role changes must not erase a user's existing SAT history.
- Never trust a role, account ID, permission or ownership value supplied only by the client.

## Approved design system

Implement the approved Hybrid prototype consistently throughout the actual Next.js application:

- Midnight Navy visual identity, based on the approved palette (primary reference #263B65).
- Matching sidebar hierarchy, workspace shell, topbar, page spacing, typography, cards, tables, charts, forms and dialogs.
- Consistent light and dark themes.
- Responsive desktop, tablet and mobile layouts.
- Accessible keyboard interaction, focus states, labels, contrast and semantic structure.
- Consistent loading, empty, error, success and disabled states.
- Role-specific navigation that exposes only destinations available to that role.

Do not invent a different visual direction or create a standalone demo as a substitute for implementing the real application. Use the prototype as a visual and interaction reference, not as a source of fake data or replacement business logic.

## Student workspace — required complete layout

The [role menus](features/studio/navigation.ts) define student destinations and their labels. Graphing Calculator is part of SAT Resources. Help & guides is shared across all five workspaces.

**Learning**
- Overview
- SAT Exams
- Practice
- Question Bank
- Lessons
- Vocabulary
- SAT Resources

**My Progress**
- Mistake-to-Mastery
- Analytics
- Score Progress
- Study Planner
- Calendar
- Saved Questions

**My Classroom**
- My Classrooms
- Assignments
- My Teachers
- Messages

**Personal**
- AI Study Tutor
- AI Study Agent
- Notifications
- Parent Connections
- Plans & Billing
- Profile & Settings

Every destination must open a complete, usable screen. The student overview should use real account data for target score, latest performance, Reading and Writing progress, Math progress, skill strengths and weaknesses, recent practice, upcoming assignments, study tasks and progress history. Never fabricate statistics to fill an empty state.

## Dedicated Digital SAT examination

The examination experience must match the approved prototype's focused, distraction-minimizing design and be implemented as a real workflow connected to the existing exam engine.

Required capabilities:
- Reading and Writing and Math sections.
- Two modules per section.
- Question and module navigation.
- Multiple-choice selection and numeric Math responses.
- Mark for review and review navigation.
- Timers and clear time/status indicators.
- Reliable answer persistence and autosave.
- Safe recovery/resume after interruption.
- Module completion and the scheduled section break.
- Confirmation before final submission.
- Results and answer review.
- Skill-level performance analysis.
- Integration with the learner's practice history and mistake notebook.

**Exam accuracy and representation**
- The official Digital SAT has 54 Reading and Writing questions and 44 Math questions, arranged in two modules per section, with a 10-minute break and 2 hours 14 minutes of testing time.
- SAT Studio must distinguish original practice, full-length simulated exams and official College Board examinations.
- Use original or appropriately licensed questions. Do not reproduce copyrighted official questions without permission.
- Do not describe a raw percentage as an official SAT scaled score.
- Do not claim to reproduce College Board's adaptive scoring algorithm unless independently validated.
- Clearly label any shortened development fixture or demo exam; it is not a full-length SAT simulation.

## Instructor workspace

- Overview
- My Classrooms
- My Students
- Assignments & Quizzes
- Question Bank Builder
- Lesson Materials
- Gradebook
- Feedback
- Class Analytics
- Sessions & Calendar
- Messages
- Center Invitations
- Settings

Instructors should be able to create and manage classrooms, invite or approve students, author and reuse questions, create assignments and quizzes, review submissions, grade work, provide feedback, schedule sessions and inspect performance for their own classes.

## Parent workspace

- Overview
- My Children
- Child Progress
- Study Calendar
- Assignment Overview
- Notifications
- Plans & Gifts
- Settings

Implement secure connection requests, student approval, scoped visibility and revocation. Parent access must never be granted solely because someone enters a student's email address or claims a relationship.

## Learning Center workspace

- Overview
- Instructors
- Students & Relationships
- Center Classrooms
- Center Performance
- Calendar
- Reports
- Notifications
- Settings

Implement center membership and instructor approval. Restrict access to authorized center resources. Do not expose private student grades, answers, messages or records without explicit authorization.

## Administrator workspace

- Overview
- User Management
- Role Permissions
- Staff Approvals
- Learning Centers
- Classroom Directory
- Content Governance
- Security Center
- Permission Activity
- Database Reliability
- Backup & Recovery
- Platform Analytics
- Integrations
- Billing & Plans
- Settings

Sensitive operations require server-side authorization and audit records. Only the primary administrator may approve or modify other administrator accounts.

## Authentication and onboarding

Complete and visually align the real authentication system with the approved Hybrid design:

- Sign in
- Role-aware sign up and onboarding
- Email verification
- Forgot password
- Secure password reset
- Logout and session management
- Protected routes and server-side role authorization

Signup must provide role-specific onboarding for student, instructor, parent and learning center. A signup choice must never directly grant elevated privileges. Administrator access follows the controlled primary-admin process.

Password reset must use expiring, single-use tokens or codes, securely stored and redeemed server-side. Never display fake success when email delivery is not configured. Test real delivery with an authorized inbox before production launch.

## Learning functionality

The following systems must be connected to real data and usable workflows:

- **Mistake-to-Mastery:** record incorrect answers, classify mistakes, identify recurring weaknesses, assign targeted practice and track improvement.
- **AI Study Tutor / Agent:** provide genuine model-backed assistance when configured, with permissioned tools, clear approval for consequential actions, safe fallbacks and honest error states. Scripted demo text must not be represented as real AI.
- **Study Planner:** personalized tasks, sessions, deadlines, completion, rescheduling and calendar views.
- **Question Bank:** authoring, editing, tagging, difficulty and skill classification, explanations, answer validation, search and filtering; import/export only where safely supported.
- **Assignments and Quizzes:** instructor authoring, student access, submission, grading, feedback, deadlines and progress.
- **Analytics:** exam history, skill mastery, Reading and Writing, Math, student progress, instructor class summaries and authorized platform metrics.

## Public website

The [public header](features/marketing/navigation.ts) links to these pages.

- Digital SAT
- Students
- Teachers
- Parents & centers
- Resources
- About
- Help

The footer also links to pricing, privacy, terms and refunds. Help provides support options.

Every destination needs complete, accurate, professional content explaining its audience, value, workflows and relevant features. The homepage must include a concise About SAT Studio section. Clearly distinguish available functionality from planned work; do not publish unsupported claims.

Keep public content structured and maintainable rather than duplicating large hard-coded page sections.

## Engineering standards

These standards are mandatory for all new work and refactoring:

- Clean Code, SOLID where appropriate, DRY, KISS and separation of concerns.
- TypeScript with explicit, meaningful domain types.
- Atomic Design for reusable UI: atoms, molecules, organisms and templates.
- Feature-oriented organization for domain workflows.
- Descriptive file, component, variable and function names.
- Small, focused components and functions.
- Business logic and data access kept out of presentation-only components.
- Reuse existing utilities and services where they are sound.
- Avoid giant files, duplicated rules, unnecessary abstractions and overengineering.
- Comments explain non-obvious decisions and business rules, not self-evident syntax.
- Components must be accessible, responsive and independently testable.
- Code must be understandable and editable by a human developer without depending on an AI agent.

Suggested feature boundaries (adapt to the repository's actual structure):

    src/
      app/
      components/
        atoms/
        molecules/
        organisms/
        templates/
      features/
        authentication/
        student/
        instructor/
        parent/
        admin/
        learning-center/
        sat-exam/
        question-bank/
        assignments/
        classrooms/
        study-planner/
        analytics/
        ai-tutor/
      hooks/
      lib/
      services/
      types/
      config/
      tests/

Do not reorganize the entire repository just to match this example. Prefer incremental, justified changes that preserve existing imports, routes, tests and data contracts.

## Database, privacy and security

- Audit the current persistence architecture before changing schemas.
- Preserve existing records and ownership relationships.
- Use appropriate relational constraints, indexes and validation.
- Enforce authorization and data ownership on the server for every protected operation.
- Protect sessions, reset tokens and secrets.
- Apply rate limits and abuse protection to sensitive endpoints where appropriate.
- Record sensitive administrative actions in audit logs.
- Never commit credentials or expose secrets to browser bundles.
- Do not run destructive migrations without a documented migration, backup and recovery plan.
- Do not use production data for local or automated tests.

## Testing and acceptance criteria

Run the checks supported by the repository, including TypeScript, lint, unit, integration, build and end-to-end tests. Test role authorization, private data boundaries, responsive layouts, accessibility and the complete exam lifecycle.

Test full journeys, not only whether pages render:

- **Student:** signup → verification → login → dashboard → practice → exam → results → mistake review.
- **Instructor:** signup → approval → classroom → student membership → assignment → grading → analytics.
- **Parent:** signup → connection request → student approval → authorized progress view → access revocation.
- **Learning Center:** signup → approval → instructor invitation → instructor approval → authorized classroom view.
- **Administrator:** authorized login → user management → staff approval → role governance → audit activity.

A workflow is complete only when its UI, navigation, data, business rules, permissions, error and empty states, responsive behavior and tests work together. A finished UI alone is not a completed feature.

## Development workflow and release controls

Use **`dev-compined-workspaces` as the only authorized development and push branch**. All other branches are read-only history for this work. Follow [the development instructions](AGENTS.md) to batch related changes into one authorized push per substantial milestone, run focused checks locally and reserve full validation for phase completion and release candidates. Verify `origin` is `abodulla/sat` and the current branch is `dev-compined-workspaces`, then use `git push origin HEAD:refs/heads/dev-compined-workspaces`. Never push or merge into another branch. Deployment requires separate approval.

Recommended implementation sequence:
1. Audit the actual repository, branches, routes, services, database, auth and tests.
2. Compare existing implementation with this specification and the approved prototype.
3. Establish and apply the shared design system and workspace shells.
4. Complete the student workspace and full exam experience.
5. Complete instructor workflows.
6. Complete parent workflows.
7. Complete learning-center workflows.
8. Complete administrator workflows.
9. Finish authentication, public website, integrations and data/security work.
10. Run complete regression, accessibility, security and responsive testing; update documentation.

The agent must implement and verify work, not stop after generating an audit or checklist. Commit coherent, tested changes with descriptive messages. If an external credential or service is missing, implement the safe configuration boundary, document the blocker and do not fake success.

**Do not merge, deploy, change production data or alter production configuration without explicit project-owner approval.**

## Required completion report

For each milestone, report:
1. Completed, partial, blocked and not-started requirements.
2. Actual routes, screens and workflows changed.
3. Database and API changes, if any.
4. Authorization and privacy implications.
5. Commands and tests actually executed, with results.
6. Commits and changed files.
7. Known limitations and external configuration still required.

The project is ready for human review only when every agreed workflow has a complete, connected implementation and the test evidence is available. Do not claim the entire platform is complete merely because the dashboards look finished.

## Existing repository notes

The repository contains existing implementation and project documentation. Inspect the current branch before relying on any historical status in this README. Useful references include:
- [Architecture](docs/ARCHITECTURE.md)
- [Dashboard boundaries](docs/DASHBOARD-WORKSPACES.md)
- [Local development](docs/LOCAL-DEVELOPMENT.md)
- [Release checklist](docs/RELEASE-CHECKLIST-2026-11-13.md)
- [Phase 1 platform audit](docs/PHASE-1-PLATFORM-AUDIT.md) and [feature inventory](docs/PHASE-1-FEATURE-INVENTORY.csv)
- [Workspace implementation and release report](docs/COMPLETION-ROADMAP.md)
- [Paymob Egypt prepaid-pass setup and operations](docs/PAYMENTS-SETUP.md)
- [Phase 6 prepaid pricing, hosted email, and customer support](docs/PHASE-6-OPERATIONS.md)
- [Phase 7 security, monitoring, and recovery](docs/PHASE-7-SECURITY-INFRASTRUCTURE.md)

For local setup, install Node.js 22.18 or later, run npm ci, configure local environment variables as documented, and use the repository's actual scripts. Never commit .env.local or production credentials.

---

**Final objective:** deliver the agreed SAT Studio platform inside the existing codebase. The approved prototype defines the design, the workflows above define the product behavior, the existing repository is the foundation, and the engineering standards define implementation quality. Build the real product—not another prototype—and leave release decisions to the project owner.
