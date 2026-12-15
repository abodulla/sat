# Student workspace verification

The browser suite signs in with isolated fixture accounts. It checks student navigation, the content heading, browser errors, and horizontal overflow for both workspace designs in light and dark. The suite runs 1,024 viewport checks across 32 pages and subviews at 320, 360, 768, 820, 1024, 1100, 1440 and 1920 px. It saves desktop and mobile screenshots for every destination and subview, plus overview screenshots at all eight widths.

| Area | Verified by the rendered page matrix |
| --- | --- |
| Study | Overview, SAT Exams, Latest SAT Exams, exam setup, Practice Sets, Question Bank, Math topics, a timed drill, Lessons, Vocabulary, SAT Study Guide, Mistake-to-Mastery, AI Tutor, AI Study Agent |
| Progress and planning | Analytics, Score Progress, Log a score, Study Planner, Adaptive Study Plan, Daily Plan, Calendar, Saved Questions |
| Classrooms | My Classrooms, Assignments, My Teachers, Instructor Messages |
| Account | Notifications, Parent Connections, Plans & Billing, Profile & Settings, Help & guides |

The integration suite exercises workspace selection through registration, persistence across browser sessions, and switching without a route or theme change. Deeper browser checks cover unsubmitted Question Bank answers, the calendar task draft, saved study tasks after a refresh, adaptive plan proposals, unsaved profile fields, classroom context, and the exam journey. They capture the calendar editor, the adaptive plan preview, the profile draft, classroom details, and exam states. The switch touches an account preference. Fixture validations check that academic data and its revision are preserved and that nonstudent accounts cannot change the preference.

The accessibility checks exercise keyboard navigation and focus in both designs and themes. They check the skip link, search and its result focus, mobile drawer focus and Escape, workspace switching at 360px, and modal handling of the global search shortcut. Chromium checks reduced motion for the navigation and workspace dialogs. It measures text contrast for the skip link and workspace switch dialog against their rendered backgrounds. Accessible name assertions use Playwright role and label selectors.

## Rendered evidence

See the [student UI report](FINAL-STUDENT-UI-UX-REPORT.md) for the expanded matrix and current release checklist. The captures below document an earlier run.

GitHub Actions run #1372 passed all 512 viewport checks on commit `7437c8fa18cde2c9c5aa07833a91b54101534508`. The rendered skip link measured 14.99:1 contrast in both themes. Workspace switch dialog text measured 15.65:1 in light and 14.49:1 in dark. The comparison sheets below came from a separate Chromium run against the same production build, using a disposable student. [GitHub Actions run #1372](https://github.com/abodulla/sat/actions/runs/49561953072) · [Full matrix and screenshots](https://github.com/abodulla/sat/actions/runs/49561953072/artifacts/16892896222)

![Sixteen overview renders showing both workspaces in light and dark at 1440, 1100, 820 and 360 pixels.](verification/student-workspace-overview.png)

![Mobile navigation, the workspace picker and a Question Bank drill in AI and Dynamic Workspace, each in light and dark.](verification/student-workspace-mobile-interactions.png)

## Reproduce

Run `npm ci` to install the locked dependencies. Then install the Playwright Chromium version used in [GitHub Actions](../.github/workflows/validate.yml) and run the checks below.

```sh
npm run typecheck -- --incremental false
npm run audit:source
npm audit --omit=dev --audit-level=high
npm test
npm run test:local-auth -- --require-browser
npm run build
npm run verify:exam-bank-client
npm run test:integration
SAT_BROWSER_TESTS=1 SAT_TEST_ARTIFACT_DIR=/tmp/sat-workspace-artifacts npm run test:integration
```

The workflow uploads the generated matrix and screenshots as `sat-browser-artifacts`. The Markdown matrix compares page fit across the four design and appearance combinations. The JSON adds each viewport, its dimensions, and screenshot references. The academic workflows and their external-service boundaries remain documented in the [architecture](ARCHITECTURE.md) and [beta runbook](SAT-BETA-RELEASE-RUNBOOK.md).
