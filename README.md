# SAT Studio — Academy Edition

A complete SAT **learning and classroom portfolio application** preserving the original SAT Studio dark navy/lime interface, score history, login, and cloud-synced workspace. Written in **Next.js 15, React 19, TypeScript**, with a private Vercel Blob backend or Upstash Redis.

## Student tools
- Score history, target tracking, analytics, and daily study checklist.
- 98 independently written SAT-style questions covering 4 Reading & Writing and 4 Math domains.
- Timed practice modules (5–27 questions), difficulty filters, server-side grading, detailed answer reviews.
- Mistake Notebook, topic accuracy, study streaks, optional badge achievements, a clearly labeled unvalidated score-trend range.
- Tutor-style explanations based on completed questions. Optional AI-powered replies when `OPENAI_API_KEY` is configured on the **server**; without one, the site identifies its responses as guided explanations.
- Safe interactive graphing calculator supporting basic functions, powers, and coordinate grids (not official Desmos).

## Teacher & student classrooms
- Teachers can create classrooms, get private join codes, publish assignments, quizzes, and past-exam-style activities.
- Teachers can write original multiple-choice questions, choose test difficulty and time limits, set optional deadlines, and see individual enrolled-student results.
- Students can join with codes, solve assigned activities, get graded answers with explanations, and review performance.
- Timer is enforced on the server. Attempts expire at the end of the teacher-set time (with up to one minute allowance for network latency). One submitted attempt per assignment.
- Nickname-only classroom leaderboard is **opt in**; student email addresses are not shown in a leaderboard.

## Use your own teaching materials
All 98 included SAT-style questions are independently authored for this sample app. They are **not official College Board past papers** and question accuracy is not a scaled SAT score. Teachers can manually enter original or properly licensed questions. Do **not** upload, republish, or extract copyrighted official Bluebook/SAT exam questions without appropriate permissions. This is an independent project, not affiliated with College Board.

## Development architecture

See [Editing SAT Studio](docs/ARCHITECTURE.md) for the feature map, design patterns, editing examples, and validation commands.

## Local setup
1. Node.js 22+, `npm install`
2. `npm run dev`, open http://localhost:3000.
3. `npm test`, `npm run typecheck`, `npm run build`.

Local and demo workspaces work without cloud credentials. Classrooms and account registration require authenticated server-side storage. To use classrooms, connect a **private Vercel Blob store** (provides `BLOB_READ_WRITE_TOKEN`) or set server-only `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. Existing cloud accounts and saved progress are preserved because the auth keys and workspace document format are not migrated or deleted.

### Additional environment variables (optional)
`OPENAI_API_KEY`: server-only AI tutor integration. `OPENAI_MODEL`: optional model name (defaults to `gpt-4.1-mini`). The API key is not shipped to the client. If unset, the tutor uses visibly labeled rule-based explanation instead of model-powered chat.

## API overview
Existing `/api/auth/[action]`, `/api/workspace`, `/api/questions`, `/api/practice/grade`, `/api/health` remain.
New endpoints: `GET/POST /api/classrooms`, `GET /api/classrooms/:id`, `POST /api/classrooms/:id/assignments`, `POST /api/classrooms/:id/attempt`, `POST /api/tutor`. Each classroom route checks the cookie session and membership/ownership on the server. Teacher answer keys and question explanations are not returned to students before grading.

## Production considerations
The current private Blob implementation is a **portfolio MVP**, not a production-grade school information system. Blob overwrites are not transactional, so simultaneous enrollment/submission requests can race; there is no teacher identity verification, consent workflow, audit log, backup policy, student-parent controls, bulk administration, or full school compliance review. For real classrooms with many minors, use a transactional database, verified staff roles, student safeguarding/privacy policies, data lifecycle, audit logs, and independent security testing. Keep the GitHub repository private until reviewed.


## Classroom account roles

- **Students** (the default account type) can join classrooms using a teacher-provided code, take timed quizzes and assignments, and review their own results. Student requests to create classrooms or publish work are rejected by the backend (HTTP 403).
- **Instructors** can create classrooms and publish their own or appropriately licensed questions, view student submissions, and issue join codes. They cannot join student classrooms or submit quizzes as students.
- New instructors must enter the confidential `INSTRUCTOR_INVITE_CODE` configured by the deployment administrator. Do not put the code in browser code or commit it to GitHub. If this variable is missing, new instructor enrollment is disabled.
- Existing cloud accounts are migrated in place when they next authenticate. Legacy classroom owners become instructors; all other previous accounts become students. **Practice history and classroom records are not deleted or rewritten.**
- Existing students with an instructor invitation code can upgrade from **Settings → Activate instructor access** without creating a new account. This switches their classroom role and preserves SAT study history.
- Protect the instructor invitation code and change it if it becomes exposed. For a large school, migrate from shared invitations to teacher verification and individually revocable invitations.

## Understanding invitation codes

The instructor invitation code (24 characters in this deployment) activates instructor permissions. It is entered **only** during Instructor sign-up or in **Settings → Activate instructor access** for an existing Student account.

The classroom join code is a separate **10-character hexadecimal code**, generated when an instructor creates a classroom. Students enter this code in **Classrooms → Join a classroom**. Instructor invites cannot be used to join classes.

Instructor code entry ignores whitespace, common copied zero-width characters, hyphens and letter case. Keep the instructor code private and do not commit it to Git.
