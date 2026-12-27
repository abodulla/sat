# Phase 7 Student and Instructor acceptance

Dynamic passed 7/7 workflows. Studio AI passed 7/7 workflows.

The A04 follow-up builds on `bb898cd073be2b430a263eb1906f0c8c4c188a79` on `dev-compined-workspaces`, including the original Student and Instructor batch `a5e71fd`. Public community stayed disabled.

| ID | Evidence in both designs |
| --- | --- |
| S16 | Rejected a proposed study plan, approved a second, displayed remaining usage and exercised built-in guidance during a provider outage. A separate one-use plan allowed one transcription then returned HTTP 429 with zero remaining. |
| A03 | Uploaded an image, edited and deleted a transcription, then confirmed another into the editable text composer. A saved exam returned HTTP 409 for both media types and matching. |
| A04 | Recording remained disabled until consent. Browser permission denial reset consent, sent no audio and allowed typing. With permission granted, discarding sent no audio. Consenting again and stopping sent one recording for transcription. Deleting the transcript left the draft empty and recording disabled. |
| A12 | Verified students joined privately, both accepted and checked in. Tested withdrawal, reporting and blocking. API checks rejected unrelated reporters and prevented blocked rematches. Waiting entries last ten minutes and matches last one day. |
| A13 | Answered three generated math items and reloaded mid-round. API checks covered concurrent joins, hidden keys and identities, stale answers, independent result dismissal and replay of saved progress. Results stay in match storage outside mastery. |
| I17 | The owner used released class evidence with assignment citations. A grader and learner lacked access. Generated and saved lesson and quiz text, rejected stale saves, discarded drafts and manually published edited work. One private draft per classroom owner. Quizzes publish as ungraded practice announcements. |
| T06 | Tested a paused board, submission, owner review, anonymous class projection, rejection of unauthorized moderation, reporting and blocking. |

## Checks

- Passed `npm run typecheck -- --incremental false`, `npm run build` and `npm test` (868 passed, none skipped).
- Both suites used the local production build with disposable accounts, isolated storage and loopback providers. Instructor also reran the Phase 6 teaching API checks. The one-use quota check above comes from the original batch.
- Chromium used its test microphone and native recording APIs. No response headers were intercepted or rewritten. The server returned `microphone=(self)` on `/` and `/?view=tutor`, and `microphone=()` on `/help`, `/students` and `/api/health`. Camera, geolocation, payment and framing remained blocked on all five URLs. Physical devices and live provider retention were outside this test.
- Chromium exercised keyboard controls and reduced motion. Student checked light and dark layouts at 320, 390, 768 and 1440 CSS pixels at 100% and 200% CSS zoom. Instructor checked both themes at 320, 375, 390, 768, 1366 and 1920 pixels plus 200% CSS zoom at 1366. These are component layout checks, not browser-native zoom or a full accessibility audit.

## Shared integration

- The Studio document at `/` hosts both workspace designs and switches views without reloading. Its same-origin policy permits a browser prompt. The voice tool still requires explicit consent and a verified student session. Live speech requires the direct OpenAI transcription path. Vision requires a compatible tutor model.
- Call `runStudentPhase7` from `scripts/test-student-phase7-browser.mjs` in a fresh worker after admin login. Provide loopback media completions and a tutor outage for “Explain this equation”. Call `runInstructor` from `scripts/phase7-instructor.mjs` after `runTeaching` in the `--phase-6` worker for its layout checks. The shared runner was unchanged.
- Surface private peer reports from the existing moderation queue to assigned moderators while keeping public chat disabled. Classroom moderation remains local to the classroom.
