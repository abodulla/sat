# Phase 7 Student and Instructor acceptance

The batch starts from `022729cc7a56c3443305a36c7327aeb05d497086` on `dev-compined-workspaces`. Dynamic and Studio AI each passed six complete workflows. A04 awaits the shared microphone policy. Public community stayed disabled.

| ID | Evidence in both designs |
| --- | --- |
| S16 | Rejected a proposed study plan, approved a second, displayed remaining usage and exercised built-in guidance during a provider outage. A separate one-use plan allowed one transcription then returned HTTP 429 with zero remaining. |
| A03 | Uploaded an image, edited and deleted a transcription, then confirmed another into the editable text composer. A saved exam returned HTTP 409 for both media types and matching. |
| A04 | Recording required consent. The shipped policy denied access and left typed input available. With a test-only same-origin header and Chromium test microphone, started, discarded, restarted, stopped, transcribed and deleted. The service keeps no media record. Live provider retention was not tested. |
| A12 | Verified students joined privately, both accepted and checked in. Tested withdrawal, reporting and blocking. API checks rejected unrelated reporters and prevented blocked rematches. Waiting entries last ten minutes and matches last one day. |
| A13 | Answered three generated math items and reloaded mid-round. API checks covered concurrent joins, hidden keys and identities, stale answers, independent result dismissal and replay of saved progress. Results stay in match storage outside mastery. |
| I17 | The owner used released class evidence with assignment citations. A grader and learner lacked access. Generated and saved lesson and quiz text, rejected stale saves, discarded drafts and manually published edited work. One private draft per classroom owner. Quizzes publish as ungraded practice announcements. |
| T06 | Tested a paused board, submission, owner review, anonymous class projection, rejection of unauthorized moderation, reporting and blocking. |

## Checks

- Ran `npm ci`, `npm run typecheck -- --incremental false`, `npm run build` and `npm test` (843 passing).
- Used disposable loopback accounts and isolated model responses. Student used a Next development fixture. Instructor used a production build with isolated storage and reran the Phase 6 teaching checks.
- Chromium exercised keyboard controls and reduced motion. Student checked light and dark layouts at 320, 390, 768 and 1440 CSS pixels at 100% and 200% CSS zoom. Instructor checked both themes at 320, 375, 390, 768, 1366 and 1920 pixels plus 200% CSS zoom at 1366. These are component layout checks, not browser-native zoom or a full accessibility audit.

## Shared integration

- Scope microphone access to self on the workspace document in the shared Permissions-Policy. Keep external frames restricted. Rerun the success case without a header override and test denial through browser permissions. Voice file upload and typing remain available. Live speech requires the direct OpenAI transcription path. Vision requires a compatible tutor model.
- Call `runStudentPhase7` from `scripts/test-student-phase7-browser.mjs` in a fresh worker after admin login. Provide loopback media completions and a tutor outage for “Explain this equation”. Call `runInstructor` from `scripts/phase7-instructor.mjs` after `runTeaching` in the `--phase-6` worker for its layout checks. The shared runner was unchanged.
- Surface private peer reports from the existing moderation queue to assigned moderators while keeping public chat disabled. Classroom moderation remains local to the classroom.
