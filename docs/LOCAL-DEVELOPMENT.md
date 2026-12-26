# Local accounts, verification and recovery in VS Code

For a fresh clone, follow [the project instructions](../PROJECT-INSTRUCTIONS.md). Use Node.js 22.18 or later. GitHub does not transfer local accounts, invitations or provider configuration.

`npm run dev` enables a **real, persistent local development database**
automatically when no external Redis or private Blob credentials are present.
It stores local student accounts, hashed passwords, signed-in sessions, admin
roles, instructor classrooms, and SAT records inside `.sat-studio-local/`.
The directory is excluded from Git by `.gitignore`.

## Test a local SAT student

```bash
git switch dev-compined-workspaces
git pull --ff-only origin dev-compined-workspaces
npm ci
npm run dev
```

Open the loopback URL printed by Next.js, normally http://127.0.0.1:3000.
The development command binds to this computer's loopback interface by default.
Registration is invitation-only, including on loopback. For a manual test,
open a valid private invitation from the same local store and use the invited
email and role. Verify before signing in. Registration grants no staff access.

If the local store is empty, use `npm run test:local-auth` for a complete
isolated invitation, registration and recovery check. The runner creates
its own disposable invitations and accounts. They will not be available
in your dev server. Keep the invitation gate in place.

When the app is running in development with its local file database and no
Resend credentials, verification messages are saved to a **private local mail
outbox**. No message is sent to an external inbox. The signup screen says that
the message was saved locally and shows the command to read it.

In a second terminal in the same project, run this with the account address you
registered:

```bash
npm run mail:local -- --email=you@example.com
```

Open the verification link shown in that terminal, wait for **Email verified**,
and sign in with the password you chose. Then sign out and sign in again to
check persistence. Accounts, passwords and learning records remain in the same
local database across app restarts.

The CLI reads development messages from `.sat-studio-local/mail/`. This folder
is private and ignored by Git. Authentication tokens remain one-time and expire;
the delivered message copy contains the link needed to exercise that flow.
Messages and links are never returned by an HTTP mailbox endpoint or written to
ordinary server diagnostics. Keep terminal output and local mail files private.

### If Next.js cannot resolve `openid-client`

Switching branches updates the source files but leaves the old packages in
`node_modules`. The sign-in route imports `openid-client` even when Google
sign-in is disabled. Stop Next.js with **Ctrl+C**, then run these commands
from the project folder that contains `package.json`.

```bash
npm ci
npm run dev
```

The install refreshes dependencies from `package-lock.json` and leaves
`.sat-studio-local/` and `.env.local` intact. No Google credentials are needed
for local email sign-in. If you use Bun, use `bun install --frozen-lockfile`
and `bun run dev` instead. Reopen the loopback URL printed by the server.
The `/api/auth/me` endpoint should return JSON even before you sign in.

### Resend a link or reset a local password

- On **Sign in**, choose **Resend verification email** for a pending account.
  Request the link, then read the latest verification message with `mail:local`.
- Choose **Forgot password?**, enter the local account address, and select
  **Create recovery link**. Read the locally saved recovery message using the
  same command, open its link, and choose a new password.
- Verification links expire after 24 hours; recovery links expire after
  15 minutes. Each link can be used once. A successful password reset invalidates
  previous sign-in sessions.

Resend and recovery responses do not reveal whether an account exists. The CLI
will only show messages actually saved for the selected local account.

### Which delivery mode is active?

`GET /api/auth/me` reports `emailDelivery` as `local-outbox`, `resend`, or
`unavailable`, without exposing keys, recipients, or message links. Storage
readiness and email readiness are separate checks.

Local delivery requires all of the following:

- A development runtime with the actual `local-file-dev` storage backend.
- No hosted-environment markers or cloud database credentials.
- A loopback application origin and matching request metadata. Local delivery
  is not available through a public tunnel, LAN address, or mismatched forwarded
  host.
- No configured Resend API key or sender. Partial provider configuration is an
  explicit error.

Use the origin and port printed by the dev server. If you set
`SAT_PUBLIC_BASE_URL` for local development, it must match the loopback origin
you open in the browser. Never use a public site URL for the local mailbox.

If signup says **Email verification is not configured**, inspect the local
configuration instead of retrying repeatedly. Check for a partial Resend setup,
cloud database credentials, a non-loopback URL, or a hosted runtime. Restart
the dev server after correcting environment settings. Existing accounts are
preserved when configuration is unavailable.

### Use real email delivery

To send real verification, recovery and invitation messages, configure all three
server-only values in your local environment or hosting provider:

```text
RESEND_API_KEY=<your Resend API key>
SAT_RESET_EMAIL_FROM=<an approved sender in your Resend account>
SAT_PUBLIC_BASE_URL=<the exact application origin>
```

Use a verified sender and an HTTPS origin for a hosted deployment. Local Resend
development can use the supported loopback HTTP origin. Never commit populated
credentials or send them in chat. Provider rejection, timeout or incomplete
configuration does not silently switch delivery to the local mailbox.

