# Phase 8 UI quality acceptance

This is a local frontend review of tasks 4, 5 and 7 starting at `ca046d0b4d399619e802d8124d6458d04f7b2e99` on `dev-compined-workspaces`. Tests use disposable accounts, loopback storage and provider fixtures. No real mail, payments, community access, hosted environments or deployments were used. Invitation, verification, role, consent and plan restrictions remain in force.

## Coverage

The navigation inventory counts a shared destination once per role. The public and signed-out screens precede layout selection. The mode checks cover Dynamic and Studio AI independently.

| Area | Screens and interactions in scope |
| --- | --- |
| Public | Home, Digital SAT, Students, Teachers, Families, Resources, About, Pricing, Privacy, Terms, Refunds and Help. Links and fragments, theme, mobile menu, practice preview, keyboard search and guide focus. |
| Account entry | Login, invitation-only registration, verification and password reset. Invalid email, password visibility and entry refresh. |
| Student (24) | Overview, exams, practice, question bank, lessons, vocabulary, SAT resources, mistakes, analytics, score progress, planner, calendar, saved questions, classrooms, assignments, teachers, messages, tutor, agent, notifications, parent connections, billing, settings and Help. Log a result and daily plan are separate direct entries. |
| Instructor (14) | Overview, classrooms, students, assignments, question bank, lessons, gradebook, feedback, analytics, calendar, messages, centers, settings and Help. |
| Parent (9) | Overview, children, progress, calendar, assignments, notifications, billing, settings and Help. |
| Learning center (10) | Overview, instructors, students and relationships, classrooms, performance, calendar, reports, notifications, settings and Help. |
| Administrator (16) | Overview, users, roles, approvals, centers, classrooms, content, security, activity, database, backups, analytics, integrations, billing, settings and Help. |

## Reproduced problems and corrections

- The study partner failure occurred in Dynamic when a second learner's status check retired the match between the block write and pool cleanup. The peer received idle and the blocker received HTTP 409. The old browser stayed on the ready screen and timed out after 20 seconds. The UI now reads current status once after a match conflict, checks account scope and cancellation, and reports uncertainty. It never repeats the write or claims a successful block from a conflict.
- Quick navigation allowed the underlying dashboard to scroll from 400 to 800 px with the search field still focused. This reproduced in both modes at 320, 768 and 1366 px. Lock the background while the dialog is mounted and contain scrolling inside its results.
- Public login now survives a refresh from the landing page. The practice-format group has an accessible role. Footer links have a minimum height of 24 CSS pixels.
- Administrator classroom review lacked the account context to show available controls. Choice lists now follow the selected relationship, reset the decision when switching targets and retain failed submissions. The self-role selector is disabled. Cancelling a review clears its reason and restores focus.
- Classroom, roster, assignment, family and center filter resets restore focus. Directory paging and refresh focus the section heading.

## Results by mode

Playwright 1.56.1 and headless Chromium ran against local production builds. The primary sweep used fresh signed-in accounts with approved roles. The focused interaction tests used populated accounts and the required role relationships.

| Check | Dynamic | Studio AI |
| --- | --- | --- |
| Light theme | 73 destinations | 73 destinations |
| Dark theme | 73 destinations | 73 destinations |
| Navigation, mode persistence on reload, mobile drawer, search, keyboard dismissal and focus restoration | Pass | Pass |
| Student drill and exam setup, unsaved drill selection, settings jumps, appearance preview and save, access denial, loading, retry and refresh | Pass | Pass |
| Score validation, two saved results, chart labels and data disclosure, daily plan and English dates under an Arabic browser locale | Pass | Pass |
| Tutor, voice, handwriting, permission denial, provider outage, study partner conflict, battle and Study Agent | Pass | Pass |
| Instructor roster and assignment filter resets, class questions, feedback, release and correction | Pass | Pass |
| Guardian and center filters, separate sharing scopes, withdrawal, forecast, seat allocation and timetable | Pass | Pass |
| Administrator role restrictions, review cancellation, relationship choices, simulated retry, directory pagination, billing simulations, support and service operations | Pass | Pass |

All 292 workspace navigation cases exercised 320, 360, 390, 768, 1024, 1366 and 1920 CSS pixels, plus a 683 × 440 reflow check approximating a 1366 × 880 viewport at 200% zoom. Each visit checked the selected URL and destination, visible content, and document and main-region widths. The 16 public and entry screens passed 256 width and theme checks including 683 px. The separate student workspace suite passed 1,024 viewport checks including nested exam and question bank screens. These counts overlap. The screen sweep did not report a browser exception, console error or failed HTTP response.

## Accessibility and responsive behavior

