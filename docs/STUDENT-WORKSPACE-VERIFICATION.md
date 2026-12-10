# Student workspace verification

The browser suite signs in with isolated fixture accounts. It checks student navigation, the content heading, browser errors, and horizontal overflow for both workspace designs in light and dark. The suite runs 496 viewport checks across 31 pages and subviews at 1440px desktop, 1100px laptop, 820px tablet, and 360px mobile. Representative desktop and mobile renders are saved as screenshots.

| Area | Verified by the rendered page matrix |
| --- | --- |
| Study | Overview, SAT Exams, Latest SAT Exams, exam setup, Practice Sets, Question Bank, Lessons, Vocabulary, SAT Study Guide, Mistake-to-Mastery, AI Tutor, AI Study Agent |
| Progress and planning | Analytics, Score Progress, Log a score, Study Planner, Adaptive Study Plan, Daily Plan, Calendar, Saved Questions |
| Classrooms | My Classrooms, Assignments, My Teachers, Instructor Messages |
| Account | Notifications, Parent Connections, Plans & Billing, Profile & Settings, Help & guides |

The integration suite exercises workspace selection through registration, persistence across browser sessions, and switching without a route or theme change. Deeper browser checks cover question-bank progress, classroom context, and the exam journey. The switch touches an account preference. Fixture validations check that academic data and its revision are preserved and that nonstudent accounts cannot change the preference.

## Reproduce

Install the locked dependencies and the Playwright Chromium version in [GitHub Actions](../.github/workflows/validate.yml), then run:

```sh
npm run typecheck -- --incremental false
npm run audit:source
npm test
npm run test:local-auth -- --require-browser
npm run build
npm run verify:exam-bank-client
npm run test:integration
SAT_BROWSER_TESTS=1 SAT_TEST_ARTIFACT_DIR=/tmp/sat-workspace-artifacts npm run test:integration
```

The workflow uploads the generated matrix and screenshots as `sat-browser-artifacts`. The Markdown matrix compares page fit across the four design and appearance combinations. The JSON adds each viewport, its dimensions, and screenshot references. The academic workflows and their external-service boundaries remain documented in the [architecture](ARCHITECTURE.md) and [beta runbook](SAT-BETA-RELEASE-RUNBOOK.md).
