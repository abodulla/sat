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

## Testing the original administrator

1. Register a student account locally; sign in.
2. Open http://localhost:3000/api/auth/me to obtain the account's UUID.
3. Create `.env.local` containing `SAT_ADMIN_ACCOUNT_IDS=<that-uuid>`.
4. Restart `npm run dev` and log in. Your server-provisioned account is now
   the **primary admin**. Do not add ordinary users to that allowlist.
5. Use the Admin dashboard to approve another account as an Instructor or Admin.

Admin approval stays server-side. Do not add a public self-promotion route or
client-side bypass to test roles.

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
