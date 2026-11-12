# SAT Studio — Academy Edition

A complete SAT **learning and classroom portfolio application** preserving the original SAT Studio dark navy/lime interface, score history, login, and cloud-synced workspace. Written in **Next.js 15, React 19, TypeScript**, with a private Vercel Blob backend or Upstash Redis.

## Student tools
- Study Calendar with scheduled/reschedulable tasks and configurable daily practice goals.
- Saved Questions with named review lists, search, topic filters, and explanations from completed reviews.
- Compact timed mock exams: four modules, 32 original questions, 44 minutes total, resumable progress and detailed accuracy results.
- Adaptive-difficulty 32-question mini mock: second Reading & Writing and Math modules select fresh questions based on prior-module accuracy. This is an **independent learning aid, not official SAT adaptive routing**.
- 12 original Math numeric-response questions: numeric/fraction input, server-side grading, explanation review and progress tracking. Newly started 98-question exams include six of these questions per Math module; standalone numeric practice remains available.
- New 98-question adaptive-difficulty SAT-style practice offers easier/harder second-module sets using original questions, a server-enforced break, and 134 minutes of timed modules. It is not College Board adaptive routing or calibrated scoring, and Math numeric-entry items are included in new attempts.
- SAT-length timed practice: four modules (27 + 27 Reading & Writing and 22 + 22 Math), 98 non-repeating original multiple-choice questions and 134 minutes of testing, plus a server-enforced 10-minute break before Math. The Math clock begins only when the learner explicitly resumes. **Not adaptive, official, or score-calibrated; new attempts include 12 Math student-produced responses.** Existing 32-question attempts and in-progress older SAT attempts remain compatible.
- Study Methodology guidance and links to official College Board/Bluebook practice tests. Official exam content is not republished inside Studio.
- Score history, target tracking, analytics, and daily study checklist.
- 120 independently written SAT-style questions covering 4 Reading & Writing and 4 Math domains.
- Timed practice modules (5–27 questions), difficulty filters, server-side grading, detailed answer reviews.
- Mistake Notebook, topic accuracy, study streaks, optional badge achievements, a clearly labeled unvalidated score-trend range.
- Tutor-style explanations based on completed questions. Conversational AI-powered replies when `OPENAI_API_KEY` is configured on the **server**, with SAT study, Studio help, and Methodology contexts; without one, the site identifies its responses as guided help.
- Safe interactive graphing calculator supporting basic functions, powers, and coordinate grids (not official Desmos).

## Teacher & student classrooms
- Teachers can create classrooms, get private join codes, publish assignments, quizzes, and past-exam-style activities.
- Teachers can write original multiple-choice questions, choose test difficulty and time limits, set optional deadlines, and see individual enrolled-student results.
- Students request enrollment with a classroom code. The owning instructor approves or rejects each request before materials or assignments become accessible. Existing approved memberships are retained.
- Each instructor sees and manages only their own classrooms and account workspace. Other instructors cannot change assignments, enrollment, or files.
- Instructors can share private classroom files (1 MiB per file, 30 files per room). Only the owner uploads/removes; only the owner and approved students can download. PDF, text, CSV, images, and Office document formats are supported.
- Approved students solve assigned activities, get graded answers with explanations, and review performance.
- Timer is enforced on the server. Attempts expire at the end of the teacher-set time (with up to one minute allowance for network latency). One submitted attempt per assignment.
- Nickname-only classroom leaderboard is **opt in**; student email addresses are not shown in a leaderboard.

## Use your own teaching materials
All 112 included SAT-style questions are independently authored for this sample app. They are **not official College Board past papers** and question accuracy is not a scaled SAT score. Teachers can manually enter original or properly licensed questions. Do **not** upload, republish, or extract copyrighted official Bluebook/SAT exam questions without appropriate permissions. This is an independent project, not affiliated with College Board.

## Development architecture

See [Editing SAT Studio](docs/ARCHITECTURE.md) for the feature map, design patterns, editing examples, and validation commands.

