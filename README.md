# SAT Studio — SAT-only learning platform

SAT Studio is a Next.js 15 / React 19 / TypeScript education application with three **separate private account dashboards** and original SAT-style practice. This is an independent project, not affiliated with or endorsed by College Board.

## Three account workspaces

| Role | Dashboard and permissions |
| --- | --- |
| Student | Private SAT score history, adaptive-style practice, full-length original-question simulator, mistakes, planner, AI assistance and classrooms they join |
| Instructor | Their own classrooms, join approvals, original question bank, quizzes, assignments, grading, feedback and class-specific progress |
| Administrator | Account directory, staff approval, administrator auditing and platform service status |
| Primary administrator | All admin abilities **plus the exclusive ability to grant or edit other administrator accounts** |

**Registration:** Public sign-up creates only a SAT student account. Existing students can request Instructor or Admin access in **Settings**. Authorized admins can approve Instructor requests; only the primary Admin can approve administrator requests. Role changes do not erase private SAT history. Users cannot self-register as an instructor or administrator; changing a client-side field never grants permissions. Admin routes and instructor-owned classroom data are protected by server-side authorization, not navigation alone.

**Product scope:** EST I and ACT UI, APIs, question banks, AI recommendations and related tests have been removed. Previously saved storage records are **not automatically deleted**. There is no exam-track selector and no demo or guest workspace entry point in the current product.

## Main student features

- SAT-style Reading & Writing and Math practice with topic/difficulty selection, graded reviews and a mistake notebook.
- Original, independently authored timed four-module SAT-style exams with module-level progress, answer persistence, review, and an adaptive-difficulty option. These are **not** official, score-calibrated College Board exams.
- Test history, target tracking, score trends, weekly practice activity, study planner, calendar, saved questions, concepts and vocabulary tools.
- An AI Study Agent with bounded, permissioned tools that can inspect the signed-in learner's completed work and **propose** actions for approval. Provider configuration and credits are required for real model use.
- Enrollment in instructor classrooms only after the instructor approves the join request; private assignments, grades and feedback.

## Instructor features

- Create SAT classrooms, manage student membership, share permitted materials and publish assessments.
- Create, tag and reuse properly licensed or original questions.
- Review classroom submissions and learning progress for **students enrolled in their own classes**.
- Instructor dashboards aggregate real classroom and question-bank data; no fake totals.

## Administration

Create a normal account through sign-up, then configure its **account UUID** as the original bootstrap administrator on the server:

```dotenv
SAT_ADMIN_ACCOUNT_IDS=<existing-account-uuid>
```

If the allowlist contains multiple bootstrap UUIDs, set the one trusted primary UUID separately:

```dotenv
SAT_PRIMARY_ADMIN_ACCOUNT_ID=<one-of-the-allowlisted-uuids>
```

Only the primary admin can approve or edit another admin. Other authorized admins can manage students and instructors. Use server environment variables, never browser settings or an unverified email allowlist.

## Local setup

1. Install Node.js 22+ and run `npm ci`.
2. Local development creates a **real, persistent file-backed database** automatically when no cloud provider is configured. Sign up with a new local test account. To bootstrap the first local Admin use `npm run setup:local-admin -- --email=your-local-email@example.com` and restart the dev server. Existing hosted accounts still require connecting their original private Vercel Blob or Upstash Redis database through `.env.local`. Never commit credentials.
3. Run `npm run dev`. The browser opens the sign-in screen.
4. Validate with `npm run typecheck -- --incremental false`, `npm test`, `npm run audit:source` and `npm run build`.
5. Run `npm run test:integration` after building. The suite starts isolated local fixtures and does **not** use production accounts.

Production authentication requires private cloud storage. VS Code local development can instead use the file-backed development database; it stores real local records, never fake demo accounts. Read [local sign-in setup](docs/LOCAL-DEVELOPMENT.md).

## Design and architecture

- `features/dashboard/`: three separate home screens, reusable dashboard components, role settings and data-fetching hook.
- `components/organisms/`: workspace navigation and topbar.
- `components/templates/`: role-aware page composition.
- `features/studio/`: SAT student tools and workspace controller.
- `features/classrooms/`: instructor/student membership and assessment workflows.
- `lib/domain/`: test and practice rules; `lib/server/`: permission checks and private storage.
- `app/api/`: authenticated API endpoints; `test/` and `scripts/`: automated verification.

See [architecture](docs/ARCHITECTURE.md), [dashboard boundaries](docs/DASHBOARD-WORKSPACES.md) and [release checklist](docs/RELEASE-CHECKLIST-2026-11-13.md).

## Deployment status and data safety

Development takes place on `dev-dashboard` (draft PR #39 targeting `dev`). The release is **not merged to main or deployed**. Automated tests do not replace manual hosted privacy, security, staff identity verification, privacy/consent, data-retention, payment, load-testing and backup restoration checks.

Never upload copyrighted official SAT questions without permission. Do not change or erase stored learner records without an explicit, tested migration and a recovery plan.


## Hybrid V2 sign-in, signup and password recovery

The signed-off Hybrid design is implemented in the real `AuthView`, not a separate
prototype window. From the public homepage, open **Sign in** or **Get started**.
Direct routes `/?entry=login` and `/?entry=register` also work.

- **Sign in:** One email/password form for all active, server-verified roles.
  The password is never used to select a role in the browser.
- **Sign up:** Three accessible steps: select role, profile and credentials.
  Students register normally. An Instructor choice creates a student account
  and submits a separate administrator-reviewed role request. Neither the
  browser nor signup form can grant instructor privileges.
- **Parent and center:** Visible in the role selection as **Planned**, disabled
  until their consent and organization permission services are implemented.
- **Forgot password:** Enter the account email, receive an expiring one-time
  link, set and confirm a new password, and sign in again. Reset tokens are
  stored only as SHA-256 hashes with a 15-minute expiry. Atomic one-time
  redemption and a session version increment invalidate old sign-in sessions.

**Mail configuration:** Set `RESEND_API_KEY`, `SAT_RESET_EMAIL_FROM`, and
`SAT_PUBLIC_BASE_URL` in the server environment (see `.env.example`).
The sender must be verified with Resend. With email delivery unconfigured,
the reset request returns an explicit service-unavailable error, never a
fake confirmation. Do not expose reset tokens through browser demos,
server logs, API responses, or untrusted URL origins.

Before production launch, test an actual delivery and completion using an
authorized test inbox. SMTP/Resend configuration is not included in public Git.
