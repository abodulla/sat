# Phase 7 · Parent and Learning Center

Local verification on `dev-compined-workspaces`, started at `022729c` and fast-forwarded through `a5e71fd` to `d2c114f`. Only disposable, invitation-verified accounts and loopback fixtures were used. The closed beta, checkout, pricing, shared licensing, F05, workflows and deployments are unchanged.

## Scenarios

| ID | Entry point in both layouts | Evidence |
| --- | --- | --- |
| P11 | Parent → Notifications → Prepaid gifts | Preview binds the approved learner and plan. Concurrent callbacks and a lost response produce one stored test transaction. The preview shows the highest hourly allowance per feature across this guardian’s gifts. Expiring one overlapping pass leaves the other end date intact. No billing orders, live access or new sharing permissions appear. |
| F12 | Active simulated gift | Schedule without text, edit, reload, cancel, reschedule and reopen when due. Stale edits and early delivery fail. Concurrent delivery attempts return the same persisted receipt. |
| C15 | Center → Classrooms → Manage classroom → Sponsored study seats | Review two learners, reject an unconfirmed or stale batch, interrupt the conditional write, retry and verify both seats. Expiry removes sponsorship while the independent personal allowance and saved study task survive. |
| C16 | Center → Reports → Filter by classroom → Center assistant | Report and date references accompany rule-based drafts. No writes before confirmation. Each confirmation saves only its proposed class notice or calendar event. A changed timetable or revoked instructor connection blocks the old proposal. |
| L16 | Sponsored study seats → Seat demand forecast | Five enrollments across two classes yield three unique learners. An active gift reduces demand to two. Full allocation reduces it to zero. After expiry, a gift and a personal pass leave one learner with only Free access. Changing that license to Plus removes the remaining demand. Reads and previews leave the seat ledger unchanged. |

## Local checks

**Dynamic 5/5 · Studio AI 5/5** on the synchronized build. One screenshot timed out during parallel regression testing on the intermediate build. The complete standalone Chromium rerun passed without changing the checks or timeouts.

- The checkout at `d2c114f` plus this batch passed `npm run typecheck -- --incremental false`, `npm run build` and `npm test` with 868 passes, zero failures and zero skips. The exam-bank check scanned 169 client assets for 1,539 protected explanations.
- API-only execution passed all five scenarios in both modes. Tests also rejected mismatched accounts, cross-origin writes, unauthorized roles, stale confirmations and unapproved learners. Replaying callbacks, edits and deliveries used the persisted records.
- Chromium exercised light and dark themes at 320, 390, 768, 1366 and 1920 CSS pixels, plus 200% CSS zoom at 1366. The checks use keyboard actions, reduced motion, focus and horizontal fit assertions. Selected phone screenshots were reviewed. This covers CSS zoom and component behavior, without a browser-native zoom or screen-reader audit.
- The unchanged Phase 5 and 6 integration suites passed with Chromium on the earlier `022729c` build with these features, before the final gift allowance display and Student/Instructor synchronization. The English-platform regression led to replacing the native date field with the existing English date and time picker.

## Isolation and integration

- Test gifts and batch writes require local-file development or the loopback Redis and payment fixtures. Use an active test pass from the billing catalog and a provisioned seat budget. The tests create both in disposable storage. The personal coverage regression seeds a pre-existing pass in the in-memory fixture only.
- Delivery is simulated when the Parent panel is open or reopened. It rechecks permission and the server clock. No external messages, recurring jobs or provider payments are involved.
- The Center forecast reads authorized enrollments, active plan and grant information, prepaid coverage, sponsorships and isolated gift projections. It exposes no billing details. The assistant uses current report, schedule and audience checks.
- For final integration, register `verifyParentCenter` from `scripts/phase7-parent-center.mjs` in the shared runner with a fresh admin session and the same fixture context as `runAcademic` (including `interrupt`). Set `SAT_BROWSER_TESTS=1` for Chromium. The local run selected that export in an in-memory copy of the fixture harness. The checked-in runner is unchanged. No navigation or global configuration edits are needed.
