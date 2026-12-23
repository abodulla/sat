# SAT Studio platform audit

> **Branch policy:** Historical implementation branches and validation results in this document are evidence only. All current development and pushes must use `dev-compined-workspaces` exclusively; never push or merge into another branch. See [AGENTS.md](../AGENTS.md).

## Phase 1 completion review on `dev-compined-workspaces`

The review starts at `021ded68895078b0bfda747990e1e17da30b4d8a` and reuses the [97-entry feature inventory](./PHASE-1-FEATURE-INVENTORY.csv). The inventory and historical counts below describe the original cleanup. The current branch also includes four launch routes and subsequent role navigation changes.

| Surface | Current review and regression coverage |
| --- | --- |
| Public site | Reviewed Home, Digital SAT, Students, Teachers, Parents & centers, Resources, About, and Help, plus Pricing, Privacy, Terms, and Refunds. Chromium checks route responses, headings, internal links and anchors, editorial controls, Help search, login and registration entry, mobile menu keyboard behavior, both public palettes, and reduced motion. The planned pricing screen has no purchase control. |
| Student | The role menu has 23 destinations plus Help. The platform suite traverses those destinations on desktop and mobile with both themes. Dedicated student workspace coverage exercises the two presentations and uses the existing account and classroom APIs. |
| Instructor | The role menu has 13 destinations plus Help. Reviewed enrollment, assignments, materials, assessments, gradebook, rubrics, reports, private messaging, and center approvals. The API fixture exercises authoring, submission, access checks and feedback persistence. The browser opens Lesson Materials and opens and sends a private message in the fixture classroom. |
| Parent | The role menu has eight destinations plus Help. The review traces invitations and revocation through the consent API, individual progress and separate classroom assignment sharing, and gift eligibility through the isolated billing provider. Chromium checks the connected-child entry through search and the Overview loading, error and retry states. |
| Learning center | The role menu has nine destinations plus Help. Isolated scenarios cover per-classroom instructor consent, enrollment disclosure, attendance, schedule, roster and report exports, and revocation. Chromium checks the Calendar Sessions filter and its export, along with Overview loading, error and retry. |
| Administrator | The role menu has 15 destinations plus Help. Reviewed account and role lookup, staff approvals, directories, backups, security and integrations, and billing controls. Existing tests exercise primary-admin restrictions, queue continuation, current role resolution, provider fixture diagnostics, and refresh on the analytics endpoint. |

### Issue resolution

| Finding | Resolution and evidence |
| --- | --- |
| The original audit listed the separate center Sessions page, role navigation on refresh, and bounded staff queue as open work. | The target branch already includes the Sessions-only Calendar filter with matching export, role-validated `view` URLs for refresh and browser history, and a staff queue continuation control with server-side role checks. Browser acceptance checks refresh, Back, Forward and restricted destinations. API integration exercises the queue past both a full results page and a 250-entry scan. [Account and workspace fixes](./CODEX-HANDOFF.md) |
| The instructor inbox did not pass the originating account to classroom message reads and sends. It also stored the displayed thread independently of the selected student. | Both instructor inbox entry points pass the page's account ID. Inbox reads, thread reads and replies carry it, and thread reads identify intentional receipt updates. Responses are scoped to the selected student, superseded reads are cancelled, and a queued poll cannot replace a newly sent reply. The browser regression checks the request context and performs a real open-and-reply flow against the isolated classroom. [Instructor inbox](../features/classrooms/ClassroomMessagesPanel.tsx) · [Chromium platform suite](../scripts/test-platform-pages-browser.mjs) |
| Re-selecting the active teaching classroom cleared the rendered room and left its inbox unavailable. | The selector keeps the loaded room when its ID is unchanged. Chromium re-selects the classroom before opening the thread and sending a reply. [Teaching classroom selector](../features/classrooms/ClassroomWorkspacePage.tsx) · [Chromium platform suite](../scripts/test-platform-pages-browser.mjs) |
| The original audit recorded text search limited to loaded questions and incomplete launch-policy and support entry points. | Question Bank now searches the active catalog through its API. Pricing and policy pages exist, and Help can display the configured support mailbox. Upcoming public launch still requires owner review of the terms and contact. [Content verification](./PHASE-3-EDUCATIONAL-CONTENT.md) · [Launch configuration](./PHASE-10-LAUNCH.md) |
| The original audit found incomplete rights declarations on legacy bank items. | New practice uses the authored active catalog. Historical questions remain available for existing attempts, assignments, and review. Independent educator and provenance review remains a content-release gate. [Educational content record](./PHASE-3-EDUCATIONAL-CONTENT.md) |

