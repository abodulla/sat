# Preparation verification

Scope is `dev-compined-workspaces`, starting at `696ea486a5eb4c96a8aef5e03dd932e651e3ee0b`. Live guardian updates and the review packet continue from `49a182926a3d68eefe7cdc141392626bd6c60822`. The work uses isolated fictional accounts. No live invitations, payments, releases or production configuration changes are part of this verification.

**Gate remains open.** The automated results below cover the application and isolated storage. Independent academic and rights review and real moderator staffing have no recorded approval. Keep chat and checkout closed.

## Acceptance audit

| Task | Evidence and scope | Result |
| --- | --- | --- |
| WORK-01 | `scripts/test-local-auth.mjs` follows an invited learner through private verification, sign-in, saved goal, interrupted phone practice, desktop resume, grading and mistake review. It checks password reset, previous-session invalidation and login with changed credentials. | Passed locally in Dynamic and Studio AI |
| BACKUP | `test/workspace-backups.test.ts` uses two independent storage directories. `scripts/test-preparation-integration.mjs` checks corrupted snapshots, the two revisions, conflicts, undo, revoked access, sibling isolation and no delivery during recovery. Browser acceptance covers typed confirmation, import and reload. | Isolated rehearsal passed |
| SHARING | `scripts/test-completion-integration.mjs` checks real attendance records, separate assignments and score redaction. Preparation tests cover siblings, two guardians, credentials, mid-export withdrawal, report denial and guardian AI denial. Notifications use the current projection. There is no public learner-report sharing URL. | Passed on loopback. A second browser session cleared a score while an earlier report was in flight, discarded that report and reconnected safely |
| SAVE | `scripts/test-local-auth.mjs` uses Chromium offline mode and separate phone and desktop sessions in both modes. HTTP tests check draft equality, stale revisions, competing grading requests, identical retries and rejection of a changed guess. | Passed locally |
| QA04 + WORK-04 | `test/beta-readiness.test.ts`, `test/exam-content.test.ts`, `test/vocabulary.test.ts`, browser playback, fixed-form API attempts and [item-level review evidence](docs/review/README.md). Admin content governance reports usable inventory separately from coverage and rights declarations. | Counts passed. Human review outstanding |
| CHAT-PREP | `test/preparation.test.ts`, `test/beta-readiness.test.ts` and preparation integration cover eligibility, coverage expiry, handover, duplicate sends, approval, block, report, escalation, suspension, both appeal outcomes, expiry, audit and pause. | Isolated tests passed. Default configuration denies reading messages and sending. Disabled pending staffing |
| EXAM | `scripts/test-integration.mjs` checks normal expiry, authorized extra time, refusal after revocation, server timestamps, stale timers, reconnect, concurrent submissions and one completion receipt. Browser acceptance includes the full break and numeric math. | Passed locally |
| ROLES | API and browser suites cover student, parent, instructor, center and administrator. They check multiple guardians, sibling boundaries, branch isolation, pending staff and the primary-admin restriction. | Passed locally |
| AC02 + WEB01 | Invitation claims are atomic, account-bound and single-use. Local auth and integration exercise private issuance, invalid invitations, verified email, session scope and recovery. | Passed locally |
| WEB08 | `test/preparation.test.ts` checks public pricing. Billing tests separate disabled checkout from explicitly configured loopback purchase and refund flows. | Passed locally. No live checkout |
| ST04 | `scripts/test-browser-acceptance.mjs` and `scripts/test-platform-pages-browser.mjs` check search, section, skill, difficulty, position, reload, navigation, account changes and both modes. | Passed locally |
| REVIEW | Mastery tests require five fresh correct answers on the exact skill and a later independent question. The isolated grade timestamps exercise rejection at 24 hours and eligibility after 48 hours. Guesses, assistance, repeats and diagnostic evidence are excluded. | Passed locally |

## Inventory

| Item | Actual | Minimum | Counting rule |
| --- | ---: | ---: | --- |
| Unique practice questions | 501 | 500 | 189 other active choices and 312 original context questions. The 24 additional numeric drills are excluded |
| Full practice exams | 2 | 2 | Independent original Forms A and B, each with 54 Reading and Writing and 44 Math questions |
| Diagnostic | 1 | 1 | A 16-question sitting drawn from 32 dedicated items |
| Section exams | 4 | 4 | The two separately launchable two-module sections of each form. They reuse the corresponding full-form items |
| Vocabulary | 352 | 300 | Distinct terms with definitions and examples |
| Written lessons | 37 | 30 | Linked explanations, examples and two checks each |
| Video lessons | 10 | 10 | Local silent WebM lessons with native controls and a complete text alternative |
| Flashcards | 352 | 200 | The vocabulary deck with persistent review scheduling |
| Study guides | 5 | 5 | Step-by-step guides in Lessons |
| Practice challenges | 10 | 10 | Five-question skill sets with a four-correct goal and review |

