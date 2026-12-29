# SAT Studio workspace review

> **Branch policy:** Historical implementation branches and validation results in this document are evidence only. All current development and pushes must use `dev-compined-workspaces` exclusively; never push or merge into another branch. See [AGENTS.md](../AGENTS.md).

## Local demo follow-up on the combined workspace

This review started from [30e7d45](https://github.com/abodulla/sat/commit/30e7d45ba1398a158609ceabc701e591dc947d98) on `dev-compined-workspaces`. Keep both AI and Dynamic layouts, invitation-only registration, the separate guardian and classroom permissions, and closed checkout and community access.

### Content and navigation

The 12 public routes already cover the requested destinations. The existing `/help` and signed-in Support requests cover contact needs. A new contact page would duplicate them. The pricing and policy pages still need owner approval before a public launch. The homepage now gives a concrete review exercise. The student page links directly to Question Bank and Practice. At phone widths, repeated static illustrations give way to the actions and interactive examples. Public Help uses two columns for topics.

Help ranks direct question matches above incidental mentions in an answer, keeps related guides together and retains the role filter. All five menus still use the existing permission checks. The new answers bring the total to 64 contextual actions across the five roles, in addition to the 12 getting-started shortcuts.

| Role | Follow-up |
| --- | --- |
| Student | Completed and closed coursework links now pass the assignment ID, so the correct activity opens. A completed planner reminder leaves classroom submission separate. The Question Bank keeps section, difficulty and skill. Text search filters the list only. Teacher grouping still uses a per-learner identifier. |
| Instructor | Help and page search lead to the overdue roster filter in Class Analytics. The empty states explain enrollment and the three-answer threshold for a topic. |
| Parent | Assignment Overview explains that the date filter uses the local day and excludes undated work. Removing the date keeps the other filters. Sharing and numeric score release remain separate. |
| Learning center | The form describes the reason required to correct or clear attendance. An unmarked day is distinct from an absence. The existing explicit learner choice, revision check and delegated access remain in force. |
| Administrator | Account lookup is searchable by exact email. The activity summary identifies the accounts checked, and the new guide leads to User Management. |

### Local checks for this follow-up

The production dependency audit found no vulnerabilities. TypeScript, 901 unit tests, the production build and the client scan passed. The scan compared 175 browser assets against 1,539 private explanations. The advisory source scan listed 12 files for manual review. None were deleted. Content validation covered 2,046 records and flagged 144 legacy records with missing rights declarations. Human review of content rights and academic quality remains outstanding.

The isolated API suite passed. Local authentication passed 53 email policy checks, HTTP tests and Chromium workflows for invited signup, verification, resend, password reset and session invalidation. All accounts, messages and payment events used disposable fixtures.

Chromium passed 96 public and 32 account layout checks. The workspace matrix passed 2,920 checks covering 73 role destinations including Help, two layouts, two themes and ten widths from 320px to 1920px. The browser tests exercised keyboard Help search in all five roles, planner completion without a classroom submission, guardian access withdrawal during a pending report, attendance corrections at 320px and prepaid gift and refund workflows. The full 98-question and compact SAT journeys, break recovery, numeric answers, results, JSON import and snapshot restoration passed. Screenshot review included phone, tablet and desktop widths, both themes, long teacher names, assignment filters and exam launch.

The combined local browser run stopped at an outdated parent score assertion. The overview now formats the test score as 1,250. The updated test expects that exact display and checks that both formatted and plain totals disappear when access changes. A focused rerun also exposed a one-second test grant expiring before acceptance. The fixture now allows five seconds, verifies acceptance and still requires a denial after expiry. Both family layouts and the grant checks passed on rerun. No production deadlines or access rules changed.

The remaining browser suites passed separately with `--phase-5`, `--phase-7` and `--overviews`, including all 80 overview combinations. Use the GitHub Actions validation on the pushed revision for the complete run after these test changes.

The simulator timings were checked against the repository's blueprint. The network restricted access to College Board and Khan Academy. Recheck official links from an allowed network. Hosted invitations, email, identity providers, AI, merchant callbacks, storage and recovery drills, operating support and approved commercial terms remain launch checks. The test fixtures do not establish provider availability.

## Phase 8A on the combined workspace branch

The initial review used [b74cbf8](https://github.com/abodulla/sat/commit/b74cbf8805af22ce2605ede0ce34b5630aa619f4). That revision already includes the new planner, permission-aware Help, classroom revocation handling, filtered practice handoff and distinct per-learner instructor identifiers. The integrated version also includes the concurrent [restore and undo update](https://github.com/abodulla/sat/commit/2ac6c7baca622dc4ac522063392194552f25344c). The replacement warning distinguishes editable records from preserved practice and exam history. This pass keeps both designs and the invitation-only beta. The 12 public routes already cover support, pricing, terms, refunds and privacy. Use the existing Help page for support instead of adding a duplicate contact page.

### Changes

- **Public site and Help.** Public guides now link to sign-in, family permissions, refund support and study resources. The Digital SAT page explains section practice, single modules and personalized mini exams. Help describes approved extra time in the simulator. Students have 27 contextual guide actions, including links to SAT Exams and AI Study Tutor. Mobile footer links have larger touch targets.
- **Shared navigation.** Dismissing either mobile menu restores focus after the underlying page becomes interactive. Opening a destination still focuses its content. Short Dynamic Workspace screens scroll the menu as a single list. Four nonstudent workspaces put display name, session identity and sign-out controls before the other settings, with stacked actions on phones.
- **Student.** A temporary failure in the classroom directory leaves separately loaded parent requests and read state available. Retry identifies missing feeds. Clearing an empty Question Bank search reopens collapsed filters and returns focus to search. The eligible count excludes the text query. Explanation requests include the current account identifier. Escape dismisses a snapshot preview, clears the typed confirmation and returns focus to the selected backup. Restoring still requires explicit confirmation.
- **Instructor.** Follow-up suggestions use the filtered roster and exclude learners with no assigned work. The report distinguishes unassigned work from missing released grades.
- **Parent.** Assignment dates include the device time zone. The filter group has a name and empty results have one status message.
- **Learning center.** The classroom selector identifies the error when a previously shared class disappears. Reset restores focus to that selector. Exports remain unavailable for the withdrawn class.
- **Administrator.** Reviewers see the current role, requested role and date. Approval confirms the access period. A stale decision removes the old controls and focuses Refresh. A replacement request from the same person cannot inherit an expiry entered for an earlier request.

### Verification on the combined branch

- TypeScript and 881 unit tests passed with zero skipped. The production build passed. The client scan checked 175 JavaScript assets for 1,539 private explanations. The source audit identified 11 candidates for manual review. The production dependency audit reported no vulnerabilities.
- The content register check passed for 2,046 records. It still lists 144 legacy records with missing rights declarations. Simulator details were checked against the application’s own question counts and durations.
- Local authentication passed 53 policy cases plus HTTP and Chromium checks for invitations, registration, verification, recovery, session invalidation and account isolation.
- A supplemental Chromium run used `testWorkspaceUI` with disposable accounts. All 73 role destinations including shared Help passed in both designs and both themes, totaling 292 visits at eight widths each (320–1920 px). A simulated staff request conflict at 320 px cleared the old form and left the replacement expiry empty.
- Both browser integration workers passed on the initial implementation. The 1,024 student viewport checks included both themes and designs. The 98-question and compact journeys, classroom feedback, notification retries, staff conflicts, center revocation, profile conflicts, restore and simulated payment cases passed. Screenshot review covered phone, tablet, desktop and landscape navigation.
- After incorporating the concurrent changes, the production build, client scan, typecheck, unit tests, isolated API suite and `--phase-8-ui` browser checks passed. The latter covered the public routes and all five roles, including the full navigation sweep and restore, reload, cancellation and undo in both designs. The isolated store recovery drill reported zero lost records and zero provider requests.
- Two initial test failures matched digits from a fixture phone number and score inside random identifiers. The support test now compares every saved template field. The family test verifies learner identities separately and checks the remaining fields for private scores, including unexpected fields.

Live checkout and community access remain closed. Hosted mail and identity, private storage and restore, AI provider behavior, merchant reconciliation, approved offers and policies, support staffing and academic rights still require separate verification. See the [release runbook](SAT-BETA-RELEASE-RUNBOOK.md).

## Earlier review at b74cbf8

This review includes the concurrent accessibility and performance updates through `067bd27` on `dev-compined-workspaces`. The twelve public routes already include Help, pricing, privacy, terms and refunds. The 68 menu positions are shared across five role menus. Keep the existing destinations and support options. A separate contact page would repeat them. Both AI Workspace and Dynamic Workspace use the same page search.

- **Public pages and Help** now explain invitation-only access, simulator pacing, practice review and individual sharing choices. The mobile section index has larger targets. Keyboard users can follow links to focusable sections. Search Help for “forgotten password”, “lost changes”, “class code” or “unscheduled task”. The new planner guide brings the student count to 24 contextual links.
- **Shared controls** offer Show all pages and Help when page search has no results. Escape returns to the trigger. Choosing a destination focuses main content. Failed session checks link to account and support guidance. Billing distinguishes test orders from passes and keeps past orders accessible when checkout is closed.
- **Students** can check their tasks before filling in a new one, jump to the form, change filters without losing a draft and see all due review topics. Mixed practice explains how a topic or skill narrows the session. The bank already carries subject, domain, difficulty, skill and limit independently of text search. My Teachers already uses per-learner identifiers to separate instructors who share a name.
- **Instructors** see unavailable counts when feedback or bank access fails. Pending enrollments and available classroom information remain usable.
- **Parents** can identify approved learners with matching names and return to the search field after clearing assignment filters. The separate assignment grant still controls access.
- **Learning centers** see onboarding before any instructors have approved a connection. Search shows the number of shared classes found and returns focus after clearing. Instructor notices distinguish matching names. Reporting and management still require classroom-specific approval.
- **Administrators** see a staff review shortcut when there are pending requests, a more compact access summary and a visible focus indicator when jumping to recent permission changes.

The changes leave the active exam runner, questions, scoring, authorization and storage contracts intact. Registration remains invitation-only. Live checkout and community access stay closed. Before launch, confirm hosted mail and identity, restore procedures, AI service behavior, Paymob merchant testing and reconciliation, approved terms, pricing, support and academic rights. College Board’s structure page returned HTTP 403 during this review. Module counts and durations describe the simulator.

### Local checks for this review

- On top of `067bd27`, TypeScript, all 879 unit tests, the production build and the private explanation scan passed. The scan compared 175 browser assets with 1,539 protected explanations. The source audit flagged 11 candidates for manual review. The content register passed with 2,046 records, including 144 legacy records missing rights declarations.
- Chromium checked all twelve public routes and the login, registration, verification and reset screens. The 73 role destinations including Help passed in both designs and both themes, for 292 visits. Each visit checked eight widths from 320 to 1920 px. Forced-color checks covered the public preview, guide announcements, menu selection, drawer and keyboard destination focus. These checks do not establish screen-reader or physical-device compatibility.
- The first desktop screenshot showed an empty space beside the score card. Keeping the score and progress cards adjacent below study tasks fixed it. The student browser suite checks their placement in both themes. A page-search assertion initially referenced a shadowed variable. The revised check confirms that “question” selects Question Bank. The instructor check simulates a denied feedback summary and verifies recovery after refresh.
- During this batch, the production dependency audit found no vulnerabilities. The isolated API suite and the 53 local mail policy cases plus HTTP and Chromium authentication journeys passed. The browser tests used temporary accounts and simulated email, payment and model services. No test orders or test accounts were created in hosted services.
- The full Chromium workers (`--core` and `--phase-2`) passed on the combined changes through `3699b58`. This included 1,024 student viewport checks, the 98-question SAT and compact exam, break recovery, numeric Math, history, draft retention, consent withdrawal, classroom workflows and billing. The newer `067bd27` changes received the focused accessibility and page checks above. GitHub validation for the final revision is separate.

## Academic Help and workspace review

This batch starts from `0d6abce` on `dev-compined-workspaces`. That revision already had the twelve public routes, Help in both workspace designs, role-specific navigation, recovery confirmations, planner disclosures and exam history. Question Bank already carried section, topic, difficulty, skill and limit into Practice. My Teachers already used learner-specific opaque groups for instructors with matching names. Keep these contracts and the current consent checks.

Use the existing `/help` page and workspace Help. The two new topics are Answer reviews (`/help#answer-reviews`) and Progress reports (`/help#progress-reports`). The public pages explain the workflows without opening private records. Search inside Help or use page search for the tasks below. Available actions follow the signed-in role. Opening an action never grants additional permissions.

| Role | Search examples | What to check |
| --- | --- | --- |
| Student | weekly practice recap, monthly report approval, answer dispute | Compare practice in Analytics, review the exact report for a guardian in Parent Connections or dispute a released answer. In Question Bank, clear an unsuccessful text search and keep the selected filters. |
| Instructor | classroom answer dispute, reteaching outcomes | Open Feedback or Class Analytics. Filter the support overview by name and overdue work without changing class totals or the separate supporting-attempt selection. When a selected learner leaves, refreshing identifies the unavailable selection and clears their attempts. |
| Parent | monthly report inbox | Select the learner in Child Progress. Check sharing and the UTC month. Expand the calculation details for practice estimates. Approving a monthly report does not send email. Delivery is restricted to isolated local testing. |
| Learning center | compare academic periods | Select a classroom with reporting access. Compare published assignments by period and expand the explanation of participation, attendance and mastery. Small groups remain protected. |
| Administrator | owner briefing, learning outcomes, grade revision | Check the current queue in Overview. Reset outcomes to 30 days and all classroom work without changing the separate activity chart. Personal answer reviews require the primary administrator. |

At that revision, Help had 23 student, 7 instructor, 11 parent, 6 center and 8 administrator contextual links. Use Back to search to return to the same query. On the student, instructor and administrator Help pages, Answer disputes opens the review panel and moves focus to its summary. Support requests remain a separate action for all five roles.

### Responsive and keyboard checks

A 1366 px window at 200% magnification left very little title space next to the expanded Dynamic sidebar. The old header could wrap Class Analytics and Help & guides one character per line while passing the page-width test. The Dynamic header now measures its available width in every non-exam workspace and places the tools on a second line when needed. The classroom browser check also measures title height. It keeps the class report open across theme changes and tests a refresh after an actual learner removal in the fixture.

### Local evidence

- Node 24.22.3 and Playwright 1.56.1. TypeScript and 837 unit tests passed. The production dependency audit reported no vulnerabilities. The source audit lists 11 advisory candidates for manual inspection. The content register covers 2,046 records, including 144 legacy records missing rights declarations.
- Local authentication passed the 53 mail policy cases and Chromium registration, verification, reset, earlier-session invalidation, interrupted sign-up, phone and desktop journeys. The full API-only integration run passed before the final header CSS adjustment. It exercised scoped classroom and guardian access, recovery, exam persistence, prepaid order retries, simulated provider callbacks, refunds and gifts.
- The final production build passed without CSS warnings. The scan checked 159 browser JavaScript assets against 1,539 protected explanations. The dedicated academic Chromium run passed both designs and produced 88 screenshots. An early roster test read the table before the report loaded. It now waits for the supporting-attempt panel before asserting the full roster and repeats those checks after reset and removal.
- The full student matrix covered 1,024 viewports. All twelve public routes, internal links, fragment targets, five role menus, Help actions and Question Bank filters passed. Screenshot review included 320 and 390 px phones, 820 px tablets, 1440 px desktop and 200% zoom. Both the compact exam and the 98-question simulation passed in Chromium, including the break, numeric Math, submission and results. Recovery tests included preview, explicit replacement, JSON import and reload.
- Both Chromium workers (`--core` and `--phase-2`) passed. The build and browser run took about 25 minutes locally, so the browser job now has a 35-minute ceiling. No triggers, checks or permissions changed. Check the GitHub run for the exact pushed revision before signing off.

### Page and release decisions

The existing routes cover this work. Keep the public policy and pricing pages and configured support options. No separate contact, reporting or dispute page is needed. Registration stays invitation-only. Checkout and community access stay closed. No changes to account storage, backend permissions, exam questions, timing or scoring are part of this batch.

Before any release, confirm official SAT links and dates, complete editorial and rights review, and confirm the owner's pricing, pass benefits, refund terms and public contact information. Check hosted email, Paymob confirmation and reconciliation, AI access, backups and operational readiness separately. A local inbox or a simulated payment cannot verify provider delivery. College Board's [SAT structure page](https://satsuite.collegeboard.org/sat/whats-on-the-test/structure) returned HTTP 403 from this environment. The timing and counts here describe the SAT Studio simulation.

## Reporting and filtered practice

Base revision `7fce62b` on `dev-compined-workspaces` already included all 12 public routes, both workspace layouts and Help. Use the existing pages for reports. The role filter in Help and page search now lead to the same authorized destinations.

| Workspace | Search phrase | Expected behavior |
| --- | --- | --- |
| Student | Question Bank | Practice skill opens the card’s skill with the selected difficulty and a five-question limit. The available count excludes held items and ignores text search and page size. Set up practice still uses the broader filters. |
| Instructor | filtered gradebook | Clear filters resets the student, activity, submission and feedback fields together. The CSV follows the filters, including matches beyond the rows on screen. Unavailable selections are identified and empty results have no export action. |
| Parent | download progress report | Child Progress exports the selected learner’s shared data. In Assignment Overview, Submitted includes late work, matching the summary. Use the on-time or late filter to separate them. |
| Learning center | classroom report CSV | Reports distinguishes classrooms by instructor and branch. Without a current classroom grant, the page explains what is missing and keeps downloads disabled. The table groups records by instructor and the CSV has one row per shared class. |
| Administrator | daily activity | Platform Analytics uses the existing 30 days of aggregate events. Select 7 or 30 days to update the totals and expand daily counts by event type. Dates use UTC and include the current partial day. Counts cannot identify distinct users. |

The change preserves invitation-only registration, separate sharing grants, classroom-specific approvals, the entitlement checks on downloads, exam isolation and the closed checkout and community settings. Same-name instructor grouping already uses an opaque per-learner identifier. Only the file checksum for the bank query changed in the review register. The question inventory, answer keys and scoring are unchanged.

### Local validation of the reporting changes

- Node 24.22.3, Next.js 15.5.29 and Playwright 1.56.1. Typecheck, all 818 unit tests, production build, isolated API integration and local authentication with Chromium passed. The production dependency audit found no vulnerabilities. The source audit identified 11 advisory candidates.
- The client scan checked 150 browser assets against 1,539 protected explanations. The content register check passed with 2,046 records. The 144 missing legacy rights declarations still need human review.
- Both Chromium workers ran against isolated fixtures. The first core run stopped at a stale Help link count. The role menus now have 20 student, 5 instructor, 10 parent, 5 center and 5 administrator contextual Help actions. The resumed core checks and the other worker passed. Coverage included 12 public routes, 1,024 workspace viewport checks, both designs, keyboard navigation, scoped exports, permission withdrawal, the 98-question exam, compact exams, saved results, recovery and simulated billing.
- Screenshots included classroom reports, late work, the gradebook, Help and the Question Bank. At 320 px some admin totals touched their labels. After adjusting the layout, a fresh build, typecheck, asset scan and focused Chromium test passed. The test compared both periods with the analytics API, checked spacing at 320 px and checked page width at 320, 390, 820 and 1440 px.
- These checks do not establish hosted service availability. The family reminder date registry still needs reviewed dates. The private beta, community and checkout remain closed. College Board blocked the external timing check with HTTP 403. The exam checks cover the SAT Studio simulator.

## Finding family and classroom tools

The clean base was `41cc631`. It already had 12 public pages, including Help, pricing, privacy, terms and refunds. Its 68 menu positions cover the five account roles. Keep Help as the shared destination for instructions and support. A separate contact page would duplicate the configured contact and signed-in support requests.

| Workspace | Search in Help with **Only guides with links to my pages** selected | Destination |
| --- | --- | --- |
| Student | office hours | My Teachers |
| Instructor | guardian meeting | Sessions & Calendar |
| Parent | book family meeting | Study Calendar |
| Learning center | reserve room | Calendar |
| Administrator | actor reference | Permission Activity |

Use Enter to focus the first result, Space to expand it and Tab to reach its action. Page search also recognizes these terms. With the filter selected, unrelated shortcuts disappear. When a matching guide has no destination in the current menu, the filter can be cleared without retyping. A search with no matches suggests shorter terms. Narrow layouts stack the controls and wrap long labels. These styles apply only inside Help.

The families page and guides explain sharing expiry per guardian, separate permissions for results and meetings, and classroom-specific center grants. No changes to account data, educational questions, exam timing, authorization, storage or service configuration were needed.

### Validation from this base

- Node 24.22.3, Next.js 15.5.29 and Playwright 1.56.1. Non-incremental typecheck, all 818 unit tests, local authentication with Chromium, production build and browser asset scan passed. The scan checked 150 JavaScript assets against 1,539 protected explanations.
- The source audit reported 11 candidates for manual inspection. The production dependency audit reported zero vulnerabilities. The content packet check counted 144 legacy records without rights declarations. Human review remains open.
- The standalone API run passed. Chromium checked all 12 public pages, all 68 menu entries, 41 contextual actions across roles, and 1,024 student viewport combinations. Each role followed its new guide by keyboard. The tests distinguish a hidden result from a missing guide and check focus after clearing the filter.
- Visual inspection covered public Help at 320 px, the planner and Practice at 360 px, all five expanded guides at 390 px, tablet Help and families, and desktop public pages. The bank handed off a five-question Hard Math set with the selected skill. Two instructors with the same name remained distinct.
- Chromium completed the 98-question and compact exams, break recovery, numeric entry, planner persistence, backup recovery, classroom management and simulated EGP checkout, gifts and refunds. The isolated reminder tests used synthetic dates only.
- The proxy denied the College Board structure lookup. Simulator checks do not verify external pages. Hosted delivery, AI providers, merchant credentials, live callbacks and incident readiness require separate validation. Keep checkout closed pending approved prices, benefits and terms. The [Phase 5 acceptance record](PHASE-5-ACCEPTANCE.md) tracks the independent date review for exam reminders.

## Earlier Help and support review

This update starts at `5ec9c6a`. The current branch already has 12 public routes, 68 role menu entries, shared Help, the Question Bank handoff and private instructor grouping. It also includes the closed beta and two workspace layouts. No additional pages are needed. The public information pages now link directly to their relevant topic in [Help](../features/help/HelpCenter.tsx). The privacy and refund pages describe the existing request channel.

- Both top bars use the current role’s menu label and open Help directly. The Dynamic layout uses the shared navigation focus guard, so a delayed callback cannot pull focus back from the guide search field. On narrow phones the title sits above the tools and readable save status. Active exams keep their dedicated header.
- In Help, select **Only guides with links to my pages** to limit results to actions in your menu. The same role and destination checks control both the filter and the buttons. Clear the filter to read general guidance without losing the search text.
- Page search opens Settings for **change password** or **change email**. **Password reset** still opens Help for recovery. New guides cover sign-in details, switching workspace layouts and filing a request.
- **Support requests** opens the existing form and moves keyboard focus to it, including when no guide matches. Requests load on opening. The public page has no access to this form or its data. The existing case permissions, draft storage and independent review process still apply.
- The Question Bank explains text search alongside the filtered results once. Practice still takes the subject, topic, skill, difficulty and question limit. No changes were made to scoring, exam assets, access checks, email delivery or billing.

The Phase 5 record supersedes this earlier walkthrough for beta and trial acceptance. Checkout, public registration and community access stay closed.

### Local verification for this update

- TypeScript and all 792 unit tests passed. The production dependency audit returned zero vulnerabilities. The source audit listed 11 advisory candidates. The review packet check found 144 legacy records without rights declarations. These still need human review.
- The local authentication suite ran with Chromium and a private outbox. The production build passed. Its client scan checked 147 JavaScript assets against 1,539 private explanations. The isolated API suite passed, including consent withdrawal, account isolation, exam history, checkout retries and refunds.
- Both browser integration workers passed on the final build. Chromium checked all 12 public routes, 68 menu entries, 36 contextual guide actions across five roles, search and support access, 1,024 student viewport combinations, the full and compact exams and account, classroom, consent and payment workflows. Screenshot review covered 320–390 px phones, tablet and desktop, including both workspace designs and both themes.
- The preview test initially missed a radio control. Both preview checks now click the visible label and assert the selected radio and corresponding heading. The sandbox, absence of side effects and revoked-state checks remain in place.
- The network proxy blocked the live College Board format lookup. The existing format text was checked against the simulator. Recheck the external links before release. No hosted services or real orders were used.

## Previous reviews

This phase builds on [038cacb](https://github.com/abodulla/sat/commit/038cacbebc074e797705b72d6a55042910325c49) on `dev-compined-workspaces`. That revision already included Help, the public policy pages, the dashboard changes through `6c49ebe`, both student workspace designs and invitation-only signup. This review covers the combined product and the follow-up changes below.

## Classroom and Help follow-up on the combined branch

This update adapts the local dashboard work to [dae54bc](https://github.com/abodulla/sat/commit/dae54bc649681b0c8f08f170c86591a24bd241f9). That revision already handled classroom-specific alerts, partial notification failures, permission refreshes and the two student workspace designs. It also introduced released feedback summaries for parents. Those summaries are distinct from private notes and answers. No routes, providers, prices, storage formats, scoring or access rules changed.

| Area | What to check |
| --- | --- |
| Public site | Families can distinguish released summaries from private notes. Resources gives short exercises on evidence, transitions and checking an equation. Tablet cards keep permission labels readable. |
| Help | A guide can open a destination in the current role’s menu. Student recovery guides only offer settings to students. Public guides have no workspace actions. Existing search, support cases and keyboard shortcuts remain available. |
| Student | An alert scrolls the selected conversation into view on narrow screens. If access disappears, opening or refreshing that alert cannot mark a different classroom read. Notifications only loads approved classrooms. SAT Resources identifies the full simulation. |
| Instructor | Class Analytics shows all learners before optional suggestions. Each narrow row labels its own measures. Skill accuracy uses at least three graded answers per topic. |
| Parent | Assignment Overview clears the due date together with the search and status. An invalid date no longer shows results for an earlier date. Changing learner still resets the filters. |
| Center | Calendar counts the currently matching events. The existing reset and current-access checks still apply to scheduling and calendar export. |
| Administrator | Learning Centers explains how to find older accounts and removes repeated role tags and one-page navigation. Organization review and sponsored seats remain available. |

The [previous validation](https://github.com/abodulla/sat/actions/runs/51396109040) timed out waiting for an offline feedback save. The exact button text changed to **Save feedback and publish**. The test now uses that label and still checks the failed request, private draft recovery, a conflicting edit, explicit resolution and retry in both modes.

### Verification on the combined branch

- Typechecking, 787 unit tests, the production build, local authentication with Chromium and isolated integration passed. The source audit listed 11 advisory candidates. The client scan checked 146 assets against 1,539 private explanations.
- Chromium exercised all 12 public routes and five role menus, including keyboard navigation and the 31 role-specific links in guide answers. The test follows a search result in each workspace. It also checks parent filter clearing, classroom access lost between notification and thread, and the teaching calendar’s event count.
- The student layout matrix covered 1,024 combinations across both designs and themes. Screenshot review found the four SAT Resources tabs splitting words on phones. After switching to two columns, a fresh build passed a separate check of both designs at 320, 360, 375, 390, 410, 480, 540 and 580 px. The matrix now checks tab rows, text lines, width and minimum height on phones.
- The tests use temporary accounts and local services. The GitHub results for this revision must be checked separately from the previous run.

## Recovered workspace refinements

These changes adapt [e7a526a](https://github.com/abodulla/sat/commit/e7a526a4aa37e643f339868f5b47717abc0a4629) to the combined workspace. The original dashboard test results cover a different revision. Phase 4 acceptance remains separate.

| Area | Changes and boundaries |
| --- | --- |
| Shared navigation | Page titles take priority over matching keywords. Search includes display name, student snapshots, payment history and role-specific staff requests. A short landscape viewport scrolls the whole sidebar so the account controls cannot crowd out the menu. |
| Public pages and Help | Guidance walks through joining a classroom, requesting a family connection, reviewing answers, logging scores and choosing a recovery method. Word prefixes distinguish AI from email. Pressing Enter in the resend form uses the same address validation and verification endpoint as the button. |
| Student | Notifications open the requested classroom thread after checking the current list of approved rooms. A missing room does not cause another conversation to be marked read. Partial updates offer a retry. The exam catalog withholds empty history claims during loading or failure. The dashboard distinguishes logged scores from practice activity. |
| Instructor | Classroom results explain which responses count toward accuracy and separate missing work. The support table is keyboard scrollable on phones. |
| Parent | Progress separates recorded scores from practice accuracy. Filters show the matching assignment count only after the learner has shared assignment summaries. |
| Learning center | Opening management focuses the classroom name. Attendance requires a chosen learner, date and changed mark. Changing the learner or date clears the draft. A new classroom revision supersedes an older draft. A calendar filter for a classroom that is no longer shared blocks export until the selection changes. |
| Administrator | The center directory distinguishes accounts from verified organizations. Classroom counts adapt to the available width. The existing aggregate directory notice explains exclusions. |
| Recovery and billing | Snapshot buttons identify their dates. Closing a preview returns focus and clears typed confirmation. The payment return screen distinguishes a failed check, an unavailable reference and the order status reported by the provider integration. A failed lookup offers a refresh before another payment. |

## Navigation and consent follow-up

Commit `b89ab83` integrated `2aba5c6` into the combined branch. This follow-up completes the learner shortcuts, permission guidance and mobile Help layout. Invitation-only signup, the existing Help focus guard, permission expiry, live revocation and staff delegation remain in place.

- Public navigation scrolls on short screens and closes when keyboard focus leaves. Help brings matching guides forward and restores topics on Escape. Page search matches word prefixes and keeps keyboard selection distinct from hover.
- Student and instructor invitations identify the requester in confirmations. A failed check shows an error and retry without claiming the inbox is empty. Numeric assignment results require both assignment and score access.
- My Children links directly to the selected learner’s progress and, when shared, assignments. The destination checks the current permissions.
- A center connection permits proposals only. Losing the selected instructor leaves a draft intact and blocks submission until another instructor is chosen. Management controls require an active grant and the selected classroom.
- Security Center and Role Permissions share a five-role reference. Live service and administrator grant checks remain visible.

## Where to go

The public routes are `/`, `/digital-sat`, `/students`, `/teachers`, `/families`, `/resources`, `/about`, `/help`, `/pricing`, `/privacy`, `/terms` and `/refunds`. Help groups account recovery, personal study, consent and billing questions in one searchable place. It is linked from the public site and sign-in, and available from the sidebar, top bar and keyboard search in all five workspaces. Support links use the configured contact when available. A separate contact shell would duplicate that path.

| Role | Menu entries | Key changes |
| --- | ---: | --- |
| Student | 23 | Planner and calendar tasks open the intended practice section. The study agent puts the question field ahead of examples and identifies proposals needing approval. |
| Instructor | 13 | Classroom rosters have one clearable search. Enrollment, grading and feedback stay with the instructor. |
| Parent | 8 | Approved learner emails distinguish similar names. The overview separates unshared activity from zero sessions. Assignment summaries require separate consent. |
| Learning center | 9 | Classes identify the responsible instructor. Enrollment, scheduling, attendance and reporting explain the applicable approvals without repeating counts. |
| Administrator | 15 | Account lookup comes first. Manage moves focus to editing. Directory errors offer a retry and a partial approvals list is labeled. |

The 68 entries are role menu positions. Help is shared outside each menu. Signed-in destinations use the existing workspace router. Further breakdown into separate pages would duplicate tools already available from a task or its detail view.

## Content and interaction

- The public pages keep the independent study and score disclosures. They identify external resources, describe approved sharing and label examples. The pricing page retains the existing planned offers and closed-checkout notice. Repeated notices and duplicate mobile policy links have been removed.
- Help covers invitations, account recovery, full and compact exam timing, plan preview and application, and billing review. Enter or **Jump to first guide** focuses the first match. Topic links focus the destination. A delayed navigation action respects focus already moved into search.
- Page search accepts reordered words and punctuation. Escape returns focus to the launcher. Opening a page moves focus into the workspace. The shortcut stays inactive during a timed exam.
- The Question Bank already passed subject, topic, difficulty and skill into Practice. Its new `practiceTotal` counts matching questions before free-text search. For example, a search can show one result while the combined bank offers five hard probability questions for an eight-question limit. Changing a practice filter clears that estimate. Fresh-question rules stay in effect.

## Data boundaries

- The teacher list groups by the existing opaque per-student identifier and falls back to a single room per group when unavailable. Only approved rooms provide an entry button. Both enrollment paths use the center disclosure.
- Choosing a different family screen retains only the selected link ID in the account-keyed workspace. A failed consent fetch displays no learner details. The selector is reconciled to currently approved links.
- Profile & Settings keeps JSON and score exports, confirmed JSON imports and daily snapshot recovery together under Data & recovery. The two restore paths have different active-exam behavior. See [dashboard contracts](DASHBOARD-WORKSPACES.md).
- The [simulation blueprint](../lib/domain/exam-blueprints.ts) specifies two 27-question Reading & Writing modules of 32 minutes each and two 22-question Math modules of 35 minutes each. The 10-minute break brings elapsed time to 144 minutes. Session behavior, question content, answer keys and scoring are unchanged. The timed math tools and study calculator are separate.
- Staff status reads reject a mismatched account header, matching the workspace's account checks on submission and cancellation. Status can be refreshed after a failed load or while awaiting approval. Failed backup requests no longer show a false empty list or keep a stale restore preview.
- Provider credentials, local mailbox policy, approval authority, consent, checkout gates, billing records and callback verification are unchanged.

## Remaining launch checks

The [existing launch notes](PHASE-10-LAUNCH.md) document planned offers. The owner must confirm the offer, benefits, legal and refund wording, operating support address and fulfillment arrangements before any live opening. Paymob stays closed to live purchases. Confirm merchant access, hosted callback verification, reconciliation and refunds with authorized provider access before launch. A test order cannot grant live access.

Hosted verification, recovery and invitation delivery need a configured sender and authorized delivery test. AI coaching needs a configured provider and a live check. Hosted storage, restore drills, monitoring and operational readiness remain separate checks. Isolated fixtures use loopback services. They cannot establish production availability.

The Cloud network disallowed direct requests to the College Board and Khan Academy. The simulator numbers were checked against the implemented blueprint. Recheck [College Board structure](https://satsuite.collegeboard.org/sat/whats-on-the-test/structure), [Bluebook](https://satsuite.collegeboard.org/practice/practice-tests/bluebook) and the external resource links from an allowed network before publishing.

## Local checks for the combined follow-up

The initial transfer passed the full Chromium suite, including 1,024 student viewport checks and both exam lengths. Local authentication passed on retry after Chromium could not read one session response. The credential checks were unchanged.

After integrating the concurrent branch update, 706 unit tests, typechecking, the production build and isolated API integration passed. The source audit reported 11 advisory candidates. The exam scan checked 131 browser assets for 1,539 private explanations. Focused Chromium checks covered all five roles, including the two learner shortcuts, revocation during a pending report, consent cancellation with and without scores, instructor reselection and both mobile Help designs. Use the four GitHub validation jobs for the full check of the published revision.

## Earlier local evidence

Use the locked dependencies and Playwright setup in `.github/workflows/validate.yml`. All accounts, payment callbacks, messages, storage, AI responses and local mailbox data in these tests are disposable. Keep screenshots and logs outside the repository.

| Check | Local result |
| --- | --- |
| `npm run typecheck -- --incremental false` | Passed |
| `npm audit --omit=dev --audit-level=high` | No known vulnerabilities reported |
| `npm run audit:source` | Completed with 11 advisory candidates. No source was removed based on this scan. |
| `npm test` | 705 passed |
| `npm run test:local-auth -- --require-browser` | Passed 53 policy cases, HTTP and Chromium verification, resend and reset checks |
| `npm run build` | Production build passed without CSS compatibility warnings |
| `npm run verify:exam-bank-client` | 131 browser assets checked against 1,539 private explanations |
| `npm run test:integration` | Passed with isolated Redis, email, model and Paymob fixtures |
| Browser-enabled integration | Chromium recorded 1,024 student viewport checks across both designs and themes and exercised all 12 public routes. See the browser-acceptance job for the complete run on each revision. |

For browser acceptance set `SAT_BROWSER_TESTS=1` and point `SAT_TEST_ARTIFACT_DIR` at a temporary directory before running `npm run test:integration`. The page sweep covers public links, in-page anchors, role-specific navigation, light and dark themes, search and all 12 Help shortcuts. The deeper tests cover the 98-question and compact exams, personal records, restoration, classroom workflows, permissions and simulated billing.

The local signup test now verifies that signed-out recovery requests return 401 before the browser exercise. This also compiles the development route before the first timed request. The browser checks cover immediate keyboard use of guide search, a failed staff status request, a failed snapshot list and administrator directory retries. Both instructor roster views now offer **Clear search** after a search returns no students.

Visual checks included the family permissions page, signup, tablet Help, instructor classrooms, the planner, AI Study Agent, account recovery, long instructor names and a filtered Math practice setup. At 320 px the planner shows the week and checklist before supporting analysis. The filtered practice example retained its Math section, probability skill, hard difficulty and five matching questions.

## Earlier combined branch findings

The first page sweep found a mobile overflow in Score Progress. A populated results table expanded the page to 577 px at a 360 px viewport. The table now scrolls within its own labeled, keyboard-focusable region. Selecting Add to study plan from a completed exam opens the unscheduled task list, leaving the student in control of the date.

The student workspace tests recorded 512 viewport checks across AI Workspace and Dynamic Workspace in both themes, including switching designs with a question in progress. The browser checks used phone widths of 320, 360 and 390 px, an 820 px tablet, an 1100 px laptop and a 1440 px desktop. Screenshot review covered the family permissions preview, Help, classroom lists, all five overviews and a populated results table. At 320 px two instructors with the same long name remain distinct, with entry available only for an approved classroom. Browsers now load the existing SVG tab icon directly, avoiding a failed default icon request.

The browser tests also check the exact saved lesson attempt and removal of the last vocabulary card. They compare the complete learner record before promotion, after promotion and again after signing in. A stale test originally compared the final account against its state before the lesson.

## Dashboard branch verification history

The following results were recorded on `dev-v2-dashboard` before integration. See the combined branch’s validation run for results after integration.

Local checks used Node.js 24, the locked Next.js 15.5.29 dependencies and Playwright 1.56.1 with Chromium. See `.github/workflows/validate.yml` for the CI setup on Node.js 22. All accounts, payment callbacks, messages, storage, AI responses and local mailbox data in these tests are disposable. Keep screenshots and logs outside the repository.

| Check | Local result |
| --- | --- |
| `npm run typecheck -- --incremental false` | Passed |
| `npm run audit:source` | Completed with 11 advisory candidates. No source was removed based on this scan. |
| `npm test` | 478 passed |
| `npm run test:local-auth -- --require-browser` | Passed 53 policy cases, HTTP and Chromium verification, resend and reset checks |
| `npm run build` | Passed without the previous 11 CSS compatibility warnings. |
| `npm run verify:exam-bank-client` | 100 browser assets checked against 247 private explanations |
| `npm run test:integration` | Passed with isolated Redis, email, model and Paymob fixtures |
| Browser-enabled integration | Passed all page and workflow checks in Chromium, including the full 98-question and compact exams, resuming the break, numeric Math, completed results and study handoffs. |

For browser acceptance set `SAT_BROWSER_TESTS=1` and point `SAT_TEST_ARTIFACT_DIR` at a temporary directory before running `npm run test:integration`. The page sweep covers public links, in-page anchors, role-specific navigation, light and dark themes, search and all 12 Help shortcuts. The deeper tests cover the 98-question and compact exams, personal records, restoration, classroom workflows, permissions and simulated billing.

A targeted Chromium check repeated Escape, reopen and arrow-key selection four times in every role. The pointer moved over the search results between key presses. All 20 cycles preserved the keyboard selection. Role samples were checked for overflow at 320, 390, 540, 541, 640, 740, 768, 820, 1024, 1099, 1100 and 1280 pixels. The expanded center proposal stacks its fields at 320 px and uses both columns on tablet and desktop.

The full page sweep checked desktop (1440 px), tablet (820 px) and phones (320 and 360 px). Help and practice handoffs also ran at 390 px. The suite checked cross-page anchors, empty states, keyboard actions, role isolation, unavailable email, service errors, retries and refreshed permissions. It reported no uncaught page errors or page overflow. Screenshot review covered the public pages and account wizard, all five role overviews, Help, narrow score history, a filtered practice set and two instructors with the same long name.

The first visual pass at 320 px showed the weekly agenda occupying four rows before the checklist. The new layout shows a single week with details for the selected date. Browser checks exercise day selection, returning to today and keyboard focus on the plan builder. Another check caught an incorrect selection after reopening page search. The launcher resets the query and selection together, and pointer movement no longer changes the keyboard selection.

## Mobile follow-up

[GitHub validation for 7a9efd6](https://github.com/abodulla/sat/actions/runs/50666159738) caught horizontal overflow at 320 px. With populated records, Messages was 343 px wide and Notifications was 346 px wide on that runner. The conversation header and notification actions now wrap. The notification body can shrink below its preferred width. The page checks wait for loaded actions and verify every button in the thread and alert actions fits the phone viewport.

Local Chromium checks on both populated views found no page overflow from 320 through 1440 px. A separate 320 px check used a wider font and increased letter spacing. Both pages stayed at 320 px with the actions on screen.