## Local setup
1. Node.js 22+, `npm install`
2. `npm run dev`, open http://localhost:3000.
3. `npm test`, `npm run typecheck -- --incremental false`, `npm run build`, then `npm run test:integration`.

Mock progress survives page reloads. Without cloud storage, attempts are tied to the same running server instance and expire on restart; configured cloud storage supports persistent attempts. Server deadlines reject late answer edits; conditional Redis/Blob writes prevent stale saves from rolling back module progress. Each attempt expires after 24 hours.

Local and demo workspaces work without cloud credentials. Classrooms and account registration require authenticated server-side storage. To use classrooms, connect a **private Vercel Blob store** (provides `BLOB_READ_WRITE_TOKEN`) or set server-only `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. Existing cloud accounts and saved progress are preserved because the auth keys and workspace document format are not migrated or deleted.

### Additional environment variables (optional)
`OPENAI_API_KEY`: server-only AI tutor integration. `OPENAI_MODEL`: optional model name (defaults to `gpt-4.1-mini`). The API key is not shipped to the client. If unset, the tutor uses visibly labeled rule-based explanation instead of model-powered chat.

## API overview
Existing `/api/auth/[action]`, `/api/workspace`, `/api/questions`, `/api/practice/grade`, `/api/health` remain.
Additional routes: `POST /api/exams`, `GET/POST /api/exams/:id`, `POST /api/classrooms/:id/members`, `POST /api/classrooms/:id/files`, `GET/DELETE /api/classrooms/:id/files/:fileId`.

New endpoints: `GET/POST /api/classrooms`, `GET /api/classrooms/:id`, `POST /api/classrooms/:id/assignments`, `POST /api/classrooms/:id/attempt`, `POST /api/tutor`. Each classroom route checks the cookie session and membership/ownership on the server. Teacher answer keys and question explanations are not returned to students before grading.

## Production considerations
The current private Blob implementation is a **portfolio MVP**, not a production-grade school information system. Classroom room/index updates now use provider-atomic conditional writes with bounded retries for enrollment, assignments, submissions, feedback and file metadata; this is not a multi-record database transaction. Creating a room and indexing it, and separately stored file chunks, are still not one atomic transaction; there is no teacher identity verification, consent workflow, audit log, backup policy, student-parent controls, bulk administration, or full school compliance review. For real classrooms with many minors, use a transactional database, verified staff roles, student safeguarding/privacy policies, data lifecycle, audit logs, and independent security testing. Keep the GitHub repository private until reviewed.


## Classroom account roles

- **Students** (the default account type) can request enrollment using a teacher-provided code and join after approval, take timed quizzes and assignments, and review their own results. Student requests to create classrooms or publish work are rejected by the backend (HTTP 403).
- **Instructors** can create classrooms and publish their own or appropriately licensed questions, view student submissions, and issue join codes. They cannot join student classrooms or submit quizzes as students.
- New instructors must enter the confidential `INSTRUCTOR_INVITE_CODE` configured by the deployment administrator. Do not put the code in browser code or commit it to GitHub. If this variable is missing, new instructor enrollment is disabled.
- Existing cloud accounts are migrated in place when they next authenticate. Legacy classroom owners become instructors; all other previous accounts become students. **Practice history and classroom records are not deleted or rewritten.**
- Existing students with an instructor invitation code can upgrade from **Settings → Activate instructor access** without creating a new account. This switches their classroom role and preserves SAT study history.
- Protect the instructor invitation code and change it if it becomes exposed. For a large school, migrate from shared invitations to teacher verification and individually revocable invitations.

## Understanding invitation codes

The instructor invitation code (24 characters in this deployment) activates instructor permissions. It is entered **only** during Instructor sign-up or in **Settings → Activate instructor access** for an existing Student account.

The classroom join code is a separate **10-character hexadecimal code**, generated when an instructor creates a classroom. Students enter this code in **Classrooms → Join a classroom**. Instructor invites cannot be used to join classes.

Instructor code entry ignores whitespace, common copied zero-width characters, hyphens and letter case. Keep the instructor code private and do not commit it to Git.


## Focused exam tracks (SAT, EST I, ACT)

The primary navigation is organized around **SAT Exams**, **EST I Exams**, and
**ACT Exams**. Optional older study tools are collapsed under **More Tools**;
nothing is deleted from student data, classrooms, question banks, practice
records, bookmarks, lesson notes or task history. The old combined EST/ACT page
has been replaced by two dedicated workflows. Old section mini-drills and saved
reviews remain accessible from the **Section drills & older history** tab inside
the matching exam workspace.

- **SAT**: existing 98-question original SAT-style adaptive-difficulty practice,
  module timer, break, autosave, recovery, explanations and progress tools.
- **EST I**: independent server-backed timed Literacy → Math practice session.
  Each section has its own scaled practice timer, student-only autosaved choices,
  navigation, resume after reload, one-way section submission and private
  explanations after all sections finish.
- **Enhanced ACT**: independent English → Math → Reading workflow with optional
  Science selected before starting. Section timers, autosave, private history,
  recovery and grading are kept separate from SAT and EST I.
- **No score mixing**: EST I / ACT timed exam sessions use independent per-user
  storage keys and their own history. Legacy `/api/extra-exams` mini-drills and
  SAT workspace records remain intact. Student identity and answer keys are
  checked on the server; public question feeds do not expose correct options.

**Current scope:** The EST I and ACT timed workflows use the existing original
**four-question-per-section** banks, with short proportional practice timers;
they are **not full-length official exam replicas or calibrated score scales**.
The current EST I official pattern has Literacy 85 questions/90 minutes and Math
50/75 minutes. The enhanced ACT core is English 50/35, Math 45/50 and Reading
36/40, with Science 40/40 optional. A separate licensed or independently
authored bank, realistic passage layouts and full-length acceptance testing
are required before advertising a complete simulation. See the official EST
Egypt FAQ and ACT exam sections guidance linked in the release checklist.

## Role-specific workspaces and EST I / ACT mini-drills

- **Student workspace:** the existing personal SAT dashboard, practice, saved work, and classrooms where enrollment is approved.
- **Instructor workspace:** a dedicated landing view with instructor-owned classrooms and published question-bank counts, plus classroom management and learning tools. Instructors cannot modify other instructors' classrooms or student accounts.
- **Administrator workspace:** a separate operational readiness view served by a server-authorized endpoint. **No one can self-register as an admin.** To provision an existing trusted account, set the server-only environment variable SAT_ADMIN_ACCOUNT_IDS to a comma-separated list of exact account UUIDs. Restart/redeploy after configuring it. Never use an email-address allowlist: this app does not verify email ownership at registration. Administrative permissions are deliberately limited to platform status until identity verification, audit trails and school-wide moderation are built. No student data is exposed by the admin endpoint.
- **EST I practice:** separately categorized original Literacy and Math mini-drills.
- **Enhanced ACT practice:** original English, Math, Reading, and optional Science mini-drills. Science is not part of the main ACT composite under the enhanced test format.
- **Privacy and grading:** The /api/extra-exams endpoint requires an authenticated cloud account, never includes answer keys in question GET responses, grades on the server only after submission, and stores each user's latest 40 mini-drill attempt summaries under a separate private key. Older SAT workspace records are unchanged.
- **Scope:** These original mini-drills and new timed section workflows are **not** full-length official EST I or enhanced ACT simulations, scaled scores, or exam certifications.

The tool-using AI Study Agent remains a separate feature. Real model responses require a working server-only Vercel AI Gateway or OpenAI provider connection and available credits. A configured credential flag alone does not prove end-to-end model availability. Do not present model-less scripted guidance as a real autonomous agent.

For the upcoming larger release, prioritize authenticated hosted role-based acceptance tests, administrator provisioning and audit logs, classroom insights, **full-length original EST/ACT question banks**, expanded passage layouts and production smoke tests. Preserve student work and require tested changes before deployment.