- The shared WCAG 2.0, 2.1 and 2.2 A/AA tag scan used axe-core 4.14.1. Public and account entry pages plus the online offline-practice redirect were scanned at 320 px dark and 1366 px light. The role sweep scanned all 73 destinations in each theme and layout at desktop width.
- The one rule reported by the workspace scan was label-content-name-mismatch on all seven weekly agenda buttons in each configuration. The accessible name now begins with the visible text. Explicit whitespace separates the weekday, date, counts and minutes even when grid styling supplies the visual separation. The final production build passed `testWeeklyAgenda(page)` at all eight widths and returned zero axe violations on the planner at 320 and 1366 px in both modes and themes. The other 288 workspace cases had no axe violations in the main sweep.
- The automated checks included keyboard navigation, focus restoration, accessible names, contrast rules, motion preferences and target sizing. The dedicated role suites also exercised CSS zoom at 200%. Screenshot sampling included 320 px layouts in each theme and mode. The public menu now dismisses when the user taps a non-focusable surface outside it.
- These are local browser checks. Physical touch devices, native browser zoom, screen reader speech and gesture behavior, forced colors and cross-engine rendering still need a human review. Automated results do not establish WCAG conformance.

## Performance

| Observation | Before | After |
| --- | --- | --- |
| Initial JavaScript for the root page, sum of gzip bytes for the production page manifest | 602,860 B | 554,672 B |
| Navigation prefetch on fresh 1366 px home through network idle | 7 requests, 14,307 B | 0 requests |
| Hidden 320 px login and registration artwork | 134,808 B and 238,686 B | 0 B on both. Both images still load on desktop. |
| Extra directory reads for two administrator user lookups | 2 | 0. Explicit refresh, mutations and pagination still update the directory. |
| Formatting 1,000 date-only values in Chromium | 281 ms | 1.9 ms |

The date measurement is a microbenchmark of the old and new client functions, with a warm-up and 11 measured runs per version, reporting medians. All 1,000 strings matched in an Arabic locale with a negative UTC offset. This is separate from page load time. The root bundle dropped about 8% by deferring five role-specific panels. The populated score chart now skips unrelated shell updates. The dashboard reuses its weekly snapshot until data or day changes. The command palette only searches when open. A separate trace of alternating My Children and Child Progress showed one fresh consent read per navigation in both modes. Permission revalidation and expiry timers remain intact. No field Core Web Vitals or hosted latency claims are made.

## Validation record

- The production build and `npm run typecheck -- --incremental false` passed. The final exam asset check covered 175 JavaScript assets and found none of 1,539 private explanations. The source audit completed with 11 existing review candidates. No files were removed.
- All 89 focused tests across 19 test files passed, covering navigation, dashboards, display, dates, public content, registration, roles, permissions, student peers, workspace preferences and classroom and family behavior.
- The production browser checks passed for the public UI, student workspaces, student Phase 7, study partner race, role review, filters, score chart and weekly agenda. The two fresh score entries used February 29 and March 1, 2024, with the browser set to an Arabic locale and Pacific time. Both dates and totals survived reload.
- The initial local development run timed out during compilation. A second run confirmed the expected account and practice draft but timed out waiting for the 390 px practice screen. The final unchanged `npm run test:local-auth -- --require-browser` run passed, including that transition, 53 local-mail policy cases, verified invitations, dropped autosave, offline reconnect in both layouts, account isolation, all registration roles, reset and credential protections. The production browser independently restored question two, the original answer and guess flag at that width in each layout. The earlier development timing issue did not recur on the final run.
- The main matrix used the first optimized build. The dedicated public test and the updated planner check both passed on rebuilt source. The only subsequent application changes were public menu dismissal and agenda labeling. A temporary fixture worker attempted to start during a rebuild and a separate fixture connection reset. Focused student and staff tests passed on the completed build. Agent 2 owns the combined regression run. No CI checkpoint, manual workflow dispatch or release review was performed.

## Running the focused browser checks

Use the Playwright version in the validation workflow and Chromium with a production build on loopback. Install axe-core separately for the accessibility scan. No shared integration runner or workflow changes are required.

- Run `node scripts/test-public-ui.mjs "$LOOPBACK_URL"` against the disposable server.
- In the isolated browser fixture, open an authenticated page for each approved role. Call `testWorkspaceUI(page, role, mode, theme, inspect)` from `scripts/test-workspace-ui.mjs` with the app role, `ai` or `dynamic`, and `light` or `dark`. The optional inspection callback runs on each destination before the width sweep. Use a separate empty invited student for `testScoreChart(page)`.
- Call `testPartnerUI({ base, cookies, mode })` from `scripts/test-partner-ui.mjs` with two fresh eligible fixture learners per mode. The deterministic replay intercepts only the block response after the fixture processes it. The real concurrent reproduction used a temporary gate in local fixture storage.
- Use the exports in `scripts/test-role-ui.mjs` with the corresponding isolated administrator, instructor and family fixtures. Keep real account identifiers, cookies, screenshots and fixture state out of the repository.
