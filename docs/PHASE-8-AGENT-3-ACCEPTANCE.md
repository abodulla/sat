# Phase 8 recovery and integration

The starting point was `b74cbf8` on `dev-compined-workspaces`. This extends [AD19](PHASE-7-ACCEPTANCE.md) and the [private recovery procedure](PREPARATION-RECOVERY.md). All accounts, services and records were disposable. Nothing was deployed.

## Q11 scope

- **Personal recovery.** The signed-in account determines the private namespace. The preview digest and current account revision are separate preconditions. Version 1 and the original unversioned format are readable. Unknown versions, missing lists, corrupt content, and snapshots containing an active exam are rejected. Confirmed practices survive restoration and completed exams have a separate durable archive. Explicit user restores can replace editable fields. Active exams block daily restore and undo.
- **Interrupted restore.** Previously the undo key depended on the restored content alone. A failed conditional write could leave a checkpoint reachable by a later ordinary edit with that content. A unique server marker now participates in the stored revision of each changed restore. Only the successful conditional write exposes the matching revision. The marker stays out of client data and daily archives. Checkpoint preparation still precedes the write, unused checkpoints expire after 24 hours, and replaying an unchanged save preserves the existing revision. The core HTTP test interrupts this exact write, edits to the same content, checks for no undo, rejects a stale request and retries. Preparation checks a successful undo, another account, duplicate undo, consent and mail.
- **Administrator recovery.** Both layouts use the same protected operation. It accepts no backup path or personal data. Two separate local file stores exercise integrity, reopening, recovery of one missing practice, retention of two confirmed practices, replay rejection, a later revocation, conditional rollback and stale rollback. Only counts, flags and elapsed time enter the report. Existing reports without timing remain readable.
- **Five-role recovery.** [The integration drill](../scripts/phase8-recovery.mjs) forks the populated core Redis fixture. It saves a versioned private file with a separate checksum, changes a learner target, revokes a family grant and center classroom management, and logs out another session. It replays changes, absolute expiries and deletions into a separate map. A truncated file and incomplete replay cannot be activated. Replaying twice must match the full confirmed fingerprint. Both source and candidate are checked immediately before the synchronous switch. Only then can the server read the recovered copy.

## Dynamic and Studio AI

Both layouts passed the student preview, typed confirmation, restore, reload, cancel and undo sequence with two manually recorded results. The UI test checks the exact original score records after undo. Both layouts passed the admin API checks for account mismatch, non-admin refusal, replay of the same command without a second result and stale revision refusal. The keyboard browser path also passed in both administrator layouts, including an initial 503, Retry save, a timed report, 200% reflow and persistent state after restart. The five-role drill uses the common protected server routes.

## Measured evidence

The final API run started with 640 keys. Six changed or new keys and one deletion yielded 641 confirmed keys. The verified copy preserved three practices, four exam records including selected answers, four classroom assignments and three submissions including graded work in the sampled accounts. The instructor and enrolled learner retained access. The guardian lost the summary, the center received 403, the old cookie received 401, and only the administrator could view recovery status. The same assertions ran after switching back to the frozen confirmed copy.

| Local operation | Measurement |
| --- | --- |
| Read, validate, reconcile twice, switch and verify by HTTP | 246 ms |
| Restore confirmed copy and recheck by HTTP | 195 ms |
| Confirmed keys lost, revoked grants restored, provider activity detected | 0, 0, 0 |

The browser-enabled run had 643 initial keys and 644 confirmed keys, with 477 ms for recovery and 504 ms for rollback. It also lost zero confirmed keys and detected zero provider activity. The full fixture includes temporary records, so counts can vary. Each comparison uses its own frozen source. Timing excludes fixture preparation and backup creation. These are observations on one machine. The shared drill performs no application writes during cutover and uses the surviving confirmed copy as the delta source. No live sender, AI or merchant endpoint is configured. Counts compare the loopback mail, model and payment fixtures. Raw records and cookies are excluded from the report. Temporary files are removed in cleanup.

## Reproduce

Use the [combined setup and commands](PHASE-8-ACCEPTANCE.md#reproduction). For a focused run after the build, use the following commands.

```sh
node --experimental-strip-types --test test/workspace-backups.test.ts test/service-operations.test.ts
npm run test:integration -- --core
SAT_BROWSER_TESTS=1 node --experimental-strip-types scripts/phase7-admin.mjs operations
```

## Limits

The local drill does not test a hosted snapshot, provider failover, an independent durable change log, or continued writes during a real cutover. A hosted operator still needs to fence writes and deliveries, verify off-site retention and access, recover to a separate destination, reconcile all acknowledged changes and revocations, verify authorization after rollback, and measure loss and elapsed time against approved objectives. The beta stays closed.
