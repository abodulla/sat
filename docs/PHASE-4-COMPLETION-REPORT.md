# SAT Studio Phase 4 completion report

**Verified completion is 90% based on nine of ten acceptance areas.** The owner-approved foundation merged into `dev-compined-workspaces` in [#43](https://github.com/abodulla/sat/pull/43). The synced `dev-phase-4` branch builds independently. [#44](https://github.com/abodulla/sat/pull/44) remains a draft. Student presentation wiring is still open on [#45](https://github.com/abodulla/sat/pull/45).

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
| Phase 3 presentation wiring | Pending | The [handoff on #45](https://github.com/abodulla/sat/pull/45#issuecomment-7740578200) covers workspace eligibility, one shared usage policy, effective preferences and gated learning responses. Combined browser acceptance is outstanding. |
| Build and security verification | Verified | Production build, type checking, unit tests, fixture-backed integration, focused Chromium and browser asset checks. |

The percentage measures engineering acceptance across ten equally weighted areas. Commercial launch requires separate owner approval.

## Architecture and API

The entitlement service reads the authenticated account role and private role, plan and grant state. Its decisions gate product operations separately from classroom authorization, family consent and organization permissions. AI and Dynamic workspaces continue to share one learner record. Preference saves are scoped to the current account and use optimistic revision checks. Expired permissions suppress effective values while retaining the saved preferences for renewed access.

The administrator can set per-role standard access, suspend individual features platform-wide and publish versioned plan benefits. Account changes and their audit events commit together. All allowance consumption happens through the existing storage adapters' conditional write interface. Plan or feature changes do not mutate academic records.

The [shared contract](PHASE-4-ENTITLEMENTS.md) documents feature IDs, workspace and preference integration, and denial formats. The [operations guide](PHASE-4-OPERATIONS.md) documents plan administration, metered operations, HTTP endpoints, storage compatibility and rollback.

## Validation

Local checks used the synced Phase 4 implementation at `7b3ed96` with isolated provider fixtures. Additional lesson coverage ran at `d6f6327` against the same build. The student UI in this build is the version on the approved integration branch. Separate compatibility checks against the Phase 3 draft are identified below.

| Check | Result |
| --- | --- |
| `npm run build` and `npm run typecheck -- --incremental false` | Passed. |
| `npm test` | 491 passed, zero failures. Tests include all roles, concurrent allowance reservations, exact expiration, plan history, preference revisions, grants and platform suspensions. |
| Isolated `npm run test:integration` | Passed. Covers stale account context, unauthorized administration, cross-account and organization access, consent revocation, direct feature endpoints, metered read origin checks, provider fixture behavior, and academic record preservation. All three AI routes rejected stale accounts before provider calls. A mixed allowed and denied preference patch left the entire record unchanged. |
| Broader `SAT_BROWSER_TESTS=1 npm run test:integration` | Passed on the synced implementation. Covered all five roles, 512 student viewport checks, full and compact exams, center roster and reports, classroom feedback, fixture checkout and refunds, plan administration and mobile My Plan. |
| `npm run verify:exam-bank-client` | Passed. Checked 108 client assets for 247 private answer explanations. |
| `npm run test:local-auth -- --require-browser` | Passed 53 local mail policy cases and Chromium sign-up, verification, login, password reset and session invalidation. |
| Dependency, source and format checks | Production dependency audit found zero vulnerabilities. Source audit passed with 12 existing advisory candidates. The repository has no standalone lint script. `npm run format:check` failed on the same 345 files as the merged foundation tree, with an identical warning list. |
| Focused `SAT_PHASE4_BROWSER=1 npm run test:integration` | Passed the updated lesson checks, plan matrix, manual replacement, remaining usage and mobile My Plan history. |
| Phase 3 appearance compatibility | Type-checked the adapter against the Phase 3 schema at `99c593b`. All 58 local cases passed, including every non-default enum choice, radii 0 through 32, combined settings, feature lookup and reset. |
| Checkout approval hold | A read-only production build check used a complete synthetic provider configuration and confirmed checkout stayed closed without approval. |

The development integration suite used disposable accounts, a Redis-compatible fixture and loopback billing and AI providers. The local-file adapter verified contention and independent reads across service instances. No hosted storage or merchant verification was required for these checks.

## Remaining dependencies and known issues

- A temporary comparison of `7b3ed96` and `99c593b` identified four conflicts between the draft branches. The rehearsal used the Phase 4 versions of the Agent, lesson and Tutor routes and the combined branch exclusions in `vercel.json`. The build, TypeScript and 491 unit tests passed in that temporary tree. Neither draft was merged.
- The combined API rehearsal failed at the Phase 3 lesson assertion. `POST /api/agent/lesson` returned 201 under the unchanged baseline while the Phase 3 test expected 403 from its separate zero-per-hour policy. The Phase 4 fixture verifies that an explicit explanation denial returns 403 and an exhausted tutoring allowance returns 429, with no provider call in either case. No commercial limit was introduced to match a test fixture.
- The Phase 3 draft still has independent hourly limits and its own appearance endpoint. The [wiring guide](PHASE-4-OPERATIONS.md#student-workspace-wiring-for-pr-45) explains how to use one commercial service, one revision, and the shared feature decisions. The Phase 3 fixtures also need to use configured benefits in place of fixed hourly assumptions.
- The Phase 3 student presentation must render entitlement-aware navigation and use the gated feature results. Existing interfaces that derive insights, vocabulary or recovery directly from a student's saved workspace still need that wiring. Server preference writes, workspace selection, protected feature workflows and report exports already enforce access.
- Independent practice and Question Bank content endpoints now require a signed-in account. Existing public information pages and the static guided guest tutor response remain available.
- Current provider callbacks and reconciliation continue to operate on historical payment orders. Future paid activation requires approved prices and benefits, an immutable mapping from provider offers to commercial plan versions, and staging verification. Checkout and renewal remain closed.
- Commercial storage uses one catalog document and one document per account. Long-term retention and organization-wide usage analytics need an indexed storage design if document sizes approach provider limits.

## Commits and pull requests

| Work | Commit | Pull request |
| --- | --- | --- |
| Shared entitlement contract | `d3182a03cab0a3ac7c38d48d5e5bfe18a8e963bf` | [#43](https://github.com/abodulla/sat/pull/43) |
| Phase 4 implementation | `37ea9b1b24ecff1d20c41b4e34aeefe46f3f9aef` | [#44, draft](https://github.com/abodulla/sat/pull/44) |
| Account assignment response correction | `b7ac37938b30077a298eca91e1645b82a5af28d3` | [#44, draft](https://github.com/abodulla/sat/pull/44) |
| Metered read origin protection | `2303ad11641fe3d18e5b89a35fb58620b7ea2315`, `fb3c58757950aca340ab8766e4a8a29fbc093b9c` | [#44, draft](https://github.com/abodulla/sat/pull/44) |
| Approved foundation merge | `9e767f4fbc9590e7ce72c40089ed035c75964a3f` | [#43, merged](https://github.com/abodulla/sat/pull/43) |
| Integration branch sync | `3bcf8c6ca935682dc9f0b955c9c3471ff8a51e7f` | [#44, draft](https://github.com/abodulla/sat/pull/44) |
| Disable automatic Phase 4 Git deployments | `f6f5b8ef2ec29f06f3a11ee970da383955ee3380` | [#44, draft](https://github.com/abodulla/sat/pull/44) |
| Appearance adapter, authorization and stale lesson guard | `7b3ed9677d161ed759ea23b80d5a1efc2a0da7bb` | [#44, draft](https://github.com/abodulla/sat/pull/44) |
| Shared lesson access regression tests | `d6f6327da981d5a457ebbdfc3b39a265108e2f74` | [#44, draft](https://github.com/abodulla/sat/pull/44) |

Both PRs target `dev-compined-workspaces`. The owner approved the hyphenated branch names `dev-phase-4-foundation` and `dev-phase-4`. No production migration, payment activation or deployment was requested as part of verification.
