# SAT Studio — real V2 application walkthrough

## Approved design

The real SAT Studio layout must use the same visual language as the approved
Hybrid prototype: Midnight Navy gradient, white grouped sidebar, clear topbar,
white cards and a dedicated exam runner. Do not confuse the HTML reference with
the application or claim sample data is a real user result.

## Wednesday meeting (November 25, 2026) — walkthrough for reuse

For any repeat of this historical walkthrough, use `dev-compined-workspaces`, the only authorized development and push branch. See [AGENTS.md](../AGENTS.md).

1. Open the actual `dev-compined-workspaces` Next.js application in a local, isolated
   development environment: `npm ci` followed by `npm run dev`.
2. Show the public homepage and its detailed Digital SAT, Students, Teachers,
   Parents & Centers, Resources, and About pages.
3. Sign in with an authorized **test account** (never a student's real data in
   a public meeting). The student overview now uses the approved Hybrid layout
   but reports only data actually owned by the authenticated learner.
4. Explore Practice & Question Bank, Mistake-to-Mastery, Tutor, Study Planner,
   Calendar and Analytics from the new navigation.
5. Open SAT Exams. Demonstrate the standalone exam workspace, split passage
   and response area, question map, review flags and server-confirmed saving.
6. With authorized, isolated test accounts, demonstrate instructor classroom
   work and administrator approval workflows with their real permission checks.
7. Demonstrate parent-to-student consent and center-to-instructor consent in
   separate accounts. Before approval, linked progress/class summaries must
   remain unavailable; revocation must remove future access.
8. Revisit the student exam on desktop and a 390px viewport. Inspect the module
   journey (break appears only in SAT-length attempts), question map, save
   indicator, and the difference between safe exit/resume and confirmed discard.
   Do not confuse a functioning review build with production verification.

## Presentation and release rules

- The standalone prototype can be opened **separately** as a visual design
  reference, not as a production substitute or user-account workflow.
- Do not display real student records, credentials or private class data.
- Do not claim that an independent SAT accuracy percentage is an official score.
- Finish the CI, browser acceptance, security, accessibility and data-recovery
  gates before any merge or deployment. Production remains untouched.
