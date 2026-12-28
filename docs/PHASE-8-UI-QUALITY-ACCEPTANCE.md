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
- These are local browser checks. Physical touch devices, screen reader listening and gestures, Windows contrast themes and Safari on macOS and iOS still need human review. Automated results do not establish WCAG conformance.

## Firefox and WebKit follow-up

The cross-browser review started at `fc65420d21289b1a3d75c1ab704c5eeb9805a41d`. Each engine used a separate production build fixture on loopback, with disposable accounts, approved staff roles and no live services. The checks used Firefox ESR 153.5.1 through WebDriver BiDi and WebKitGTK 2.52.6 through an ephemeral GTK WebView with native key input. Playwright's browser download hosts were blocked. The Debian builds used isolated profiles and software rendering. Firefox required its content sandbox to be disabled for this local test process inside the restricted container. Application security and deployment settings were unchanged.

The screen inventory adds the two direct student entries to the 73 menu destinations. The sweep checks the current view against its URL, saved layout and theme after reload, document and main-region overflow, and uncaught browser errors. It runs axe-core 4.14.1 with the WCAG A and AA tags above, at desktop width for the workspaces. Widths are 320, 360, 390, 683, 768, 1024, 1366 and 1920 CSS pixels. The 683 × 440 case approximates 200% reflow. Focus tests also cross the exact 780 and 781 px boundary.

| Initial sweep per engine | Firefox ESR | WebKitGTK |
| --- | --- | --- |
| Dynamic, light and dark | 75 + 75 | 75 + 75 |
| Studio AI, light and dark | 75 + 75 | 75 + 75 |
| Public and account entry, light and dark | 16 + 16 | 16 + 16 |
| Screen and width combinations | 2,656 | 2,656 |
| axe scans with reported violations | 0 of 332 | 0 of 332 |
| Horizontal overflow before corrections | 0 | 28 |

The 28 WebKit overflows affected both themes in Studio AI. Parent overview and Learning Center instructors overflowed at 320 px. Parent notifications, Learning Center performance and notifications, and Instructor calendar overflowed at 320, 360 and 390 px. The largest measured excess was 186 px. Dynamic could keep its mobile menu at desktop widths without increasing document width. The regression now checks both controls independently at each width. These are checks of the signed-in shell and its destinations. Populated workflow tests listed in the Chromium section were not repeated in the other engines.

### Navigation and theme corrections

- With the mobile drawer open, widening the window hid the close button and left focus on the document body. The shell closes the drawer, waits for the top bar to become interactive and focuses the desktop toggle. When resizing in either direction, focus follows a disappearing navigation control. Focus on quick search stays there.
- On some WebKit pages, the media query changed while the previous navigation layout remained visible. The sidebar could squeeze a phone page down to a few letters per line. The shell checks which toggle is actually rendered when the breakpoint changes. It refreshes the shell's styles only if the old button is visible and the expected one has no layout box. There is no continuous resize handler.
- The first Firefox keyboard pass used a background tab. Its Enter key did not activate the focused control. The keyboard checks were repeated in an active tab. No synthetic application key handler was added.
- A saved dark theme could render with “Switch to dark mode” on account entry. In WebKit the first click sometimes left the page dark. The public toggle now synchronizes its label and action before paint. Six immediate clicks from a saved dark theme per engine covered login, verification, registration and reset. All changed the page and saved preference to light on the first click.

### Verification on rebuilt source

The original Firefox and WebKit sweeps each covered 2,656 screen and width combinations. Rechecks below overlap that inventory. They are not additional unique destinations.

- All 28 WebKit overflow cases passed after the navigation change. Firefox repeated the eight widths for all five overviews and the affected non-overview destinations in both modes and themes. The checks allow two pixels of rounding in the document and main region.
- The checks used reduced motion. The 320 px keyboard path opens and dismisses navigation, opens quick search with Ctrl K, moves the selected result with the down arrow and checks focus restoration after Escape. The breakpoint exercise widens an open drawer, narrows the desktop layout, widens it again and checks that an unrelated focused search trigger keeps focus. The mobile scans include the drawer and search dialog. Each engine passed the breakpoint, drawer and search tests for all five roles in both layouts and themes.
- Native 200% zoom passed on all 20 role, layout and theme combinations per engine. Firefox used its browser keyboard shortcuts under a virtual display. WebKit used the WebView page zoom setting. Each overview reflowed from 1366 × 880 to 683 × 440 CSS pixels. The drawer, quick search, Escape and focus return worked at that scale. The desktop control returned at 100%.
- Rechecking both navigation buttons across all 300 WebKit workspace cases found four more failures on My Teachers, one per layout and theme. At 1024 px the mobile button remained visible without triggering horizontal overflow. Student office hours now skip the unused scheduling form's CSS query container. The other 296 cases passed the expanded check. On the final production build, both engines passed My Teachers in all four combinations at all eight widths, with zero axe violations at 320 and 1366 px. Together the WebKit reruns cover all 300 workspace cases.
- WebKit repeated all 16 signed-out screens in both themes at 320 and 1366 px, including the earlier theme timeout on Refunds. The Chromium public suite passed with first-frame label and first-click assertions. Chromium also passed all 20 overview reflow cases and the dedicated workspace test across the nine Parent destinations in Studio AI dark and ten Learning Center destinations in Dynamic light.
- All 89 focused tests passed. Type checking, the production build and the exam asset scan passed. The final scan found none of 1,539 private explanations in 175 client assets. Intermediate builds warned about multiple lockfiles in the disposable test directory. The final build ran from the repository. No dependency or configuration changes were made.

## Forced colors and screen readers

