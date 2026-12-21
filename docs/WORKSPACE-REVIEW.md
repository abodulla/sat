# SAT Studio workspace review

The latest review started from `296d032` on `dev-v2-dashboard`. The clean checkout at `1513872` fast-forwarded to that revision before edits. Help, the local email outbox, role-aware navigation, the Question Bank handoff, opaque teacher grouping and the four launch pages were already on the branch.

## Navigation and consent follow-up

[The preceding validation run](https://github.com/abodulla/sat/actions/runs/50677416662) failed when pressing Enter in Help did not leave focus on the password guide. Shell navigation used to schedule a focus change for the next animation frame. It now focuses the destination during the render commit, after the mobile drawer releases the page. The browser check verifies focus immediately and again after a frame, then opens the guide with the keyboard without refocusing it.

The public menu scrolls in landscape and closes when keyboard focus leaves it. Page search matches word prefixes, so “sign in” no longer finds “assignment”. Keyboard selection and hover have distinct styles. Help moves matches directly below search, treats punctuation-only queries as empty results and restores shortcuts and topics on Escape.

| Workspace | Change |
| --- | --- |
| Student | Parent Connections shows what a parent receives. The confirmation names the account and distinguishes sharing progress alone from also sharing assignments. Page search finds the diagnostic, assignment sharing and JSON export. |
| Instructor | Center Invitations separates shared class summaries from approval to manage a particular classroom. A failed invitation check no longer shows an empty inbox for instructors or students. |
| Parent | My Children opens the selected learner’s progress directly. The assignment shortcut appears only with separate sharing permission. The destination fetches the current permissions again. |
| Learning center | A proposal requires an explicit instructor choice. If the connection disappears, the form keeps the draft and blocks submission until another selection. Management controls require both a connected instructor and an active approved classroom. Server checks remain in force. |
| Administrator | Security Center and Role Permissions share the same five-role reference. Storage and administrator grant status still come from the signed-in account’s live checks. |

The public families page and Help now cover study dates, latest results, the separate assignment fields and the student enrollment disclosure. The permissions shown in the UI follow the [progress summary](../lib/domain/consent-links.ts), [classroom summaries](../lib/domain/consent-summaries.ts) and [managed classroom fields](../lib/domain/center-management.ts). No permissions, scoring rules, providers, prices or checkout flags changed.

## Where to go

The public routes are `/`, `/digital-sat`, `/students`, `/teachers`, `/families`, `/resources`, `/about`, `/help`, `/pricing`, `/privacy`, `/terms` and `/refunds`. Help groups account recovery, personal study, consent and billing questions in one searchable place. It is linked from the public site and sign-in, and available from the sidebar, top bar and keyboard search in all five workspaces. Support links use the configured contact when available. A separate contact shell would duplicate that path.

| Role | Menu entries | Key changes |
| --- | ---: | --- |
| Student | 23 | A single row of dates keeps the checklist near the top on phones. Practice shows how many questions match a bank selection. The header shows local or cloud save status even on narrow screens. |
| Instructor | 13 | The overview lists outstanding enrollment and feedback work, offers a first step for empty accounts and shows one loading or retry message. |
| Parent | 8 | Details follow the selected learner. Notifications distinguish progress access from separately approved assignment summaries. Family totals are labeled. |
| Learning center | 9 | Existing classes precede the proposal form. The overview explains the separate approvals for a connection and management of a new class. |
| Administrator | 15 | Staff review reflects the current administrator’s authority. Role changes explain the requested destination, including the loss of permissions on a switch to Student. |

The 68 entries are role menu positions. Help is shared outside each menu. Signed-in destinations use the existing workspace router. Further breakdown into separate pages would duplicate tools already available from a task or its detail view.

## Earlier Phase 2 follow-up

- Public guidance now describes the simulator’s timing and the actual steps for enrollment, staff approval and optional assignment sharing. Help adds full and compact timing, schedule setup and refund review. Enter and **Jump to first guide** focus the first match. Help actions, the top bar and the sidebar move keyboard focus to the selected workspace page.
- Student tasks for Math previously opened mixed practice. Calendar and Study Planner now share both section choices, and Practice preserves a section even when no single domain is selected. The Study Agent puts the editable request and provider disclosure ahead of suggested requests. A failed snapshot list no longer claims that the account has no backups.
- Instructors have a single enrollment action and can clear a failed roster search or activity filter. Staff applicants can recheck status after a failure. A stale tab cannot cancel a replacement request using an earlier review. See [staff access and cancellation](DASHBOARD-WORKSPACES.md#staff-access-in-settings).
- Parents can distinguish learners by the email already used for each connection. Assignment guidance points to Study Calendar for personal task counts. Centers get the same distinction for instructor selection, a single set of enrollment and performance totals, and clearer instructions for managing approved classes.
- Administrator account lookup comes first. Selecting a directory entry focuses the management form. A failed request shows a retry option, and the dashboard distinguishes an empty approval page from the end of the queue.

## Content and interaction

- The public pages keep the independent study and score disclosures. They identify external resources, describe approved sharing and label examples. The pricing page retains the existing planned offers and closed-checkout notice. Repeated notices and duplicate mobile policy links have been removed.
- Help offers common searches and keyboard access to matching guides. Topic links focus the destination. Account guidance covers expiring links, unavailable delivery, the private local mailbox and staff review. Recovery still warns about replacing edits and protecting private downloads.
- Page search accepts reordered words and punctuation. Escape returns focus to the launcher. Opening a page moves focus into the workspace. The shortcut stays inactive during a timed exam.
- The Question Bank already passed subject, topic, difficulty and skill into Practice. Its new `practiceTotal` counts matching questions before free-text search. For example, the current hard probability filter has one question even when the requested limit is eight. Changing a practice filter clears that estimate. Fresh-question rules stay in effect.

## Data boundaries

- The teacher list groups by the existing opaque per-student identifier and falls back to a single room per group when unavailable. Only approved rooms provide an entry button. Both enrollment paths use the center disclosure.
- Choosing a different family screen retains only the selected link ID in the account-keyed workspace. A failed consent fetch displays no learner details. The selector is reconciled to currently approved links.
- Profile & Settings restores access to JSON and score exports, confirmed JSON imports and daily snapshot recovery. The two restore paths have different active-exam behavior. See [dashboard contracts](DASHBOARD-WORKSPACES.md).
- The [simulation blueprint](../lib/domain/exam-blueprints.ts) specifies two 27-question Reading & Writing modules of 32 minutes each and two 22-question Math modules of 35 minutes each. The 10-minute break brings elapsed time to 144 minutes. Session behavior, question content, answer keys and scoring are unchanged. The timed math tools and study calculator are separate.
- The consent response for turning off assignment sharing now says which progress summary remains shared. The change only affects the message.

## Remaining launch checks

The [existing launch notes](PHASE-10-LAUNCH.md) document planned offers. The owner must confirm the offer, benefits, legal and refund wording, operating support address and fulfillment arrangements before any live opening. Paymob stays closed to live purchases. Confirm merchant access, hosted callback verification, reconciliation and refunds with authorized provider access before launch. A test order cannot grant live access.

Hosted verification, recovery and invitation delivery need a configured sender and authorized delivery test. AI coaching needs a configured provider and a live check. Hosted storage, restore drills, monitoring and operational readiness remain separate checks. Isolated fixtures use loopback services. They cannot establish production availability.

The Cloud network blocked the official College Board page and the environment configuration excluded both College Board and Khan Academy. The simulator numbers were checked against the implemented blueprint. Recheck [College Board structure](https://satsuite.collegeboard.org/sat/whats-on-the-test/structure), [Bluebook](https://satsuite.collegeboard.org/practice/practice-tests/bluebook) and the external resource links from an allowed network before publishing.

## Local evidence for the navigation and consent review

Local checks used Node.js 24, the locked Next.js 15.5.29 dependencies and Playwright 1.56.1 with Chromium. See `.github/workflows/validate.yml` for the CI setup on Node.js 22. All accounts, payment callbacks, messages, storage, AI responses and local mailbox data in these tests are disposable. Keep screenshots and logs outside the repository.

| Check | Local result |
| --- | --- |
| `npm run typecheck -- --incremental false` | Passed |
| `npm run audit:source` | Completed with 11 advisory candidates. No source was removed based on this scan. |
| `npm test` | 481 passed with no failures or skips |
| `npm run test:local-auth -- --require-browser` | Passed 53 policy cases, HTTP and Chromium verification, resend and reset checks |
| `npm run build` | Passed with the locked dependencies. |
| `npm run verify:exam-bank-client` | 100 browser assets checked against 247 private explanations |
| `npm run test:integration` | Passed with isolated Redis, email, model and Paymob fixtures |
| Browser-enabled integration | Passed all page and workflow checks in Chromium, including the full 98-question and compact exams, resuming the break, numeric Math, completed results and study handoffs. |

For browser acceptance set `SAT_BROWSER_TESTS=1` and point `SAT_TEST_ARTIFACT_DIR` at a temporary directory before running `npm run test:integration`. The page sweep covers public links, in-page anchors, role-specific navigation, light and dark themes, search and all 12 Help shortcuts. The deeper tests cover the 98-question and compact exams, personal records, restoration, classroom workflows, permissions and simulated billing.

The current sweep passed all 12 public routes, all five role menus and shared Help without reported page exceptions or horizontal overflow. Keyboard checks included the last public menu action at 640 × 320 and the Help disclosure in every workspace. The top bar was checked at 320, 410, 411, 540 and 541 px. Screenshot review covered 320–390 px phones, 820 px tablets and desktop, including the public pages, Help, Study Planner, settings, long pending invitations, a disconnected proposal instructor and administrator permissions.

The browser fixtures returned a failed invitation check followed by a successful retry. Cancelling approval left the request pending with or without optional assignment sharing. With two learners, only the learner who shared assignments had that shortcut. Removing the selected instructor left the class name intact and disabled submission until a new selection.

## Earlier browser findings

The earlier browser suite exercised 1440 px desktop, 820 px tablet and 320 and 360 px phone layouts. It also used 390 px for Help and practice handoffs. The navigation sweep reported no uncaught page exceptions or horizontal overflow. Screenshot review included public entry points, signup, Help, the weekly agenda, AI suggestions, filtered practice, profile conflicts, classroom management and account lookup. The first narrow settings capture showed duplicate cancellation confirmations. The revised page shows one role-specific message, checked in Chromium at 320 px.

New browser cases cover a failed snapshot listing followed by a successful retry, a staff request from submission through cancellation, administrator directory recovery, and both section-wide practice choices. The API suite also rejected a stale cancellation after a replacement request. One repeat local-auth run timed out loading the registration page during concurrent checks. Running the same command with less contention passed without changing the timeout or assertions.

## Earlier navigation and layout checks

A targeted Chromium check repeated Escape, reopen and arrow-key selection four times in every role. The pointer moved over the search results between key presses. All 20 cycles preserved the keyboard selection. Role samples were checked for overflow at 320, 390, 540, 541, 640, 740, 768, 820, 1024, 1099, 1100 and 1280 pixels. The expanded center proposal stacks its fields at 320 px and uses both columns on tablet and desktop.

The full page sweep checked desktop (1440 px), tablet (820 px) and phones (320 and 360 px). Help and practice handoffs also ran at 390 px. The suite checked cross-page anchors, empty states, keyboard actions, role isolation, unavailable email, service errors, retries and refreshed permissions. It reported no uncaught page errors or page overflow. Screenshot review covered the public pages and account wizard, all five role overviews, Help, narrow score history, a filtered practice set and two instructors with the same long name.

The first visual pass at 320 px showed the weekly agenda occupying four rows before the checklist. The new layout shows a single week with details for the selected date. Browser checks exercise day selection, returning to today and keyboard focus on the plan builder. Another check caught an incorrect selection after reopening page search. The launcher resets the query and selection together, and pointer movement no longer changes the keyboard selection.

## Mobile follow-up

[GitHub validation for 7a9efd6](https://github.com/abodulla/sat/actions/runs/50666159738) caught horizontal overflow at 320 px. With populated records, Messages was 343 px wide and Notifications was 346 px wide on that runner. The conversation header and notification actions now wrap. The notification body can shrink below its preferred width. The page checks wait for loaded actions and verify every button in the thread and alert actions fits the phone viewport.

Local Chromium checks on both populated views found no page overflow from 320 through 1440 px. A separate 320 px check used a wider font and increased letter spacing. Both pages stayed at 320 px with the actions on screen.
