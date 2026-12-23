# Phase 3 student practice and exams

## Planning and review

- The daily priority uses the student's remaining time, commitments, target date, revision and weak skills. An unfinished exam takes priority. Planner and calendar share the same schedule. Classroom deadlines come from coursework and stay fixed when a student moves a study block.
- Missed-day recovery previews changes before applying them. Students can adjust the proposal. Reapplying it must leave completed or manually moved items alone.
- A bookmark is a saved reference. Incorrect answers, guesses, requests for review and use of assistance are recorded separately. A hint or answer comparison makes the response ineligible for independent credit. Recovery requires five fresh independent correct practice answers for the skill, including a check in another session at least 48 hours after the first independent success.
- Replay reads the saved review in question order. Retrying from exam review starts a separate practice set. Practice estimates are unofficial and depend on the questions and conditions.
- Quiet study suppresses optional reminders. Classroom deadlines and unfinished exams remain visible. Audio is generated on the device and requires a new user action to start.

## Exams and offline sets

Mini exams use the most recent eight responses per skill to identify weak areas. Each exam has five fresh items in one section and a seven-minute standard timer. The preview explains the distribution. If there are too few eligible items, the student can build more evidence through practice. The server excludes protected items and temporarily withholds live mini-exam questions from ordinary practice and explanation routes.

To use offline practice, download up to three sets from Practice while online in a secure browser context with storage and service workers enabled. Keep that signed-in tab available. Start or reload Practice in the same tab while disconnected. The timer starts when the student starts the set. Reconnect to grade and wait for the workspace save before signing out. The server keeps the original question order for download validation for 90 days and the grading receipt for 30 days after submission.

Only public application files go into the service worker cache. Downloaded prompts, drafts and queued submissions are account-specific browser data. Signing out or changing accounts clears them, including any unsynced work. Do not clear browser data while a submission is pending.

## Regression checks

After a production build, run `SAT_BROWSER_TESTS=1 npm run test:integration -- --phase-3` for focused checks with the repository's Playwright setup. The normal browser validation runs these checks in the existing second worker after Phase 2. The first worker retains the full exam and classroom checks. All accounts and provider responses are isolated test fixtures.