This follow-up started at `3699b5858d007ccfa61ac11c347e176422654cc9`. Chromium 156 ran on loopback with disposable accounts, reduced motion and Playwright forced-colors emulation. Light and dark system palettes were paired with the corresponding site themes. The local Orca 48.1 screen reader used AT-SPI 2.56.2 in a private Linux virtual display with automatic continuous reading turned off. Checks inspected Orca's generated speech text. No synthesized audio was played or evaluated.

### Findings and fixes

- Quick navigation used its changing live result as the search field's description. Orca repeated each arrow-key selection and combined the footer key hints into one string. The input now describes the keys in a sentence. A separate status reports the selected page and position. The visible footer stays in place. Help search had the same issue with its live count.
- After navigation, Orca said only “main content.” Each shell now names the main landmark from its visible page heading. In both layouts, Orca identified Practice, My Children, My Classrooms, Instructors and User Management after opening them from search.
- The active navigation item, selected result, chosen layout and pressed controls lost their distinctions when custom fills and shadows disappeared. System-color outlines, underlines and a double border on the checked layout separate selection from keyboard focus. In Studio AI the phone drawer had a transparent background over the dashboard. The drawer and sticky headers now use an opaque system surface.
- Color samples disappeared from the recorded-score legend while the lines remained colored. In forced colors the overview and Score Progress now use matching solid, dashed and dotted samples for Total, Reading & Writing and Math. The named charts and expandable tables remain available.

### Forced-colors verification

| Screen and theme combinations | Light | Dark | Total |
| --- | --- | --- | --- |
| Studio AI, all five roles | 75 | 75 | 150 |
| Dynamic, all five roles | 75 | 75 | 150 |
| Public and account entry | 16 | 16 | 32 |

The width and accessibility-tree sweep covered 332 cases and 996 screen and width combinations, including the two direct student entries. The two Administrator dark-theme runs interrupted at the breakpoint were repeated in full. No horizontal overflow above two pixels or unnamed main destination remained. The sweep used the first production build with the new navigation labels and forced-color styles. The focused reruns below covered subsequent changes. Counts overlap.

- The screen sweep inspected Playwright accessibility snapshots and document and main-region widths at 320, 768 and 1366 CSS pixels. The workspace check compared the main landmark name with the visible title. The public preview test moved focus away from a pressed button and checked that the selection remained visible. The role test checked the current destination, selected tabs, focused search field and highlighted result.
- The targeted axe-core A/AA scan checked five states per layout and palette. These were the populated score chart with data table, workspace picker, section score comparison, mobile drawer and quick search. Initially 12 of 20 scans flagged contrast. For example, axe used the original keycap color against a white system background while Chromium reported black text. Explicit system colors resolved the discrepancy. All 20 scans passed on the rebuilt styles. The interface continues to respect user color overrides.
- A keyboard run on the administrator overview exposed an intermittent focus loss in both layouts when the window narrowed from 781 to 780 px. Chromium sometimes blurred the hidden button before the media-query event. The shell now remembers the departing control during the breakpoint change and preserves unrelated focus. The fixed build passed 12 consecutive Administrator resize cycles per mode with the dark forced palette.
- Orca checks included the student skip link, search shortcut, arrow navigation, Enter, drawer and Escape. The four other roles opened the second quick-search result in both layouts. In the final student transcripts each Down arrow produced one new selection announcement, followed on Enter by “main content Practice” in both modes. The public check covered the required email field, invalid input and the Help search and guide disclosure. The Help query “exam history” produced one count announcement and focus reached the first matching guide.

On the final build the focused drawer and quick-search checks passed all 20 role, layout and theme combinations. The public preview, Help, first-frame theme and invitation-gate regressions passed. All 89 focused tests, type checking, the production build and the client asset scan passed. The latter checked 175 JavaScript assets for 1,539 private explanations. The isolated production copies produced a Next.js workspace-root warning from extra scratch lockfiles. Application files matched the checkout.

The checks do not certify WCAG conformance. Windows High Contrast, NVDA, JAWS, VoiceOver, TalkBack, speech quality, Braille output and touch gestures remain unverified. No hosted validation, deployment or combined regression suite was run for this follow-up.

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
- In the isolated browser fixture, open an authenticated page for each approved role. Call `testWorkspaceUI(page, role, mode, theme, inspect)` from `scripts/test-workspace-ui.mjs` with the app role, `ai` or `dynamic`, and `light` or `dark`. The optional inspection callback runs on each destination before the width sweep. The sweep checks which navigation button is rendered. Run the exported `testNavigationReflow(page)` separately on an authenticated overview to isolate the keyboard and breakpoint checks. Use a separate empty invited student for `testScoreChart(page)`.
- The exports in `scripts/test-forced-colors-ui.mjs` use a loopback Playwright page with `forcedColors` set to `active`. Exercise `testForcedPreview` on Home and `testGuideAnnouncements` on public Help. For each role run `testForcedDrawer` and `testForcedNavigation` on the overview. Use `checkNamedDestination` as the workspace inspection callback. With two recorded results, run `testForcedChart` on Overview and again with its second argument set to true on Score Progress after selecting Sections.
- Call `testPartnerUI({ base, cookies, mode })` from `scripts/test-partner-ui.mjs` with two fresh eligible fixture learners per mode. The deterministic replay intercepts only the block response after the fixture processes it. The real concurrent reproduction used a temporary gate in local fixture storage.
- Use the exports in `scripts/test-role-ui.mjs` with the corresponding isolated administrator, instructor and family fixtures. Keep real account identifiers, cookies, screenshots and fixture state out of the repository.
