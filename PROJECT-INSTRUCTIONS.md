# SAT Studio project instructions

Start here when changing accounts, devices or coding assistants. The working repository is [abodulla/sat on dev-compined-workspaces](https://github.com/abodulla/sat/tree/dev-compined-workspaces). Keep the spelling **compined**. GitHub opens `main` by default, which lacks the combined workspace instructions.

## Resume work

For a new checkout, use an account with repository access and Node.js 22.18 or later.

```sh
git clone --branch dev-compined-workspaces --single-branch https://github.com/abodulla/sat.git
cd sat
git status -sb
git log -1 --oneline
```

For an existing checkout, inspect `git remote -v`, `git status -sb` and any local changes first. Preserve unfinished work. With a clean tree, fetch the authorized branch, switch to it and update with `git pull --ff-only origin dev-compined-workspaces`. If the histories diverge, inspect both sides before continuing. Never reset someone else's work to match an old handoff.

1. Read [AGENTS.md](AGENTS.md) for branch, batching and CI rules. Use the current checkout and the relevant sections below. Older reports describe the revisions they tested. A design target in the [README](README.md) alone does not establish that it shipped.
2. For local development, run `npm ci` after cloning or when the lockfile changes, then `npm run dev`. Use the printed loopback address. Follow [local setup](docs/LOCAL-DEVELOPMENT.md) for verification and recovery. A fresh checkout has no local accounts. Run `npm run test:local-auth` to exercise public and invited registration with disposable accounts and a private outbox.
3. For implementation tasks, inspect the affected code, complete the workflow in the existing app, run relevant checks and review the diff. Resolve routine reversible choices within scope. Report any missing decision or service access precisely and finish independent work.

**Starting prompt for another assistant**

> Work in abodulla/sat on dev-compined-workspaces only. Read AGENTS.md and PROJECT-INSTRUCTIONS.md first. Check the working tree, preserve existing edits and follow the linked guidance for my task. Keep administrator signup, checkout and community access closed. Report what you changed, what you verified and what remains. My task is …

## Product decisions to preserve

- SAT Studio is independent, English-language Digital SAT preparation. Exclude EST and ACT. Preserve existing user content in its original language. Identify official external resources, check factual claims against primary sources and avoid affiliation, guaranteed gains or official scoring claims.
- Build on Next.js, React and TypeScript. Keep routes in `app/`, shared UI in `components/`, workflows in `features/`, domain rules in `lib/domain/` and protected operations in `lib/server/` and API handlers. Reuse existing services, types and accessible components. Keep business rules out of presentation code. Avoid unnecessary dependencies and broad rewrites. See [architecture](docs/ARCHITECTURE.md) and [frontend conventions](docs/FRONTEND-ATOMIC-DESIGN.md).
- Retain the blue ribbon identity, Midnight Navy palette, shared [design tokens](app/design-tokens.css), light and dark themes and responsive layouts. Use AI Workspace across all five roles. Dynamic is temporarily hidden by default. Preserve its implementation, historical preferences and dual-mode tests. Follow [workspace availability](docs/WORKSPACE-AVAILABILITY.md) for reactivation and access rules. Keep the timed exam isolated from shared layout changes.
- Lead with the next useful action. Match headings to [role navigation](features/studio/navigation.ts). Cut repeated introductions, engineering jargon and promotional panels. Prefer useful empty, loading, retry, pending and denied states over decorative totals. Use real account data. Never add fabricated results, testimonials, dead controls or placeholder pages.
- Keep searchable Help available publicly and in all five workspaces. Check links, anchors, focus, keyboard search, mobile drawers and role-specific actions. Keep pricing, privacy, terms and refunds consistent with approved facts. Use configured support contacts only. See [workspace review](docs/WORKSPACE-REVIEW.md).

## Accounts and permissions

Students, parents, instructor applicants and learning centers can register without an invitation. Verify email before sign-in. Keep administrator registration disabled, instructor approval and hosted center review in place. Keep live checkout, community access and unapproved provider features closed. Do not send real invitations, contact users, purchase anything, deploy, change production settings or write production data as part of development. See [beta status](BETA_STATUS.md) and [recovery and moderation](docs/PREPARATION-RECOVERY.md).

Check the authenticated account, current role, ownership, enrollment, consent, expiry and feature access on the server for every protected operation. Recheck after account changes and revocation. UI visibility and paid benefits cannot grant authority. Preserve independent grants and audit sensitive actions.

| Workspace | Rules for changes |
| --- | --- |
| Student | Keep personal study separate from classroom work. Show actual deadlines, mistakes, results and next steps. Preserve consent controls, exports, conflict recovery and access to saved history. |
| Instructor | Require staff approval. Restrict classes to owned or explicitly delegated duties. Respect individual deadlines, attempts and review windows. Separate private notes, published learner feedback and released family summaries. |
| Parent | Require student approval per guardian and learner. Respect the selected learner, individual sharing scopes, expiry and withdrawal. Assignment summaries need separate permission. Keep answers and private notes private. |
| Learning center | Respect organization review, staff scope and instructor acceptance. A connection alone shares no classroom records. Require classroom-specific reporting or management approval and the enrollment disclosure. Recheck access for schedules, attendance and exports. |
| Administrator | Retain primary-admin control over administrator grants, independent nomination and review where required, hosted second-factor checks, reasons and audit records. Temporary duties expire and grant only their stated actions. |

Follow [dashboard contracts](docs/DASHBOARD-WORKSPACES.md), [permission reviews](docs/PERMISSION-REVIEWS.md) and [classroom and family acceptance](docs/PHASE-4-ACCEPTANCE.md). Revocation stops access while preserving learner and classroom records.

## Learning and data integrity

- **Practice and planning.** Carry the selected section, topic, difficulty, skill and limit from the bank into Practice. Keep search distinct from draw criteria. Preview plan changes before applying them. Protect fixed coursework deadlines and manual edits. Keep guesses, assistance, retries and independent mastery evidence distinct. Preserve account-scoped offline sets and reconnect grading. See [practice and exams](docs/PHASE-3-PRACTICE-EXAMS.md).
- **Exams.** Preserve the full simulation of 54 Reading and Writing questions in two 32-minute modules and 44 Math questions in two 35-minute modules, with a 10-minute break. Distinguish full, compact, section and mini formats. Protect timers, accommodations, numeric Math, review flags, annotations, autosave, interrupted sessions, submission confirmation, results and durable history. Calculators belong in Math. See [Desmos setup](README.md#english-interface-and-desmos).
- **Content.** Keep protected keys and explanations out of browser assets and unreleased responses. Preserve historical IDs and results. Use original or licensed material. Keep changes to questions, answers and scoring separate from copy or layout work. Follow the [academic and rights review](docs/review/README.md). Automated checks cannot confer editorial approval.
- **AI.** Scope tools to permitted learner evidence. Withhold ungraded answers. Preview proposals and require approval before saving changes. Explain provider failures and distinguish fallback guidance from generated responses. Check [Study Agent behavior](docs/AI_STUDY_AGENT.md) and [feature entitlements](docs/PHASE-4-ENTITLEMENTS.md).
- **Storage and recovery.** Preserve existing accounts, messages, billing, permissions and academic records. Use account-bound revisions and conditional writes. Distinguish pending, locally saved and cloud-synced work. Preserve export, preview, replacement warnings, explicit restore confirmation and active-exam safeguards. Document backup and rollback before any destructive migration.
- **Authentication.** Keep verification and reset links expiring and single-use. A successful reset invalidates earlier sessions. Use the private outbox only for isolated loopback development with local storage. Never fall back silently after a provider failure or claim a local message was delivered externally.
- **Billing.** Paymob Egypt, EGP, one-time prepaid passes without automatic renewal. Preserve order ownership, gift permissions, retry safety, verified callbacks, reconciliation and refund review. Test orders cannot activate live access. Prices, benefits and launch terms require owner approval. See [plan operations](docs/PHASE-4-OPERATIONS.md) and [payment setup](docs/PAYMENTS-SETUP.md).

## Check and hand off the work

Use focused checks for the change. For documentation, verify links, commands and branch references against tracked files. For shared application changes, follow [package scripts](package.json) and the [validation workflow](.github/workflows/validate.yml). Its browser setup installs the pinned Playwright and Chromium separately from the application dependencies.

```sh
npm run typecheck -- --incremental false
npm run audit:source
npm test
npm audit --omit=dev --audit-level=high
npm run test:local-auth -- --require-browser
npm run build
npm run verify:exam-bank-client
SAT_BROWSER_TESTS=1 SAT_TEST_ARTIFACT_DIR="$(mktemp -d)" npm run test:integration
```

Browser integration includes the isolated API checks. For API-only work use `npm run test:integration` after building. Run `npm run review:content` for the review packet. Use disposable accounts and loopback services. Test the full affected journey, including denied actions, reloads, retries, stale state and account isolation. Inspect screenshots for each available layout and both themes at narrow phone widths (320–390 px), tablet and desktop. Include long names and both empty and populated accounts. Preserve behavioral assertions when labels change.

### Where to pick up

- The combined branch includes the classroom, consent, Help and mobile follow-up. [Run 51408456951](https://github.com/abodulla/sat/actions/runs/51408456951) passed all four jobs for [8aac341](https://github.com/abodulla/sat/commit/8aac3411cf554f41655f4fde3cf4283187d9ce9e). [874d232](https://github.com/abodulla/sat/commit/874d232ffdcc2843156b5a92dee151247cd85f1f) clarified the branch policy. Check newer commits and their own results before relying on that baseline.
- Release decisions still require evidence for human academic and rights review, hosted identity and mail, private storage and restore, live provider quality, merchant testing, support and moderation coverage, and approved legal and commercial terms. Consult [preparation](PREPARATION_STATUS.md), [staging setup](docs/STAGING-SETUP.md) and the [release runbook](docs/SAT-BETA-RELEASE-RUNBOOK.md) before any separately authorized release work.
- When an owner decision changes how future work should proceed, update the relevant section and linked document in the same batch. Replace superseded guidance. Record the decision, scope, evidence and unresolved questions. Keep a single current rule for each topic. Git history preserves earlier versions.
- Report what changed, affected roles and data, checks actually run, limitations, branch and commit. Distinguish local work, GitHub publication, CI and hosted verification. Never assume that another session has chat history or unpushed files.

GitHub carries committed instructions and code. Keep passwords, keys, private inbox addresses, invitation links, user data, local mail, transcripts, screenshots with private information and generated artifacts out of commits. Configure services separately using the names in [.env.example](.env.example). Never ask for secret values in chat.
