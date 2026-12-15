# SAT Studio authentication and onboarding

Release candidate review for 31 December 2026. The original implementation on `dev-final-auth-onboarding` landed in `dev-compined-workspaces` through PR #47. Checkout remains closed. No production changes or account migration are required.

## Starting point

The fetched base was [680ef0d](https://github.com/abodulla/sat/commit/680ef0d0f68633a74194823aef35b44338f76cf0), including the academic profile from [487eea1](https://github.com/abodulla/sat/commit/487eea1) and score and planner work from [f461dfe](https://github.com/abodulla/sat/commit/f461dfe). The [base validation run](https://github.com/abodulla/sat/actions/runs/49614555051) passed security and non-browser tests. Its browser job waited for a retired dashboard action. The regression now opens Profile & Settings, saves a goal and checks the durable workspace before starting the diagnostic.

The prior wizard lost answers on refresh. It lacked section targets, learning preferences, a saved first-use flow, onboarding appearance controls and Google sign-in. Duplicate registration disclosed account existence. Recovery and resend could also distinguish an address by provider errors. A transparent pinned progress rail allowed the scrolling form to show through it.

The environment proxy returned HTTP 403 for the [OnePrep home page](https://www.oneprep.com/), [features](https://www.oneprep.com/features), [help center](https://www.oneprep.com/help-center) and [planner](https://www.oneprep.com/study-planner). The 23 screenshots and two recordings were unavailable in this workspace. The implementation follows the supplied interaction brief and the repository’s existing Platinum registration rail, Hybrid brand, workspace picker, theme, appearance adapter and My Plan components. It does not use competitor assets.

## Account journeys

The follow-up branch `dev-auth-homepage-design` uses the homepage palette and SAT Studio ribbon logo. [Light screenshots](verification/signup-light.webp) and [dark screenshots](verification/signup-dark.webp) show sign-in, Account, Role, Profile, Goals and Finish. The desktop illustrations give way to a single column on phones. The screenshots simulate the provider availability flag to show the linked Google sign-in option. In the app, Google appears only when the provider is configured for the current origin.

Enter an email and choose a password, then select a role. The password stays in memory across setup and clears on return to Account. The Goals screen submits the registration. Only a verified, signed-in user can see Finish and choose **Open workspace**. Returning users keep their existing setup stage.

- **Student.** Enter a full name and optionally choose a photo, grade and country. Expand the profile options for graduation year, SAT experience and tab-scoped draft storage. Choose an SAT target, optional test date and one or both study areas. Expand the goal options to enter section targets, import a result, set study days and minutes, adjust learning preferences or switch workspace. From Finish, select **Review my SAT roadmap** to review the plan and appearance options.
- **First study session.** The welcome view reads saved availability, test results, diagnostic accuracy and authorized coursework. It previews the first suggestion from the existing seven-day planner. Continue straight to Study Planner or review appearance, benefits and plan comparisons first. Start the optional diagnostic, choose a lesson or practice set, review suggestions, or continue to the dashboard. Only the learner can apply the plan. Reopen the roadmap in Profile & Settings after recording more evidence. No synthetic questions, attempts, forecasts or calendar writes are created by setup.
- **Instructor and Tutor.** Tutor uses the instructor request process. Both start with student permissions. Enter name, optional school and teaching focus. Acknowledge the approval requirement. Email verification and sign-in precede the existing instructor request. Review next steps to find the request status. Approved instructors can open classrooms.
- **Parent.** Use a separate email and confirm the consent guidance. Review next steps to open My Children. Sharing assignment details still needs separate learner permission.
- **Learning center.** Enter the organization name and optional campus. Review next steps to open Instructors. Connecting an instructor and managing a classroom each require their existing approvals.
- **Administrator.** No public registration option or provider shortcut. The server still resolves access using the existing authorized grants and configured primary administration.

## API and persistence

| Interface | Contract |
| --- | --- |
| `POST /api/auth/register` | Existing `studentOnboarding` seeds only a new learner workspace. Optional `setup` accepts role-specific fields. Student fields are `sectionGoals` with `rw` and `math`, `method` and `explanation`. Each section must be 200–800 in steps of 10 and sum to the total. Staff profile fields are `organization` and instructor-only `specialty`. The five-step client includes a private `setup.profile` with optional student grade, two-letter country code and focus choices (`math`, `rw`) or an instructor-only `tutor` flag. A student photo goes to `studentOnboarding.photo` as a cropped JPEG data URL of up to 28,000 characters. Registration accepts up to 38,000 bytes. Unknown setup fields are rejected. |
| Registration response | Generic 202 with `verificationRequired`, normalized email and `emailDelivery`. The browser does not infer address ownership or actual delivery from this response. Existing email claims, credentials and records remain unchanged. Delivery tests inspect the actual fixture mailbox instead of relying on the retired per-address delivery flags. |
| `GET /api/auth/setup` | Only AI and Dynamic registration baseline availability. The server rechecks a requested workspace at registration. Signed-in eligibility and appearance continue to use the existing entitlements service. |
| `PUT /api/auth/setup` | Accepts only `stage` and `expectedRevision`. Requires the request marker, origin validation, a verified session and matching account header. A conditional account write updates only setup. Stale requests receive 409. New registrations that include a profile start at `ready`. Older clients start at `welcome`. Additional stages are student-only `personalize` and terminal `complete`. The UI resumes the saved stage on dashboard entry and defers to active exams or unresolved workspace conflicts. |
| Session and profile | Self-service responses include the account’s optional setup, verification and link status. Existing accounts without setup keep their current entry path. Directory projections exclude the private fields. Public session discovery reports Google availability. |
| `POST /api/auth/google` and `GET /api/auth/google/callback` | Login, link and unlink use the existing session and rate-limit infrastructure. The callback accepts only the configured HTTPS host and redirects to fixed local destinations. |

Before an account exists, the user can opt into a tab-scoped registration draft for 30 minutes after the last change. The form explicitly selects allowed fields. It never restores a password, profile photo, staff acknowledgement, OAuth secret or email token. A restored draft remains untrusted. Discarding, switching modes, submitting successfully or loading a signed-in account clears it. Persistent setup is stored privately under the account. Workspace saves and imports cannot grant access, change setup state or replace credentials.

Optional import reads one UTF-8 JSON result of at most 2 KB in browser memory. It checks the extension, declared type when present, exact fields, date, allowed source and section scores. The file input is cleared immediately. Confirming copies the four values into editable fields. Discard or close removes the preview. Only a confirmed, enabled result is submitted as self-reported. For example, the importer accepts `{"date":"2025-06-07","source":"Official SAT","rw":650,"math":700}`. PDFs, scans and remote file uploads are outside this importer. Manual entry remains available.

## Security and provider setup

Registration, reset and resend use uniform public responses for eligible and unknown addresses. Network email work runs through Next.js `after` to keep provider delays and errors out of the response. Monitor sanitized delivery failures and confirm the host supports post-response work. The loopback-only local mailbox stays synchronous. Unknown email sign-in performs password derivation. Verification links remain one-use for 24 hours. Password reset links expire after 15 minutes and advance the session generation when redeemed. Authentication failure during an account-scoped operation triggers a session check before recovery. Unconfirmed work remains in the existing account-specific recovery flow.

Google uses `openid-client` with fixed Google endpoints, the code flow, PKCE S256, a random state and nonce, RS256 signature verification via Google JWKS, issuer, audience, authorized party, time and verified email checks. A five-minute HttpOnly Secure SameSite=Lax host-only cookie references an atomic single-use server record. The server never returns provider tokens to the application client. A Google email match alone never creates or links an account.

1. Configure the canonical HTTPS application origin in `SAT_PUBLIC_BASE_URL` without a path, credentials, query or fragment. Configure the Google consent screen and create a Web application OAuth client. Register that exact origin plus `/api/auth/google/callback` as the authorized redirect URI. Use the OpenID and email scopes and authorize staging testers.
2. Set `SAT_GOOGLE_CLIENT_ID` and `SAT_GOOGLE_CLIENT_SECRET` in the server secret store. Keep secrets out of client variables and commits. Allow outbound Google token and signing-key requests. Preserve the request origin and HTTPS scheme at trusted ingress and redact callback query strings from logs.
3. Use private Redis or Blob storage. Configure `RESEND_API_KEY` and `SAT_RESET_EMAIL_FROM` with a verified sender. Test inbox delivery, recovery, expiry and rate limits with disposable verified accounts. Local runs use the private outbox or isolated provider fixture.
4. Sign in with a verified SAT Studio password account, open Settings and confirm the current password. Choose the matching verified Google address. Linking rechecks the original account, password generation and browser session before storing the issuer-bound subject digest. Subsequent Google login requires both that digest and the matching verified address. Disconnect requires the current password and revokes older sessions. Test cancellation, mismatched identity, replay, unlink and relink on staging. Google is hidden when configuration is incomplete.
5. Leave checkout and deployment disabled. Staging still needs live Google and hosted mail checks. The billing and AI regressions use fixtures.

## Integration handoffs

- **Agent 2.** The roadmap calls `proposeStudyPlan` with the existing workspace and authorized commitments. The commitments hook takes an optional second account ID for stale-tab protection. The diagnostic uses `openDiagnostic`. Self-reported scores remain separate from question evidence. The new private goal and learning preferences affect the welcome guidance. They do not silently change ranking, grading or tutor prompts.
- **Agent 3.** The existing full-width sticky progress rail retains keyboard backtracking, completed/current/upcoming states and reduced-motion behavior. The pinned rail masks scrolling text with the page canvas. Review the scoped welcome module, registration fields, role handoffs and allowed color controls in both themes. Preserve the account, active exam, conflict and eligibility guards when integrating the entry point.


## Verification

The local runs used disposable accounts, an isolated Redis-compatible fixture, a private local mailbox, test email transport and Chromium. Google tests generated a signing key locally and exercised the real OIDC client against simulated token and public-key endpoints. No production credentials or student records were used.

| Command | Local result |
| --- | --- |
| `npm ci --no-fund --no-audit` | Passed with the committed lockfile. |
| `npm audit --omit=dev --audit-level=high` | Passed with zero vulnerabilities reported. |
| `npm run typecheck -- --incremental false` | Passed. |
| `npm run audit:source` | Passed. The existing 11 unreferenced component candidates remain advisory. |
| `npm test` | All 503 tests passed with no skips. Includes signed OIDC responses, wrong issuer, audience, signature, nonce, state, expiry, wrong account, changed session, replay, setup isolation, invalid scores and permission escalation. |
| `npm run build` | Passed. Autoprefixer reported existing compatibility warnings for alignment in unrelated stylesheets. |
| `npm run verify:exam-bank-client` | Passed. The scan checked 113 browser assets against 247 private explanations. |
| `npm run test:integration` | Passed against isolated storage and mail. Covers verification and resend, interrupted writes, reset, session invalidation, logout, stale setup revisions, role restrictions, workspace persistence, plan gates, pricing and account isolation. |
| `npm run test:local-auth -- --require-browser` | Passed 53 mail-policy cases, HTTP origin and local mailbox checks and the Chromium account journey. Covered role guides, sticky navigation, draft restore without passwords, invalid and confirmed JSON import, section validation, signup, verification, planner entry, refresh and backtracking, both workspaces, appearance, reset and session expiry. |
| `SAT_BROWSER_TESTS=1 npm run test:integration` | Passed on the local implementation build. Includes 512 AI and Dynamic viewport checks, both themes, reduced motion, all five role menus, diagnostics, planner preview and approval, exam recovery and completion, classroom consent, billing fixtures and the plan matrix. |

The full local browser run started before the final form and mail refinements. The updated account suite and production API suite passed again separately, including expiry and resend. The additional `verifyRoleOnboarding` browser group also passed in isolation against the production build. It creates verified student, parent, learning center and instructor applicant accounts, reloads at 360 px with reduced motion, follows each primary action and reads back both setup and permissions. The PR workflow runs the combined suite on the current revision.

### Homepage design follow-up

The sign-in and five-step registration update passed TypeScript, the source audit, 505 unit tests, the production build, the client exam-bank scan, the isolated API suite and the local authentication browser suite. Chromium exercised the student path in light and dark themes at widths from 320 to 1280 pixels. Separate verified signups for Parent, Learning center, Tutor and Instructor confirmed the saved role and permission state. The test mailbox and storage were disposable. Live Google credentials were unavailable.

### Browser evidence

The earlier PR #47 images below use a synthetic learner. The distant SAT date is a deterministic fixture. The dates and scores do not represent a real learner or a predicted outcome.

- [Section goals and pinned progress on a phone](verification/onboarding-section-goals-mobile.png)
- [Personalized roadmap and planner suggestion](verification/onboarding-roadmap.png)
- [Eligible appearance controls and benefits on a phone](verification/onboarding-benefits-mobile.png)

The [PR checks](https://github.com/abodulla/sat/pull/47/checks) identify the workflow for each revision. Its `sat-browser-artifacts` archive includes the wider role, viewport and theme matrix and a revision manifest. The workflow retains those archives for 14 days.

## Change references

- [Implementation and tests, d28ddef](https://github.com/abodulla/sat/commit/d28ddef4eaf5a6229786031ceb776723809dde8b)
- [First-session regression coverage by role, 5357520](https://github.com/abodulla/sat/commit/5357520b7606a0dcb91d811f20182e7e5f8b6112)
- [Draft pull request #47](https://github.com/abodulla/sat/pull/47) and [branch commit history](https://github.com/abodulla/sat/pull/47/commits) against `dev-compined-workspaces`
