# Phase 7 — Security and infrastructure

## Application controls

- Sessions use hashed bearer keys, secure production cookies, and an account generation that invalidates earlier sessions after password recovery. Password hashing uses asynchronous scrypt with the existing salt and digest format.
- Admin, classroom ownership, learner recovery, and parent and center consent use current server-side account permissions. Study Agent, lessons, and learning paths consistently require a student or instructor account. Anonymous Tutor requests use local guidance.
- Vercel rate limits use its forwarding header. Self-hosted production must set `SAT_TRUST_PROXY_HEADERS=1` only behind an ingress that replaces incoming forwarding headers and blocks direct access to Next.js. Other requests with unverified addresses share a fallback bucket. Password reset confirmation allows 20 attempts per hour per address.
- The database status GET reads only. The administrator write probe requires an explicit same-origin POST and permits six runs per five minutes per deployment storage. It writes a temporary key, verifies a conditional update and stale-write rejection, and checks that cleanup succeeds.
- Workspace snapshots are private to the signed-in account. Restores require the preview checksum and the current account-scoped revision. Redis applies native expiry. Private Blob expiry is enforced on app reads, so the underlying objects can outlive that window. Provider-side deletion, backup retention and access review require an operational policy. Classroom files and permanent exam history have separate retention needs.
- Next.js is patched within the existing 15.5 release line. Both lockfiles resolve patched PostCSS, Zod and cross-spawn versions through overrides. Recheck those overrides when the parent packages adopt patched versions.

## Production configuration observed on 8 December 2026

Vercel reported Node 24 and a ready production deployment from `main` at `c37ba92`. The project lists `RESEND_API_KEY`, `SAT_RESET_EMAIL_FROM`, `SAT_PUBLIC_BASE_URL` and `BLOB_READ_WRITE_TOKEN` for Production, Preview and Development. The configured public origin is HTTPS and matches an assigned production domain. Use separate credential records and private resources for staging. The environment listing did not expose secret values or establish access to the underlying Blob store.

The deployed Tutor uses a direct OpenAI key. No project variable for that key was listed. The deployed Study Agent can use Vercel OIDC, whose runtime availability and model permissions were not established by the environment listing. The updated Integrations screen shows Tutor and Study Agent configuration separately. An administrator can send a delivery test once an authorized mailbox is configured.

No bootstrap administrator or delivery-test mailbox variables were listed on the production project. Before deploying this branch, verify the primary administrator account and its deployment configuration so the current role checks and delivery-test controls remain available.

The separate staging project had a ready deployment at `5231ed8`. Its Preview metadata lists Resend, a delivery-test mailbox, private Blob and AI Gateway settings. The listing establishes separate projects and configuration scopes. Provider resource identity, inbox delivery, model responses and restore behavior still need an authenticated staging check.

## Local verification

The dependency audit reported zero known vulnerabilities after a clean npm install. A frozen Bun install resolved the same patched versions. An isolated Node 24 sample ran four synthetic password checks while a 10 ms timer was scheduled. The timer fired after 172 ms with synchronous hashing and 17 ms with asynchronous hashing.

All 461 unit tests passed on Node 22.18.0. The production build, browser-bundle answer-key check, Chromium signup and recovery, and API and Chromium integration suites passed on Node 24. The restore fixtures exercised private snapshot access, checksum and revision checks, recovery of older data and preservation of exam history.

## Monitoring and hosted verification

1. Point the uptime monitor at the intended deployment’s `/api/health`. Require HTTP 200 with `storageConnected: true` and alert after repeated failures to the team’s incident destination. The readiness handler emits `account-storage-unavailable` when storage is missing or unreachable.
2. Route runtime warnings for `database-probe-failed`, `workspace-backup-write-failed`, `tutor-provider-unavailable`, and `study-agent-request-failed` to the platform owner. Warnings use fixed event names with no request or provider payload and are suppressed for one minute per event per runtime. Resend failures already produce sanitized delivery diagnostics. Observability Plus was disabled on the connected Vercel team.
3. In the intended environment, verify transactional email with an approved inbox. Confirm receipt, the expected link hostname, one-time redemption and previous-session invalidation. Use a disposable account and synthetic data to verify both AI paths. Record the environment, deployed revision, provider response status and duration without saving prompts or account data.
4. Verify provider access, retention and backups in the provider dashboard. Restore a provider snapshot into an isolated store, then point a staging deployment at that store. Confirm representative records and authorization boundaries, verify sampled exam history and classroom records, and record recovery time and the latest recoverable point. Keep test email and payment actions disabled for a restore containing production data. The local fixture exercises account recovery and CAS behavior with disposable data.
