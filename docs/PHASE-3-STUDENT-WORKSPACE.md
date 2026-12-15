# Phase 3 student workspace

The implementation builds on `dev-compined-workspaces` at `6849b9b`. The student can use the same Overview, SAT Exams, Practice, Question Bank, Saved Questions, Lessons, Vocabulary, SAT Resources, Mistake-to-Mastery, Analytics, Score Progress, Planner, Calendar, Classrooms, Assignments, Messages and Profile & Settings in either workspace. AI Workspace brings the student’s study recommendation and practice actions forward. Dynamic Workspace uses grouped navigation and a distinct editorial layout. The two modes render the same academic views and share account data.

## Preferences and recovery

Profile & Settings now has account-saved appearance controls. Students can choose an accent preset or custom color, adjust motion, shape, radius, elevation and effects, choose a dashboard arrangement and sidebar layout, and change the score chart’s palette and style. The preview follows the current light or dark theme. Reset restores each design’s defaults after the student saves. The server uses a separate revision for these preferences, so a stale settings tab cannot overwrite a newer choice or replace academic records.

Data & recovery holds the existing JSON export and import, score CSV, and snapshot preview and restore. The normal JSON export excludes the unfinished exam access token. Snapshot restore still requires the exact previewed revision, the typed confirmation, and a workspace with no active exam.

## Plan policy

The active-pass check is based on the verified billing record for the signed-in beneficiary. Test, expired, revoked and suspended passes provide no paid access. Both designs use the same hourly counters keyed by the account and feature. Guided tutor responses, the evidence-based learning path and core SAT workflows are available without a paid pass. Instructors retain their existing service allowances.

| AI feature | Free requests per hour |
| --- | ---: |
| Live AI Tutor | 5 |
| AI Study Agent | 3 |
| Interactive AI lessons | 0 |

An administrator can set each allowance in Billing & Plans. Zero adds no paid allowance, and the free allowance remains available. The service uses the highest eligible allowance for each feature. Checkout freezes the plan’s allowances with its other terms. Legacy passes keep their existing terms. A pass with no configured AI allowances receives the free allowances. The policy adds no prices or catalog entries. Checkout availability still follows the existing payment configuration.

## Content and pages

Help & guides already has a public route and links from the footer, authentication screens, workspace sidebar, topbar and search. Search can now be cleared even when matches exist. The AI sidebar gives navigation more room by removing the repeated study plan promotion. At tablet widths, the AI search button leaves room for the page title. The Resources page points to the calculator inside Math exam modules. The privacy page identifies the student's separate consent for sharing assignment summaries. Question Bank explains which filters carry into Practice. Existing public and role destinations remain available. A separate contact page would require a published support channel.

Hosted email delivery, AI services, Paymob merchant setup, the monitored support address and owner-approved commercial terms remain staging or launch work.

## Verification

The Phase 3 branch disables automatic Vercel Git deployments. GitHub Actions validates the pull request against the integration branch.

The isolated integration suite exercises account ownership, stale appearance writes, mode persistence, inactive and live pass fixtures, and plan limits. The Chromium suite covers both designs in light and dark at four widths, including focused exams, drafts, saved study workflows, keyboard navigation, plan locks and account-persisted appearance. The production build checks private exam-bank explanations separately from browser-rendered practice review.

Use the commands in [student workspace verification](STUDENT-WORKSPACE-VERIFICATION.md) for local checks. The isolated suites do not establish hosted service readiness.
