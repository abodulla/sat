# SAT Studio Codex handoff

**For a new session, start with [project instructions](../PROJECT-INSTRUCTIONS.md) and [AGENTS.md](../AGENTS.md).** The snapshot below predates the combined workspaces and invitation-only registration. Its next action, counts and verification results belong to that earlier revision.

> **Branch policy:** Historical implementation branches and validation results in this document are evidence only. All current development and pushes must use `dev-compined-workspaces` exclusively; never push or merge into another branch. See [AGENTS.md](../AGENTS.md).

6 December 2026 · Branch `dev-v2-dashboard`

This is a historical handoff. See the [workspace review](WORKSPACE-REVIEW.md) for the current navigation, validation evidence and open launch decisions.

## Recovered state

The checkout was clean at `1513872` and fast-forwarded to the actual Phase 1 stopping point, `079e77c`. That commit includes the [97-entry feature inventory](PHASE-1-FEATURE-INVENTORY.csv), the [platform audit](PHASE-1-PLATFORM-AUDIT.md), and the related code changes. The historical roadmap and workflow reports describe earlier revisions. No existing worktree edits needed reconciliation.

## Phase 3 educational content

Fresh practice and exams use 68 original Reading & Writing choices, 62 Math choices and 24 Math numeric-entry questions. All 30 mapped skills have content across three difficulty levels and a linked lesson. The question bank supports whole-catalog search and skill filters, and the full-length adaptive routes were tested against the new bank. Historical question IDs and student results remain compatible. See the [content inventory, provenance and validation record](PHASE-3-EDUCATIONAL-CONTENT.md).

## Completed in Phase 2

- Account entry, email confirmation, and recovery use the existing authentication routes and storage. Failed account writes leave verification and recovery links usable. The account write redeems the link and, for password recovery, advances the session version. A login validated against an older password cannot receive a session from a newer generation.
- A verification or recovery link opens its form even when the browser already has a session. The resend email field remains editable. Clean sign-out revokes the session and returns to sign-in without writing the loaded workspace snapshot. Sign-out flushes pending edits through the revisioned queue and preserves conflict recovery.
- Signed-in pages use a role-validated `view` query parameter. The five workspaces support reload, Back and Forward. Restricted views fall back to Overview, and payment returns still open the buyer's billing view. Short practice drills reset when leaving Practice through workspace or browser navigation. Saved results and resumable exams use their existing storage paths. Classroom selection, open forms, and draft filters are local to the view.
- Center Calendar now includes a **Sessions only** filter. The screen and downloaded calendar apply the same filter to the currently authorized data. The duplicate Sessions menu entry was retired.
- Staff Approvals includes continuation through the indexed queue, with bounded reads and current role checks. Non-primary administrators only receive eligible instructor requests. The queue uses offsets into the live index, so concurrent new requests can change page boundaries. Refresh from the first page to review newly indexed requests.
- Sample workspace records now live in a test fixture. Production progress uses stored account data, and optimistic score, bookmark, task and drill messages identify pending cloud sync. No pass pricing, benefits, merchant configuration or launch settings were entered.

## Phase 2 follow-up

- Live workspace revisions now include the account scope. A stale tab cannot save or restore into a second account even when the two accounts start with identical data. Older open tabs must export unsaved edits and reload. Existing stored records and archive checksums require no migration.
- Workspace recovery, backup previews, exam history, profile edits and sign-out in the current browser client reject an account switch before acting on the second account. The retry screen distinguishes a temporary session-check failure from a signed-out session without changing the stored login.
- The workspace shell removed the remaining unreachable demo status labels. The [architecture](ARCHITECTURE.md) now describes all five workspaces and their server and storage boundaries.

## Architecture and data

Next.js renders the public pages and the authenticated React workspace. Route handlers use server-side session cookies and current roles, with ownership and consent checks for classrooms, learner data, links, pass purchases and administration. Redis or private Blob stores the application records. The local file adapter is for development. Relationships use explicit account IDs, ownership, enrollment and consent references, with conditional writes and version checks where state can change concurrently. There is no relational schema or migration to run for this batch. Existing keys, historical records and archived SAT data remain compatible.

## Workspace verification

