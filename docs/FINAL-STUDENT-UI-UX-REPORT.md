# SAT Studio student UI and acceptance

**December 31, 2026 release candidate · Draft review**

The goal action that blocked the diagnostic is back on Overview. This report covers the isolated design branch. The branch includes authentication PR #47 and the five-role workspace update at `01be942`. Final sign-off still requires confirmation of the remaining learning scope and a verification pass on the approved release revision.

| Reference | Revision |
| --- | --- |
| Repository | [abodulla/sat](https://github.com/abodulla/sat) |
| Original incident baseline | [`dev-compined-workspaces` at `680ef0d`](https://github.com/abodulla/sat/commit/680ef0d0f68633a74194823aef35b44338f76cf0) |
| Integrated authentication baseline | [`dev-compined-workspaces` at `b1d25c4`](https://github.com/abodulla/sat/commit/b1d25c48ffa5933a5f2429d885ce214416409bf4) |
| Latest integration baseline | [`dev-compined-workspaces` at `01be942`](https://github.com/abodulla/sat/commit/01be942b410e84d605c3d0c95160d51f1bd20256) |
| Presentation and browser tests | [`dev-final-student-design` at `246e259`](https://github.com/abodulla/sat/commit/246e2591ee8ff34fa19b0dd36f961c9266d08ffc) |
| Baseline incident | [Actions run 49614555051, browser job 152793009830](https://github.com/abodulla/sat/actions/runs/49614555051/job/152793009830) |

## Diagnostic repair and coordination

The failing browser test looked for **Set your SAT goal** before starting the diagnostic. The new-student dashboard offered the diagnostic and planner but had lost the route to the goal editor. The score card now opens the existing Profile & Settings editor. After a student records a score the action reads **Edit SAT goal**. Recording a score and viewing history remain separate actions. After PR #47, the main path saves the goal through Profile & Settings. The original goal button is still exercised and must reopen the saved value.

- **Authentication owner** — Keep the registration payload, order, validation and verification handlers. Reuse [ScoreGoal](../features/studio/ScoreGoal.tsx) in the profile and keep the editable score range and optional section goals during signup. Use [StudyRoutinePreview](../features/studio/StudyRoutinePreview.tsx) for the selected weekly availability and [WorkspaceExperiencePicker](../features/studio/WorkspaceExperiencePicker.tsx) for the existing radio group. The roadmap is a read-only disclosure. Registration creates no approved calendar tasks.
- **Learning owner** — Preserve the goal, diagnostic and plan actions, the question IDs, existing answer handlers and graded review data. [StudentShortcuts](../features/studio/StudentShortcuts.tsx) passes existing page IDs to the shell. Timed work stays in the exam runner. Adding a new learning mode requires a real route and its access and data contracts.
- **Integration owner** — Reconcile the rendered markup in shared views when the learning changes land. Keep the owners' validation, callbacks, access checks and data writes. Check the diagnostic, week preview, first saved session and history against the resulting commit. Record the integration commit and the final release decision separately.

### Integration of authentication PR #47

[PR #47](https://github.com/abodulla/sat/pull/47) merged into the integration branch during this review. A disposable rehearsal identified three conflicts. The design branch then incorporated the integration merge without modifying the integration branch.

| Shared file | Resolution |
| --- | --- |
| `components/Studio.tsx` | Kept the conditional `RoadmapReview` and its access checks alongside `AppearanceSettings`. Passed through the device theme choice and storage status. |
| `features/studio/views/AuthView.tsx` | Kept tab recovery, validation, linked sign-in, editable range, optional section goals, date clearing, import and learning preferences. Used a single read-only weekly summary and roadmap disclosure. The signed-in welcome screen retains the personalized proposal and actual plan access. |
| `features/studio/hybrid-auth.css` | Preserved range, import, setup grid and welcome rules alongside the focused card, sticky timeline, responsive and keyboard styles. |

The combined local authentication suite covers section-goal validation, the welcome roadmap, appearance and plan benefits, then continues on the same account through study, review, password reset and session invalidation. The two diagnostic entry paths have separate assertions. No real external identity provider or live service was exercised.

### Five-role workspace update

The earlier [hosted run on the design branch](https://github.com/abodulla/sat/actions/runs/49641790201) passed security, build and browser acceptance against `b1d25c4`. While it ran, the [five-role workspace update](WORKSPACE-REVIEW.md) landed on the integration branch. The results below come from a fresh local run after reconciling that change.

The homepage keeps the current practice and timed exam description. The student FAQ explains the optional diagnostic and score history. Search keeps the new page-only wording, keyboard shortcuts and result announcements. The scores table retains the named, keyboard-scrollable region and a separate accessible table name. The existing data recovery controls, consent checks, study calculator and lesson persistence paths remain intact.

## Design audit and decisions

| Observed problem | Design decision |
| --- | --- |
| A promotional column, decorative sculpture and repeated copy competed with the signup form. A small phone squeezed all six labels into the rail. | Center the form, keep the existing branded background and separate the sticky timeline from the fields. On narrow screens show one active step name. Preserve the named step controls and back navigation. Stack role cards and academic fields as room decreases. |
| A target looked like progress toward an achieved score. An empty dashboard showed an empty score meter. | Use an editable 400–1600 range at signup, a numeric target scale in Settings and the verified account’s entered values on the welcome roadmap. Omit the progress meter when there is no test. Display a planned exam date only when present and current. |
| The two shells needed to share controls without losing their identity. | Preserve Midnight Navy and the existing type scale. AI uses an indigo study recommendation, grouped sidebar and rounded panels. Dynamic uses compact area tabs, breadcrumbs, smaller radii, green emphasis and a denser grid. Both use the same destinations, data and permissions. |
| Important actions were difficult to locate in long pages. | Use a single section heading, descriptive buttons, keyboard jumps in Settings and links from planning and Calendar to actual study tools. Search describes page navigation. The avatar names the account and its action. |
| Changing question position advanced apparent progress. Long passages and directions competed with the controls. | Count answered questions, distinguish selection, answer and current position without relying only on color, and constrain reading width. Keep directions in a scrollable, keyboard-focusable popover with Escape and focus return. Preserve the single break timer. |
| Graphs depended on color, and text links could be difficult to target. | Add series names, last-result values, fewer axis labels and a disclosure with exact results. Keep empty states, zero values, accessible timers and numeric ring summaries. Reuse CSS line and ring motion with reduced-motion rules. Use shared focus, spacing and control tokens and scoped loading placeholders. |
| Device theme and saved account customization had different persistence boundaries. | Offer Light, Dark and System in a device group. Watch device changes and explain when local storage fails. Keep account edits in an illustrative preview until saved. Retain server limits, disabled controls, lock explanations and conflict recovery. |
| Public copy implied a generic workflow. | Describe the optional diagnostic, timed exam, review and seven-day plan on the homepage and student page. Retain the existing previews and destinations. No new price, testimonial, outcome promise or checkout activation. |

## Browser evidence

These are real Chromium captures of isolated fixtures. Each pair uses the same viewport and initial state. Select an image to inspect it at full size. The screenshots document appearance. The interaction tests below check navigation, server responses, state changes and persistence.

| Surface | Before · integration | After · design branch |
| --- | --- | --- |
| Role selection, 1440 px | ![Two-column signup with promotional artwork](verification/final-student/signup-before.png) | ![Focused signup and separated stepper](verification/final-student/signup-after.png) |
| Role selection, 320 px | ![Crowded phone rail and narrow two-column roles](verification/final-student/signup-phone-before.png) | ![Single active step name and stacked roles](verification/final-student/signup-phone-after.png) |
| Academic profile, 1440 px | ![Stacked academic fields with the target below](verification/final-student/goals-before.png) | ![Paired optional fields and numeric SAT goal](verification/final-student/goals-after.png) |
| AI light, 1440 px | ![Empty AI account without goal action](verification/final-student/ai-dashboard-before.png) | ![AI score card with the restored goal action](verification/final-student/ai-dashboard-after.png) |
| Dynamic dark, 1440 px | ![Empty Dynamic account without goal action](verification/final-student/dynamic-dashboard-before.png) | ![Dynamic score card with goal and record actions](verification/final-student/dynamic-dashboard-after.png) |

| Routine preview from entered preferences | Scheduled break after Reading and Writing |
| --- | --- |
| ![Read-only roadmap before registration](verification/final-student/roadmap.png) | ![One countdown with Math locked until break ends](verification/final-student/exam-break.png) |

The combined signup journey also captured [section goals on a phone](verification/final-student/onboarding-section-goals-mobile.png), the [verified welcome roadmap](verification/final-student/onboarding-roadmap.png) and [plan benefits and appearance at 320 px](verification/final-student/onboarding-benefits-mobile.png).

## Coverage by destination

The layout matrix visits 32 destinations and subviews in AI light, AI dark, Dynamic light and Dynamic dark. Each receives eight width checks. The separate journeys below exercise nested interactions on representative combinations. They do not repeat every action at all eight widths.

| Area | Screens and states inspected |
| --- | --- |
| Entry and onboarding | Home, student marketing, sign-in, role choices, name and email, academic details, previous score, target and date, weekly availability, roadmap, workspace choice, password, verification, resend and reset. Verified welcome, schedule preview, appearance, plan benefits, comparison and next actions use the authenticated account. |
| Overview and daily plan | No prior activity, saved target, diagnostic recommendation, study tasks, weekly minutes, section accuracy, recent results, weak skills, classroom work and daily session actions. |
| SAT Exams | Catalog, latest library, launch setup, Reading and Writing passage, directions, question map, flagging, timer, exit and resume, break, Math entry, calculator, graphing and reference, results and completed review. |
| Practice and Question Bank | Subject cards, filters, timed and untimed setup, drill, Math topics, answer selection, streaks, save, explanation, diagnostic incomplete submission, graded result and practice review. A workspace switch preserves the current drill and unsubmitted selection. |
| Saved Questions and Mistake-to-Mastery | Saved list, filters and source question, reviewed mistakes, passage, recovery and prior attempts. |
| Lessons, vocabulary and resources | Concept library, lesson and quiz, vocabulary collection, creation and review, study guide, study calculator and official resources. Timed drills and challenge routing exist. Dedicated Question Rush, Masterclasses and cheatsheet previews are absent from this baseline. |
| Analytics and Score Progress | Empty and populated analytics, range and activity filters, line and donut summaries, score log, test records, archived sessions and saved diagnostic review. |
| Study Planner and Calendar | Weekly agenda, adaptive plan preview, explicit apply, existing manual work, completion, class schedule, study tool links and daily tasks. |
| My Classrooms, Assignments and My Teachers | List and room detail, teacher and enrollment, available work, quiz attempt, submission, interruption, feedback and grades. |
| Messages, Notifications and Parent Connections | Conversation list and thread, delayed messages across rooms, alerts and linked destinations, approval and parent disclosure. |
| AI Study Tutor and AI Study Agent | Tutor prompts, completed-work context, study guidance, plan denial and link to billing. AI responses use the isolated model fixture. |
| My Plan, Profile & Settings and Help | Benefits, comparison, account plan restrictions, appearance and reset, workspace picker, profile edit, stale-save conflict, data recovery, backup restore, guides and support links. Payment scenarios use isolated fixtures. |
| Cross-role regression | Student, instructor, parent, learning center and administrator menus in both themes. Separate checks cover instructor, center, classroom, access and account workflows. |

## Responsive and accessibility results

**1,024 of 1,024 layout checks passed** at 320, 360, 768, 820, 1024, 1100, 1440 and 1920 CSS pixels. The maximum horizontal overflow in either the document or the main content area was **0 px**. The matrix saved 280 viewport captures and recorded no uncaught page exceptions. See [results by destination](verification/final-student/matrix.md).

- A separate set of 35 renders covered goals, the open roadmap, workspace options, account security and sign-in at 320, 360, 768, 820, 1024, 1440 and 1920 px. Document and form widths fit in every sample. The Privacy and Terms links were shorter than 24 px in the first pass. Increasing them to 36 px fixed that finding. Sampled visible buttons, links, text inputs, selects and workspace radio labels measured at least 24 × 24 px on rerun.
- The layout assertion checks the document and main content against each viewport with a 2 px rounding allowance. It also checks the AI tablet title, Dynamic dashboard panel overlap, mobile practice entry, sidebar and dialog bounds. Screenshots cover desktop and mobile for every row and all eight sizes for Overview.
- Keyboard checks include skip navigation, search, mobile drawer, workspace switcher, radio keys, Settings jumps, the roadmap disclosure and exam directions. Focus returns to the initiating control when dismissed. The checked jump targets must be visible and unobscured.
- Skip-link text measured **14.99∶1** in the four combinations. Workspace-switcher body text measured **15.65∶1** in light and **14.49∶1** in dark. The custom preview button must reach 4.5∶1. Settings actions are at least 44 px high and answer options at least 52 px. These are samples.
- Reduced-motion checks cover the signup transition, public motion, workspace navigation and customized appearance. Line and donut graphics retain their numbers when motion is disabled.
- A supplementary Playwright scan with axe-core 4.14.1 reported zero violations in 46 rendered desktop states at 1440 × 900. It covered signup and login plus Overview, Practice, Question Bank, Analytics, Planner, Settings, Calendar, Exams, Assignments, Study Agent and Score Progress across all four combinations. The scan used WCAG 2.0 A/AA, 2.1 A/AA and 2.2 AA tags. It ran outside the dependency tree on an empty test account. Automated results exclude manual checks and incomplete rules.

## Performance and verification

Next.js reported **277 kB** for the home route and **397 kB** on first load, compared with 275 kB and 395 kB on the new integration baseline. Shared first-load JS was 103 kB, previously 102 kB. No package, lockfile or animation library changed. These figures measure built JavaScript. No field performance data or Core Web Vitals measurements were collected.

The five pairs compare `01be942` with `246e259`. Welcome captures come from the disposable signup journey using the same combined UI. No verification links, passwords or live records are included.

The local environment used Node 24.22.3, Playwright 1.56.1 and cached headless Chromium on Linux. GitHub Actions uses Node 22. The full browser command uses a production build and disposable accounts. The existing workflow retains the complete artifact set for 14 days.

| Command | Local result |
| --- | --- |
| `npm ci --prefer-offline --no-fund --no-audit` | Installed locked dependencies using the local cache. Playwright was linked separately, as in CI. |
| `npm run typecheck -- --incremental false` | Passed. |
| `npm run audit:source` | Passed with 11 advisory unused-import candidates. No files removed. |
| `npm audit --omit=dev --audit-level=high` | Passed. Zero known vulnerabilities reported. |
| `npm test` | 503 passed, zero skipped. |
| `npm run test:local-auth -- --require-browser` | Passed 53 local-mail policy cases and the browser signup, verification, workspace switch, reset and invalidation checks. One verified account completed the 16-question diagnostic, generated and approved a plan, practiced five questions and reopened the saved diagnostic review. The test reads the saved records and verifies that the reported test is unchanged. |
| `npm run build` | Passed with existing Autoprefixer alignment warnings. |
| `npm run verify:exam-bank-client` | Passed. Checked 113 client assets against 247 private explanations. |
| `npm run test:integration` | Passed with isolated HTTP, storage, email, AI and payment fixtures. |
| `SAT_BROWSER_TESTS=1 SAT_TEST_ARTIFACT_DIR=/tmp/sat-browser npm run test:integration` | Passed. Includes the diagnostic regression, analytics loading and forced 503 then real retry, saved appearance after reload, plan denial, public and five-role navigation, role-specific welcome completion, JSON import, snapshot restore after reload, classroom and assignment recovery, a 98-question exam, break recovery and compact Math tools. |
| `git diff --check` | Passed. |

Pre-merge runs exposed a stale build, a missing selected state on the Math button after a Question Bank handoff, an analytics retry race and a read before the approved plan had saved. The selected class is back on the button. The tests now wait for a successful analytics response and the specific practice or plan snapshot, then read the persisted workspace. One sign-in timed out during concurrent compilation. The 30-second login check passed on rerun without a timeout change. A pre-merge commercial check also lost its Playwright link during a dependency refresh. The post-merge run used a separate dependency directory.

The artifact directory above is an example for reproduction. See [the browser workflow](../.github/workflows/validate.yml) for tooling and [the matrix test](../scripts/test-student-workspaces-browser.mjs) for specific assertions.

## Remaining issues and release checklist

- [x] Reproduce the cause of the original goal-navigation failure, restore its route and retain the original assertions.
- [x] Sync the merged authentication baseline and keep both routes to the saved goal editor.
- [x] Keep authentication rules, academic records, permissions, server routes and billing logic outside the presentation change.
- [x] Pass local validation on the combined authentication and five-role workspace baseline.
- [ ] Obtain and review the 23 screenshots and two recordings. They were absent from the available files. The network proxy returned HTTP 403 for the OnePrep home, features, analytics and study-planner references. Design decisions used the written brief and the application's own renders.
- [ ] Confirm the learning owner’s decisions on dedicated learning modes and recheck welcome, comparison and plan access after the remaining changes land. Keep these destinations out of navigation until the workflows are available.
- [ ] Check representative devices with VoiceOver or NVDA and another browser engine. The Chromium checks do not certify WCAG 2.2 AA or every zoom level, locale or custom accent.
- [ ] Confirm approval and integration of the remaining academic work. Fetch the resulting release revision, reconcile any changed views, rerun the full five-role and student suites and inspect the new screenshots. Record the merge SHA and hosted checks before sign-off.

No production account, live payment, merge or deployment was used for this review.