Production-like integration uses disposable accounts and isolated Redis, email, AI and billing fixtures. The required command and GitHub Actions results determine the final verification status. Hosted mail delivery, storage recovery, payment settlement and model quality require separate staging evidence. The planned price, benefits, support mailbox and public policy text require owner approval before paid launch. [Staging setup](./STAGING-SETUP.md) · [Launch configuration](./PHASE-10-LAUNCH.md)

## Historical platform audit

6 December 2026 · Development branch `dev-v2-dashboard` · Starting revision `1513872`

The largest content gap is the practice bank. The 120 stored multiple-choice questions pass the platform’s structural checks, but none has the item-level authorship or permission declaration its governance report looks for. The most consequential interface gaps were an instructor curriculum made of topic buttons that discarded the selected topic, duplicate family and staff workflows, and administrative refresh controls that fetched the wrong report.

The [feature inventory](./PHASE-1-FEATURE-INVENTORY.csv) has **97 entries**. Each row identifies the audience, destination, available controls, evidence, page decision and implementation file. Filter it by audience to review one dashboard. The inventory covers learner-facing and staff-facing workflows, including actions below the navigation level.

## Coverage

| Surface | Before cleanup | After cleanup | What was checked |
| --- | ---: | ---: | --- |
| Public URLs | 8 | 8 | Home, Digital SAT, Students, Teachers, Parents & centers, Resources, About and Help. Header, footer, in-page links, page entry and responsive layout. |
| Student sidebar | 24 | 24 | Practice, exams, learning content, planning, progress, classrooms, communication, consent, billing and profile. |
| Instructor sidebar | 13 | 13 | Classroom operations, materials, question authoring, assignments, feedback, private messages, announcements and center invitations. |
| Parent sidebar | 9 | 8 | Learner selection, invitations and consent, progress, calendar, assignments, notifications, gifts and settings. |
| Learning-center sidebar | 10 | 10 | Instructor connections, enrollment, management proposals, rosters, scheduling, attendance, reports, exports and settings. |
| Administrator sidebar | 16 | 15 | Accounts, permissions, staff requests, directories, governance, diagnostics, activity, billing and settings. |

The 70 signed-in menu entries are counted once per role. Multiple roles use the same URL and can have their own Overview or Settings. The remaining 19 inventory rows cover account entry, shared Help and navigation, two student utility screens, exam and classroom detail, recovery, coaching and payment return. The authenticated inventory derives from [role navigation](../features/studio/navigation.ts) and the [workspace renderer](../components/templates/WorkspacePageContent.tsx).

## Controls and content changed

| Where to reproduce on the starting revision | What happened | What changed |
| --- | --- | --- |
| Instructor → Lessons & Courses → Assign beside any topic | Every button opened the same classroom activities view. Neither the topic nor a lesson reached the assignment composer. | Replaced the curriculum cards and repeated buttons with **Lesson Materials**. Instructors can upload, download and remove files for the selected class. Assignments & Quizzes remains the place to create assessed work. |
| Instructor → Messages | The screen contained class-wide announcements. Reading or replying to a private message required finding the inbox inside the full classroom. | Added the existing private inbox to Messages alongside announcements. The inbox is scoped to the selected class. |
| Admin → Platform Analytics, Integrations, Database Reliability, Backup & Recovery, Learning Centers, Classroom Directory or Content Governance → header Refresh | The header fetched the admin overview. Each report had a separate control that actually refreshed its data. The informational role guide also fetched the overview to show static text. | Removed the misleading control and overview request from those screens. Security Center and Permission Activity retain a working header refresh. Role Permissions renders its five-role reference directly. |
| Admin → User Management → look up a parent or learning center | The role selector omitted the account’s current role. It could visually show Student while the loaded account still held its original role. | The selector displays the current parent or center role. The role-change flow uses the existing server-supported transitions. |
| Admin → Instructor Approvals, Admin Approvals or User Management | Three screens mounted the same staff queue. Two names implied different filters. Dashboard review buttons opened User Management. | Consolidated review and decisions in **Staff Approvals**. The dashboard and account manager lead there. The server continues to determine which requests each administrator may see and decide. |
| Parent → My Children or Connection Requests | Both entries rendered the same invitation form, statuses and actions. The overview also repeated links to the same destination. | **My Children** owns invitations and consent management. Notifications, billing and search lead to it. Removed redundant overview shortcuts. |
| Student → Overview → Today’s study plan | Both actions opened the planner. The implemented 60-minute suggested session had no incoming navigation action. | **View suggested session** opens the recommendations. **Open study planner** opens the checklist. Record SAT Score remains reachable from Score Progress. |
| Public home and student study guide | The exam sign-in button led to the default dashboard. Role cards repeated the audience guides, the final banner repeated account entry, and the study guide referred to older menu names. | Removed the misleading sign-in shortcut, linked directly to the audience guides, and made the last section lead to Resources and Help. Updated names for Practice, Calendar and Score Progress. |
| Practice bank → Geometry & Trigonometry or Standard English Conventions | Reworded copies could be selected as fresh items. Two math pairs used the same measurements and calculation. Three grammar items used virtually the same singular “collection of …” construction. | Retired four redundant IDs from new selection. Their original answer keys remain available for existing attempts, assignments, tutoring context and history. |

