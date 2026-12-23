# SAT Studio staging

Only with separate deployment approval, use a dedicated hosting project and stable HTTPS origin for `dev-compined-workspaces`. Select the reviewed commit from that branch of `abodulla/sat` as the source, and set `target` to `staging` when creating a Vercel Preview through the Deployment API. Keep its hostname, storage, and environment variables separate from the existing production project. This is the only authorized development and push branch; do not push or merge into another branch or enable automatic Git deployment. See [AGENTS.md](../AGENTS.md).

## Initial configuration

| Setting | Staging value |
| --- | --- |
| `SAT_STAGING` | `1`. The app rejects live Paymob configuration in this mode. |
| `SAT_PUBLIC_BASE_URL` | The stable staging HTTPS origin with no path, query or fragment. |
| Storage | A dedicated Upstash Redis database via `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`, or a dedicated private Blob store via `BLOB_READ_WRITE_TOKEN`. Start with empty storage. |
| `RESEND_API_KEY` | A sending key scoped to the authorized verified sender domain. |
| `SAT_RESET_EMAIL_FROM` | The verified sender approved for staging. |
| `SAT_EMAIL_TEST_RECIPIENT` | The authorized test mailbox. |
| `SAT_SUPPORT_EMAIL` | The operator-approved monitored support inbox for this test. |
| `PAYMOB_MODE`, `PAYMOB_ENABLED` | Start with `test` and `0`. Use `1` on staging only after confirming the sandbox configuration below. |

Add service credentials in the dedicated project's secret settings. Use disposable accounts and test records. Keep the production project, aliases, billing credentials, and database untouched.

## Bring-up checks

1. Deploy the verified branch revision. Confirm the source branch and commit in the hosting dashboard. Fetch `/api/health` and require `accountsEnabled: true` and `storageConnected: true`. Compare the configured database or store ID to the dedicated staging resource in the provider dashboard.
2. Confirm `/help#contact-support` displays the approved address. Sign up and verify a disposable staging account. Once signed in, read that account's UUID from `GET /api/auth/me`. In the staging project, set `SAT_ADMIN_ACCOUNT_IDS` and `SAT_PRIMARY_ADMIN_ACCOUNT_ID` to that UUID and redeploy staging.
3. Run **Integrations → Send delivery test** as the primary administrator and confirm inbox receipt. Check that verification, resend and recovery links open the staging hostname. Send a synthetic support request from a second authorized test address and confirm a reply reaches it. [Email and support checks](PHASE-6-OPERATIONS.md)

## Paymob Egypt sandbox

1. Set the sandbox values for `PAYMOB_SECRET_KEY`, `PAYMOB_PUBLIC_KEY`, `PAYMOB_API_KEY`, `PAYMOB_HMAC_SECRET`, and `PAYMOB_INTEGRATION_IDS`. Confirm the integration is an Egypt test integration configured for EGP. Keep `SAT_STAGING=1` and `PAYMOB_MODE=test`.
2. In Paymob sandbox, use the staging origin followed by `/api/billing/paymob/callback` for the transaction callback. On a preview protected by Vercel Authentication, create an automation credential for the dedicated staging project and set it as the Preview secret `PAYMOB_STAGING_WEBHOOK_BYPASS`. The app supplies it in Paymob's server-side notification URL. It keeps the buyer's return URL free of the credential and verifies the transaction HMAC before applying a payment callback. Verify that Paymob delivers a signed callback and rotate the staging automation credential after testing.
3. Create a dedicated test plan in **Billing & Plans**, enable sandbox checkout with `PAYMOB_ENABLED=1`, and redeploy staging. Confirm the buyer UI labels orders as test payments before opening hosted checkout. Use Paymob's sandbox payment instruments and disposable buyer data.
4. Confirm the signed callback and authenticated inquiry mark the order paid once, record the expected pass term, and keep the pass inactive for live access. Confirm the failure and duplicate paths, then verify refund or void handling for each supported sandbox payment method. [Paymob operations](PAYMENTS-SETUP.md)
