# SAT Studio recovery and moderation

## Restore one workspace

A cloud snapshot holds the first successfully archived save of a UTC day. Settings lists only the most recent 14 UTC dates. A missing day can mean no saves or an archive failure. Check for `workspace-backup-write-failed` warnings. A storage TTL of 15 days allows for the date boundary. These snapshots share the primary store and cannot recover loss of that store.

1. Have the account owner finish any active exam. Save outstanding edits, download a private progress export and pause editing on other devices. Check the signed-in account. The server derives the workspace from the session.
2. In Settings, open the private backup list and preview the desired date. Confirm the target, saved work and date. Discard damaged files. The server checks the stored UTC date, structure, absence of a live exam token and SHA-256 digest. A digest detects accidental changes. Anyone able to rewrite both data and digest could replace the record, so restrict write access.
3. Use the confirmation in Settings. The restore requires both the live account revision and the preview checksum. An unavailable snapshot returns 404. A conflict returns 409. A different backup returns 412. A missing preview returns 428. For any of these, keep the private export, reload and preview again. Never force a write or replace the revision manually.
4. Check the plan, target, practice history, current draft and completed exams. The current practice draft takes precedence. Completed attempts must stay completed. Exam history is archived independently. Check each guardian separately, especially attendance and assignments. Account roles, login credentials, sessions, grants and revocations live outside the snapshot.
5. To reverse a restore, use Undo before editing again. It requires the exact resulting revision and checksum of the previous data. The checkpoint expires after 24 hours. If it no longer matches, compare the private export against current work and reconcile in an isolated copy. Stop on any access mismatch. Record the UTC date, revision and outcome without storing names, tokens or answers in incident logs.

## Rehearse away from production

Use a fresh checkout, disposable storage, fictional accounts and loopback services. Remove all production provider credentials and disallow external delivery. Install dependencies and Chromium before the rehearsal. Keep mail, billing, model calls, callbacks, invitations and background jobs isolated throughout.

- Run `node --experimental-strip-types --test test/workspace-backups.test.ts`. The cross-store case uses separate temporary directories, transfers the verified progress snapshot, reopens the destination, undoes the change and rejects stale rollback. The source grant stays separate from the destination revocation. No delivery adapter runs.
- Run `npm run build` and `npm run test:integration`. The preparation suite exercises actual HTTP restore and undo, altered contents, mismatched accounts and revisions, a revoked report and the independent second guardian. The loopback mail count must remain unchanged across recovery. Run `SAT_BROWSER_TESTS=1 npm run test:integration` for the preview, confirmation and reload journey.
- For a provider disaster drill, the storage operator needs a protected off-site checkpoint, a verified manifest and a clean isolated destination. Check the manifest, schema and TTLs first. Recover learner progress separately. Reconcile permissions with current grants and the latest revocation history. If either is unavailable, keep sharing and all external delivery off. Never revive stale session, invitation, password-reset or exam tokens. Test fresh authentication, cross-account denial, revocations, counts and rollback before any separately authorized cutover. Preserve the previous destination for rollback. No hosted cutover was performed here.

## Student chat

Leave `SAT_STUDENT_CHAT_ENABLED=0`, `SAT_CHAT_MODERATION_CONFIRMED=0` and the moderator roster empty without actual assigned coverage. A staffing owner must confirm responsible admins, escalation contacts, review hours, appeal handling and the retention policy before enablement.

Only verified students without pending staff access can participate. A rostered administrator must claim coverage. One shift lasts an hour. Pause before handover. The server checks role and expiry on access. Review queued posts before publication. A report hides the post and routes personal information and unsafe content to escalation. Resolve escalations under the approved safeguarding procedure. Blocked parties cannot see each other's posts.

Any administrator can issue the emergency pause action. Rostered staff have the pause control in the moderation panel. For an extended shutdown keep the deployment switches off. Confirm a student sees no feed and cannot send. A suspended learner retains the appeal path. A successful appeal returns unexpired content to review. Expired text stays removed. Check the audit for the actor, action, time and case ID.

Ordinary posts expire after the configured 1–30 days. Open safety cases and audit events have a 90-day horizon. The audit is bounded to 5,000 entries. Active suspension references and blocks remain for enforcement. Cleanup runs on access while enabled. Before long shutdowns, the operator must account for stored data and any provider backups in the retention process. No scheduled external purge or human coverage is assumed.