The clickable controls in each row were traced to the rendered component or handler. The browser suite also exercises individual actions listed under Verification. Navigation or a successful page load alone gives no evidence that a real payment settled or an email arrived.

## Content inventory and review

| Built-in multiple-choice bank | Result |
| --- | --- |
| Stored items | 120, comprising 62 Reading & Writing and 58 Math |
| Available for new selection after cleanup | 116, comprising 60 Reading & Writing and 56 Math |
| Existing records retained for grading | All 120, including the four retired IDs |
| Automated integrity checks on the stored bank | Zero duplicate IDs, blank prompts, invalid option sets, out-of-range answer keys or missing explanations |
| Exact repeated items | Zero when comparing normalized passage, prompt, options and section together |
| Rights metadata | 0 of 120 carry a recognized item-level declaration. Authorship must be established from source records. |
| Depth | Hard Algebra and Easy Advanced Math each have one active multiple-choice item. An eight-question filtered request cannot provide eight distinct items in either combination. |

For the repeated geometry problems, the canonical IDs are `m11` and `m12`. The retired variants are `math-extended-041` and `math-extended-042`. For the agreement exercise, `rw09` remains active and `rw-extended-011` and `rw-adaptive-005` are retired. Other numerical variants were left available when they used different values. The scored bank, integrity checks and numeric-entry exam set are separate sources. This review did not certify the academic difficulty or pedagogical accuracy of every item. [Stored bank](../lib/questions.json) · [Governance checks](../lib/domain/content-governance.ts) · [Numeric-entry items](../lib/domain/math-response.ts)

## Page decisions

| Decision | Destination | Reason and completion condition |
| --- | --- | --- |
| Keep | All eight public routes | Digital SAT explains the test, Students and Teachers explain workflows, Families explains consent, Resources points to study materials, Help answers operational questions, and About explains the product. Home links to the relevant next step. |
| Merge now | Connection Requests into My Children | One form, one status list and one set of actions. The existing search phrase still finds the destination. |
| Merge now | Both approval pages into Staff Approvals | One server-filtered queue covers both request types. User Management remains responsible for account lookup and profile changes. |
| Repurpose now | Lessons & Courses as Lesson Materials | Private file sharing is available today. A sequenced course or lesson-authoring product would need its own content model and publishing workflow. |
| Merge next | Center Sessions into Calendar | Both use the same schedule, filters and ICS export. Add a visible “Sessions only” filter and test that the exported file respects it before removing the separate menu entry. |
| Keep | Practice and Question Bank, Gradebook and Feedback, Messages and Notifications | Starting a drill differs from finding a question. Reviewing a grade differs from writing feedback. A conversation needs a reply action while an alert needs a destination. |
| Keep | AI Study Tutor and AI Study Agent | The tutor answers questions about a skill or completed question. The agent reads study evidence and proposes work for the student to review. |
| Add before a paid launch | Privacy and Terms / prepaid-pass terms | Publish owner-reviewed information about learner data, sharing, support, pass duration, benefits and refunds. Link the approved pages from account entry and billing as appropriate. |
| Extend Help | Human support contact | Add a monitored channel and instructions for account or payment problems when the operator confirms the contact and who handles it. A separate Contact page can wait. |
| Defer | Public pricing, a separate FAQ and a course catalog | Use the existing billing catalog once prices and benefits are approved. Searchable Help already covers common questions. A public course catalog needs actual published courses. |