| Workspace | Isolated evidence |
| --- | --- |
| Student, 24 menu destinations | Registration through verification and login, navigation, practice, classroom enrollment and work, full/compact exams, planner and workspace persistence, archived history, recovery, and private data boundaries. |
| Instructor, 13 destinations | Approved staff access, classroom ownership, enrollment, material and question authoring flows, assessments and grading, private messages, rubrics and center approvals. |
| Parent, 8 destinations | Registration and login, invitation and approval, shared learner progress, separate assignment sharing, revocation, and consent-scoped prepaid gift checkout with the provider fixture. |
| Learning center, 9 destinations | Registration and login, instructor connection and separate per-classroom approval, disclosure and enrollment, schedule and attendance changes, filtered calendar and report exports, revocation. |
| Administrator, 15 destinations | Provisioned sign-in, account and permission management, staff queue pagination, audit checks, primary-admin restrictions, and plan/payment review with the provider fixture. |

## Phase 5 student learning experience

- After email verification, students can set their SAT goal and take an optional, untimed diagnostic from Overview. Practice offers the same assessment to returning students. The 16 questions sample all eight SAT domains using original easy and medium questions.
- Submitted diagnostics use the normal practice grading and account save flow. The report shows section and domain counts, answer explanations, and a Study Planner shortcut. Results reopen from Score Progress and contribute to practice analytics and plan priorities. They report question accuracy only. Scaled scores entered from external reports have their own history, and SAT Studio simulations retain their exam reports.
- Study Planner uses completed work, saved availability, and authorized coursework to draft seven days of tasks. Students preview and approve the schedule before it appears in Calendar. Suggested practice opens with the relevant domain selected. Each day uses distinct suggested domains.
- The Study Agent reads the newest completed evidence and can explain the latest diagnostic with section counts and one next step. The usual explicit task approval and account restrictions still apply. The isolated provider fixture verifies the data sent to the model. Live model response quality requires a configured staging provider.

## Verification

Verification used Node.js 24, disposable accounts and isolated fixtures for storage, email, AI and Paymob.

| Check | Result |
| --- | --- |
| TypeScript and production build | `npm run typecheck -- --incremental false` and `npm run build` passed. |
| Unit tests | `npm test` passed all 451 tests, with zero failures or skips. |
| Local auth in Chromium | `npm run test:local-auth -- --require-browser` passed. Covers verified signup, fragment-based links, recovery with a pre-existing session, successful retry after a session-check outage, sign-out with a newer workspace in a second session and rejection of anonymous workspace access. |
| Isolated API integration | `npm run test:integration` passed. It exercised authorization across all five roles, exact consent revocation, invalid/expired reset links, retry after interrupted account writes, concurrent reset attempts, rejected workspace actions after an account switch, and staff queue continuation beyond 250 entries. |
| Browser integration | `SAT_BROWSER_TESTS=1 npm run test:integration` passed against the production build. It covered 69 role menu destinations in desktop and mobile light/dark, reload and history navigation, delayed practice responses, classroom feedback, local sign-out and resume, both the 98-question and compact SAT exams, snapshot recovery, consent and prepaid billing fixtures. |
| Browser assets | `npm run verify:exam-bank-client` passed. It scanned 88 browser assets for 93 private answer explanations. |
| Source and formatting | The source audit passed with two existing unused-component advisories. The repository has no standalone lint command. `npm run format:check` reports the same 287 files as the Phase 1 baseline. |

## Remaining work and blockers

1. **Hosted verification and recovery.** Run inbox-delivered signup, resend and password reset on an authorized staging deployment. Repeat the five-role data-access and persistence smoke tests with the intended Redis or Blob backend, run a private file round trip and an isolated hosted restore drill. The workspace has no staging account, test inbox, or authenticated Resend, Redis or Blob service access.
2. **Hosted learning services.** Verify provider-backed tutor and agent behavior and review outputs using a staging model configuration. This workspace has no live model configuration.
3. **Paid launch.** Keep checkout closed until the owner approves exact EGP prices, deliverable prepaid benefits, terms, refunds and support details and provides authorized Paymob sandbox access. Run checkout, callback, receipt and refund checks there. Existing fixture coverage does not establish merchant readiness or settlement.
4. **Content release.** Obtain independent educator review and owner sign-off for the current authored bank. Keep legacy question records available for compatibility while their item-level rights evidence is unresolved. Expand the thinnest skill pools after review. Publish approved privacy, prepaid pass and support details when available.
5. **Lower priority.** Keep the existing bounded directory model until operational scale warrants changing storage.

## Next action

With staging access, create a disposable student account from the staging sign-up screen. In the designated inbox, redeem verification and recovery links, confirm that a prior browser session can no longer access the workspace after reset, sign in with the new password, then confirm a saved study task survives a second session. Record the staging evidence here without including addresses, tokens or secrets.
