# SAT Studio Phase 4 completion report

> **Branch policy:** Historical implementation branches and validation results in this document are evidence only. All current development and pushes must use `dev-compined-workspaces` exclusively; never push or merge into another branch. See [AGENTS.md](../AGENTS.md).

The [shared contract in #43](https://github.com/abodulla/sat/pull/43) and [student workspaces in #45](https://github.com/abodulla/sat/pull/45) are integrated on `dev-compined-workspaces`. [Phase 4 PR #44](https://github.com/abodulla/sat/pull/44) combines both with the plan service and server-side access checks.

**Acceptance is 100% (10 of 10 engineering areas) when the [final validation checks for #44](https://github.com/abodulla/sat/pull/44/checks) are green.** Before that run succeeds, nine of ten areas are verified (90%). The final area requires the full five-role Chromium suite on the combined branch. Payment activation and deployment remain separate owner decisions.

## Acceptance status

| Area | Status | Evidence |
| --- | --- | --- |
| Shared contract integration | Verified | Merge `9e767f4` is an ancestor of the tested Phase 4 branch. The shared types and API contract are tracked in this checkout. |
| Central server entitlement engine | Verified | Current role, catalog availability, per-role standard access, immutable plan version, expiration, scope, grants and concurrent allowances. |
| Prepaid plan lifecycle | Verified | Version publication, plan activation and deactivation, assignment replacement, manual and promotional grants, UTC expiration and preserved history. |
| Administrator controls | Verified | Feature matrix, catalog and account revisions, standard access, feature availability, account assignments, grants, usage and audit. |
| My Plan | Verified | Current access, role-eligible comparisons, plan change review, remaining usage, expired status and history. Customer changes remain unavailable while checkout is held. |
| Payment readiness | Verified | Checkout approval interlock, existing isolated payment tests for idempotency and reconciliation, and auditable plan activation design. |
| Non-student role workflows | Verified | Classroom and assignment operations, instructor analytics, parent consent, center management, aggregate reporting and administrator authorization. |
| Storage compatibility and safety | Verified | No data backfill or SQL migration. Existing data remains compatible with the new versioned records and conditional writes. |
| Phase 3 presentation wiring | Verified | The merged student UI uses effective preferences, both mode decisions and gated learning results. Focused Chromium verified the fallback, restricted appearance and vocabulary controls, and saved-mode restoration after a pass change. |
| Build and security verification | [Required checks](https://github.com/abodulla/sat/pull/44/checks) | GitHub security, test and browser-acceptance jobs cover the final combined tree. |

The percentage measures engineering acceptance across ten equally weighted areas. Commercial launch requires separate owner approval.

## Architecture and API

The entitlement service reads the authenticated account role and private role, plan and grant state. Its decisions gate product operations separately from classroom authorization, family consent and organization permissions. AI and Dynamic workspaces continue to share one learner record. Preference saves are scoped to the current account and use optimistic revision checks. Expired permissions suppress effective values while retaining the saved preferences for renewed access.

The administrator can set per-role standard access, suspend individual features platform-wide and publish versioned plan benefits. Account changes and their audit events commit together. All allowance consumption happens through the existing storage adapters' conditional write interface. Plan or feature changes do not mutate academic records.

The [shared contract](PHASE-4-ENTITLEMENTS.md) documents feature IDs, workspace and preference integration, and denial formats. The [operations guide](PHASE-4-OPERATIONS.md) documents plan administration, metered operations, HTTP endpoints, storage compatibility and rollback.

## Validation

Local checks used a clean checkout of the combined implementation at `fd1f95c`, including the approved Phase 3 changes from `d4adb20`. The full CI result is recorded against the PR head to include any documentation changes.

| Check | Result |
| --- | --- |
| `npm run build` and `npm run typecheck -- --incremental false` | Passed. |
| `npm test` | 492 passed, zero failures. Tests include all roles, concurrent allowance reservations, exact expiration, plan history, preference revisions, grants and platform suspensions. |
| Isolated `npm run test:integration` | Passed. Covers stale account context, unauthorized administration, cross-account and organization access, consent revocation, direct feature endpoints, metered read origin checks, provider fixture behavior, and academic record preservation. All three AI routes rejected stale accounts before provider calls. A mixed allowed and denied preference patch left the entire record unchanged. |
| Broader `SAT_BROWSER_TESTS=1 npm run test:integration` | The [browser-acceptance job](https://github.com/abodulla/sat/pull/44/checks) runs all five roles, both student designs and themes, full and compact exams, center roster and reports, classroom feedback, fixture checkout and refunds, plan administration and mobile My Plan. |
| `npm run verify:exam-bank-client` | Passed. Checked 110 client assets for 247 private answer explanations. |
| `npm run test:local-auth -- --require-browser` | Passed 53 local mail policy cases and Chromium sign-up, verification, login, password reset and session invalidation. |
| Dependency, source and format checks | Production dependency audit found zero vulnerabilities. Source audit passed with 11 advisory candidates. The repository has no standalone lint script. `npm run format:check` failed on 351 files, all present in the 353-file Phase 3 baseline warning list. |
| Focused `SAT_PHASE4_BROWSER=1 npm run test:integration` | Passed the updated lesson checks, restricted student controls, Dynamic fallback, AI and appearance restoration, plan matrix, manual replacement, remaining usage and mobile My Plan history. |
| Phase 3 appearance compatibility | 58 schema round trips passed. Unit tests cover one-time adoption of legacy revisions, recovery after downgrade and invalid mixed patches. API tests verified both endpoint formats, revision conflicts and denied direct vocabulary changes. |
| Checkout approval hold | A read-only production build check used a complete synthetic provider configuration and confirmed checkout stayed closed without approval. |

The development integration suite used disposable accounts, a Redis-compatible fixture and loopback billing and AI providers. The local-file adapter verified contention and independent reads across service instances. No hosted storage or merchant verification was required for these checks.

## Remaining dependencies and known issues

- The [Phase 3 handoff](https://github.com/abodulla/sat/pull/45#issuecomment-7740578200) and [initial compatibility test](https://github.com/abodulla/sat/pull/45#issuecomment-7740847234) identified three AI route conflicts, an overlapping deployment setting and different default lesson rules. The combined implementation preserves the merged hourly behavior and verified pass terms. Explicit commercial decisions and usage limits apply before model calls. The original lesson assertion and the commercial denial tests now pass together.
- The [wiring guide](PHASE-4-OPERATIONS.md#student-workspace-wiring-for-pr-45) covers the single preference revision, retained historical settings, workspace fallback and compatibility endpoints. The student role keeps the appearance controls shipped in Phase 3 unless restricted by configuration.
- Independent practice and Question Bank content endpoints now require a signed-in account. Existing public information pages and the static guided guest tutor response remain available.
- Current provider callbacks and reconciliation continue to operate on historical payment orders. Future paid activation requires approved prices and benefits, an immutable mapping from provider offers to commercial plan versions, and staging verification. Checkout and renewal remain closed.
- Commercial storage uses one catalog document and one document per account. Long-term retention and organization-wide usage analytics need an indexed storage design if document sizes approach provider limits.

## Commits and pull requests

| Work | Commit | Pull request |
| --- | --- | --- |
| Shared entitlement contract | `d3182a03cab0a3ac7c38d48d5e5bfe18a8e963bf` | [#43](https://github.com/abodulla/sat/pull/43) |
| Phase 4 implementation | `37ea9b1b24ecff1d20c41b4e34aeefe46f3f9aef` | [#44](https://github.com/abodulla/sat/pull/44) |
| Account assignment response correction | `b7ac37938b30077a298eca91e1645b82a5af28d3` | [#44](https://github.com/abodulla/sat/pull/44) |
| Metered read origin protection | `2303ad11641fe3d18e5b89a35fb58620b7ea2315`, `fb3c58757950aca340ab8766e4a8a29fbc093b9c` | [#44](https://github.com/abodulla/sat/pull/44) |
| Approved foundation merge | `9e767f4fbc9590e7ce72c40089ed035c75964a3f` | [#43, merged](https://github.com/abodulla/sat/pull/43) |
| Integration branch sync | `3bcf8c6ca935682dc9f0b955c9c3471ff8a51e7f` | [#44](https://github.com/abodulla/sat/pull/44) |
| Disable automatic Phase 4 Git deployments | `f6f5b8ef2ec29f06f3a11ee970da383955ee3380` | [#44](https://github.com/abodulla/sat/pull/44) |
| Appearance adapter, authorization and stale lesson guard | `7b3ed9677d161ed759ea23b80d5a1efc2a0da7bb` | [#44](https://github.com/abodulla/sat/pull/44) |
| Shared lesson access regression tests | `d6f6327da981d5a457ebbdfc3b39a265108e2f74` | [#44](https://github.com/abodulla/sat/pull/44) |
| Phase 3 integration baseline | `d4adb20c4d751690c23e3665f3ca964674242fe0` | [#45](https://github.com/abodulla/sat/pull/45) |
| Combined Phase 3 and 4 implementation and tests | `fd1f95cb021a477a45d1143679492f9e2523cbd4` | [#44](https://github.com/abodulla/sat/pull/44) |

The Phase 4 PRs target `dev-compined-workspaces`. The owner approved the hyphenated branch names `dev-phase-4-foundation` and `dev-phase-4`. No production migration, payment activation or deployment was requested as part of verification.