## Open work in priority order

| Priority | Finding | How to close it |
| --- | --- | --- |
| Before broad content release | Rights metadata is missing across the built-in bank. Some topic and difficulty combinations have too little variety for repeated fresh practice. | Reconcile authorship or permissions per item. Record the evidence and review decision. Have an SAT content reviewer check accuracy, distractors and difficulty, starting with thin Math combinations. |
| Before enabling paid checkout | Prepaid purchase, parent gifts and reconciliation are implemented against a provider fixture. No live merchant transaction was made during this audit. Purchase records a fixed-term pass. Benefit text alone does not implement premium feature restrictions. | Confirm the EGP catalog, deliverable benefits and support/refund process. Verify a provider-approved test checkout, receipt and refund on the intended host before enabling sales. |
| Before relying on hosted services | Email verification and reset, AI answers and lessons, file storage and snapshot recovery were exercised locally or with fixtures. Hosted delivery, model behavior and infrastructure recovery are separate evidence gaps. | Use designated staging accounts for an inbox-delivered verification and reset, a provider-backed tutor and agent session, an authorized file round trip and an isolated restore drill. Record the outcome of each. |
| Operations | The staff queue inspects up to 250 indexed accounts and returns up to 25 pending requests. The interface can indicate more results without offering a next page. | Add server-side continuation and pagination, then verify an authorized reviewer can reach an older pending request beyond each boundary. [Queue implementation](../lib/server/staff-requests.ts) |
| Navigation | Most workspace pages live in component state. Browser Back and refresh do not reliably return to the same workspace view. | Add role-validated navigation state and test reload, Back, Forward and role changes. Specify how unfinished practice should be resumed or discarded. [Navigation controller](../features/studio/useStudioController.ts) |
| Discovery | Question Bank text search applies to loaded items. Users looking for a particular question may need to load more. | Decide whether to offer full-bank text search. If selected, verify matching and pagination together, with answer keys excluded from the response. |
| Content support | Families have self-service guides, but no published escalation channel. Commercial and privacy details also await owner input. | Add the approved content described in Page decisions and exercise the links from Help, account entry and checkout. |

## Verification

The development build ran on localhost with disposable accounts for all five roles. Desktop and mobile checks exercised both light and dark workspace themes. The test accounts and provider fixtures were disposable.

| Check | Evidence |
| --- | --- |
| Public navigation | All eight routes at widths 320, 360, 820 and 1440 px. Same-site link destinations, page anchors, header and footer links, Help search, clear, article expansion and account-help entry. |
| Role screen coverage | Every one of the 70 sidebar entries and role-specific Help in Chromium at desktop and mobile widths and both themes. Expected headings, horizontal overflow and uncaught browser errors checked. |
| Targeted control checks | Daily-session and record-score entry, Question Bank filters into Practice, instructor lesson files and private inbox, parent connection search, correct current role in account lookup, staff queue link and analytics refresh hitting its own endpoint. |
| Student and teaching workflows | Full 98-question and compact exams, numeric entry, timer/break recovery, results, archived mistakes, planner persistence, feedback and rubric editing, enrollment, classroom files and private messages. |
| Consent, institutions and billing | Instructor classroom approval, student disclosure, enrollment, attendance, calendar and report exports, revocation, parent gifts, checkout recovery and receipt/refund fixtures. |
| Accounts and learning services | Local registration, verification, recovery and session invalidation in Chromium. Isolated API scenarios cover student records, save conflicts, tutor and agent interactions. |
| Outbound study resources | Nine distinct College Board and Bluebook URLs returned HTTP 200. The Khan Academy address timed out from the runner. Its exact SAT prep destination was confirmed in the provider’s indexed page. [Khan Academy SAT prep](https://www.khanacademy.org/test-prep/digital-sat) |
| Build and regression | Type checking, 449 unit tests, the production build and the private asset scan passed. The browser-enabled integration run uses the same production build. |

Run these commands in a checkout with dependencies, Playwright and Chromium installed.

```sh
npm run typecheck -- --incremental false
npm run audit:source
npm test
npm run test:local-auth -- --require-browser
npm run build
npm run verify:exam-bank-client
SAT_BROWSER_TESTS=1 npm run test:integration
```

The advisory source-usage scan flags `ProgressBar` and `FilterBar` as components without incoming imports. Neither is visible page content. The evidence covers navigation, source-traced controls and the listed end-to-end journeys. Hosted email, payment, AI and recovery checks remain open.