All active choice, diagnostic, mastery and protected pools undergo ID, normalized stem, answer, explanation, domain, difficulty and rights-declaration checks. The 196 protected items are disjoint between forms. The 212 mastery items are separate from practice. New practice draws balance skills despite the large context deck. Previous numbered variants remain readable for saved work. Legacy content does not count toward the minimums. Difficulty is an instructional estimate. The forms report practice performance and have no official SAT calibration.

## Academic and rights evidence

[Review instructions](docs/review/README.md) link the 1,710 item and assembly records, 30-skill coverage table and 33 source fingerprints. `npm run review:content` checks the edition. `npm run review:packet` builds a private offline copy with questions, comparison keys, videos and exportable notes. Keep that copy and any reviewer notes private. The shared register omits protected prompts and keys.

Educators should prioritize the 319 Words in Context items among the 501 practice choices and evaluate answer uniqueness, distractors, difficulty and mixed-set balance. Obtain item-level author attestations or licensing records from the rights owner. The register traces 144 undeclared legacy items to repository history. They remain outside fresh draws. All decisions are pending.

## Evidence and continuation

See [the recovery and moderation runbook](docs/PREPARATION-RECOVERY.md). The English UI was tested with desktop and mobile viewports, light and dark themes, Dynamic and Studio AI. Arabic coverage includes a phone with the ar-EG locale, Arabic names and chat text, and Arabic-digit contact filtering. The application has no separate translated Arabic interface.

Server authorization is checked on each protected operation, including after asynchronous reads. A guardian opens an authenticated, uncached stream at `POST /api/consent-links/updates` before reading protected data. A change invalidates the display and pending reads, including pending exports and family gift choices. The client clears the view on disconnect, offline status, page hide, account change or failed verification. Reconnection requires a fresh read. The remaining 30-second refresh updates ordinary account data. An earlier isolated Chromium run cleared a score in 15 ms while a stale report was held back. Network delivery and loss detection still take time. Previously delivered downloads cannot be recalled.

Redis publishes a guardian-specific invalidation in the same transaction as the successful grant change. File and private Blob storage without a relay notify in-process listeners and compare permission records every 500 ms for other workers. For immediate cross-worker delivery with private Blob, configure a separate Redis REST relay using `SAT_FAMILY_EVENTS_REST_URL` and `SAT_FAMILY_EVENTS_REST_TOKEN` on the server. This leaves storage selection unchanged. The relay carries a hashed channel and the word `changed`. A five-second comparison repairs missed publications. Check the actual host for stream buffering and relay availability before relying on hosted propagation. No hosted configuration was changed or tested.

Cross-device recovery requires at least one confirmed sync. The 30-day grading receipt protects recent submissions. Older imported personal records have no retroactive server proof.

Local checks use Node 24 and isolated Chromium. GitHub Actions uses Node 22. Run the following from the repository root with the browser tooling in `.github/workflows` installed.

| Check | Local evidence |
| --- | --- |
| Type and source checks | `npm run typecheck -- --incremental false` and `npm run audit:source` passed. The latter lists 11 unused-file candidates for review |
| Lint | Standalone ESLint 9 with typescript-eslint 8 and react-hooks 5 on app, components, features, lib, scripts and test. Zero errors and 23 dependency warnings. The project has no packaged lint script |
| Unit tests | `npm test` passed 534 tests |
| Production dependencies | `npm audit --omit=dev --audit-level=high` reported zero vulnerabilities |
| Build and asset scan | `npm run build` and `npm run verify:exam-bank-client` passed. The scan checks 1,207 private explanations |
| Live updates | `test/family-updates.test.ts` checks worker and guardian boundaries. With redis-server and redis-cli on PATH, `node --experimental-strip-types scripts/test-consent-redis.mjs` passed using a private Unix socket. Only the successful change published |
| Review packet | Register checks and offline Chromium tests passed for key concealment, video decoding, note export, reimport and rejection of a mismatched edition |
| API | `npm run test:integration` passed with loopback adapters |
| Browser | `npm run test:local-auth -- --require-browser` and `SAT_BROWSER_TESTS=1 npm run test:integration` exercise real Chromium. The layout matrix spans 1,024 viewport checks |

[The first live-update run](https://github.com/abodulla/sat/actions/runs/50178114338) passed the test and security jobs but timed out waiting for the guardian overview error. The first document could consume the one-shot simulated failure before reload. The revised check finishes the first read, holds the outage through the reload, verifies HTTP 503 and the error state with no data visible, then requires a successful manual retry and rendered data or an explicit empty state.

For final revision evidence, match `git rev-parse HEAD` to the push run for **SAT Studio validation** on this branch. Inspect security, test and browser-acceptance and its artifact. Re-run any affected local checks and verify a new push run after repairs. The immutable run records the commit-specific outcome. Keep the gate open while subject specialists review keys, distractors, explanations and difficulty and the rights owner checks provenance. Confirm moderator coverage separately. No production changes are authorized by this checklist.