Existing accounts created on a deployed site are **not** automatically present
in this local database. To authenticate against the same real accounts as the
deployment, add the deployment's Upstash Redis REST URL + token or private
Vercel Blob token to `.env.local` (never commit or send secrets in chat), then
restart the dev server. Provider-backed storage is always preferred over local.

Check http://127.0.0.1:3000/api/health. You should see
`accountsEnabled: true`, `storageConnected: true`, and
`storageProvider: "local-file-dev"` when running without external credentials.

## Access the first Admin dashboard

Invited signup supports Student, Parent, Learning center and an Instructor request.
An Instructor request starts with student access; it is submitted for review
after verification and the first successful sign-in. Administrator access is
never granted by public signup. The first trusted administrator is provisioned
**locally by the machine owner**, not through the browser.

1. Use an existing verified local student account or complete verification
   through an authorized local student invitation.
2. In your VS Code terminal run this with the **same registered email**:

```powershell
npm run setup:local-admin -- --email=your-local-account@example.com
```

3. Stop and restart the VS Code dev server (`Ctrl+C`, then `npm run dev`).
4. Sign out and back in (or reload the page after the restart). Your existing
   account should open the **Admin Dashboard**.
5. Use a **second verified local student account** with a different email and sign into
   the Admin Dashboard as the primary admin. Open **Manage accounts**, find
   that second registered email, select **Instructor**, and save.
6. Alternatively, the second student can open **Settings → Request staff access**. The primary Admin sees it under **Manage accounts → Pending staff approvals** and can approve or decline.
7. Sign in as the approved second account to open the Instructor Dashboard.

The script verifies that the requested account exists in your private local
database and refuses to replace any different existing administrator. It
updates only the Git-ignored `.env.local`. It refuses cloud database settings
and production environments, and it never writes or reads passwords.

If the local database already has a primary administrator, **use the existing
Admin dashboard** to approve instructors and additional admins. Promoted admins
cannot promote further admins.

## Production and safety

- The file backend is **never enabled** by a production server.
- The local mail outbox is also unavailable to production, hosted and
  cloud-backed account environments. Cloud account verification still requires
  the configured email provider.
- Local accounts exist on this machine only; they are **not synced** to the
  hosted production environment, and this is **not** a hosted database.
- `SAT_DEV_LOCAL_STORAGE=0` disables the dev fallback when testing failure modes.
- Keep your machine and `.sat-studio-local/` private, since the directory
  contains hashed passwords, tokens, and individual learners' private data.
- Don't delete the directory without backing up any local progress you need.
- Do not deploy with an unconfigured backend. Use Redis or private Blob in
  production and verify backup, retention and permissions separately.

## Regression check

```bash
npm run test:local-auth
```

This runner uses a disposable development project, private fixture accounts and
its own local mailbox. It exercises registration, verification, resend, sign-in,
and password reset without sending real email or modifying your existing local
account store. Use Node.js 22.18 or later. CI uses Node.js 22.
When Playwright and Chromium are available, it also checks the local signup and
recovery screens. CI requires that browser coverage with:

```bash
npm run test:local-auth -- --require-browser
```

## Family reminders in isolated development

Use the local-file development store with fictional accounts. A guardian can save a weekly schedule and quiet hours for each connected learner under Family Notifications. To process due reminders independently of an open tab, run the following command from the same checkout with Node 22.18 or later.

```sh
node --experimental-strip-types scripts/local-family-delivery.mjs --watch
```

Omit `--watch` for one sweep. The watch process checks once a minute and retries failed boards on the next sweep. End it with Ctrl+C. Each board also checks for due reminders on a guardian refresh. Both paths share the same conditional write. This is a local in-app outbox. It never calls an email, SMS or AI service.

Schedules use the guardian’s IANA time zone and Sunday-based local week. Exam reminders use the confirmed test center’s time zone and require explicit opt-in after every correction. The age of a queued message never authorizes a read. The outbox stores only category, period or event identifier, and timestamp. The board renders the current authorized summary at read time. Revoked relationships cannot reopen the previous board.

The server reads `verified-sat-dates:v1` from the selected store. Without an independently reviewed registry, no new date can be selected. The Phase 5 integration suite supplies synthetic dates only to its own disposable store. Do not copy these dates into other environments.

For each reviewed day, the private registry accepts an object with `day` (a real calendar day in `YYYY-MM-DD`), `status` (`approved`) and `revision` (1–80 letters, digits, underscores or hyphens). Older reviewed day strings remain readable. Reviewers must use a **new revision** for each correction or reissue, even when the date stays the same. Omission, withdrawal, malformed entries and conflicting revisions invalidate that day. The next board read or local delivery sweep removes a stale selection and its opt-in. The learner must confirm the corrected date and test-center time zone, then the guardian must opt in again. The application never populates this registry from a family submission.
