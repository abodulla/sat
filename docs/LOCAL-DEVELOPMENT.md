# Working sign-in when running SAT Studio in VS Code

`npm run dev` enables a **real, persistent local development database**
automatically when no external Redis or private Blob credentials are present.
It stores local student accounts, hashed passwords, signed-in sessions, admin
roles, instructor classrooms, and SAT records inside `.sat-studio-local/`.
The directory is excluded from Git by `.gitignore`.

## Test a local SAT student

```bash
git checkout dev-dashboard
npm ci
npm run dev
```

Open http://localhost:3000. Choose **Sign up** and create a **new test account**.
Then sign out and sign in again. Your records persist across app restarts.

Existing accounts created on a deployed site are **not** automatically present
in this local database. To authenticate against the same real accounts as the
deployment, add the deployment's Upstash Redis REST URL + token or private
Vercel Blob token to `.env.local` (never commit or send secrets in chat), then
restart the dev server. Provider-backed storage is always preferred over local.

Check http://localhost:3000/api/health. You should see
`accountsEnabled: true`, `storageConnected: true`, and
`storageProvider: "local-file-dev"` when running without external credentials.

## Access the first Admin dashboard

You can't select Admin/Instructor during public signup: all new users start
as students. The first trusted administrator is provisioned **locally by the
machine owner**, not through the browser.

1. Sign up for a new local SAT student account (or use one you already created).
2. In your VS Code terminal run this with the **same registered email**:

```powershell
npm run setup:local-admin -- --email=your-local-account@example.com
```

3. Stop and restart the VS Code dev server (`Ctrl+C`, then `npm run dev`).
4. Sign out and back in (or reload the page after the restart). Your existing
   account should open the **Admin Dashboard**.
5. Create a **second student account** with a different email and sign into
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
- Local accounts exist on this machine only; they are **not synced** to the
  hosted production environment, and this is **not** a hosted database.
- `SAT_DEV_LOCAL_STORAGE=0` disables the dev fallback when testing failure modes.
- Keep your machine and `.sat-studio-local/` private, since the directory
  contains hashed passwords, tokens, and individual learners' private data.
- Don't delete the directory without backing up any local progress you need.
- Do not deploy with an unconfigured backend. Use Redis or private Blob in
  production and verify backup, retention and permissions separately.
