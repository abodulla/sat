# Workspace availability · Phase 8C

Students, instructors, parents, learning centers and administrators use the AI interface by default. Dynamic is temporarily unavailable. Registration requires no layout decision. The AI interface works without a live model. Opening it does not buy access, spend credits or grant any service or role.

## Change the configuration

Set **one** public build variable in the local environment. Only the exact lowercase string `true` enables Dynamic. Missing, blank, false and malformed values leave it off.

```sh
# Enable both layouts locally
export NEXT_PUBLIC_ENABLE_DYNAMIC_WORKSPACE=true
npm run build
npm start
```

Stop the server before changing modes. To return to the default, set `NEXT_PUBLIC_ENABLE_DYNAMIC_WORKSPACE=false`, rebuild with `npm run build` and restart. Restart `npm run dev` after a development configuration change. Reload existing tabs. Next.js embeds this public value in the build. Changing only the runtime environment cannot update an existing browser bundle. Use the same setting for the build, server and test processes. No migration, preference rewrite or code reconstruction is required.

## State and authorization

- [The shared policy](../lib/domain/workspace-experience.ts) separates validation of stored choices from the effective layout. The session and preference reads project the historical selection onto available layouts. The student shell additionally checks current eligibility before rendering. Restored signup drafts and offline practice use the same resolver. URL and storage hints have no authority.
- The account retains the student `workspaceExperience` and separate `roleExperiences` for other roles. With Dynamic off, the student and role preference endpoints reject Dynamic writes, including retries. A stale request cannot replace a dormant selection with AI. A matching AI retry for an existing AI account needs no write. Account headers, origin, role, validation, session and conditional update checks still apply.
- Student `workspace.ai` and `workspace.dynamic` remain independent plan features. The entitlement ledger and administrator controls retain both. A student explicitly denied AI layout access cannot use Dynamic as a workaround while it is off. The access screen offers a recheck, plan information, support and recovery of an active exam. Review Dynamic-only plans before relying on the unified layout. Never silently grant a benefit. The other four roles retain their own authorization rules.
- With both layouts available, the saved choice returns if eligible. Otherwise the other eligible layout is used. If neither is eligible the existing access screen remains. AI features, quotas, private data, classroom and consent checks are independently enforced by their services.

## Local regression checks

Use the Node and isolated Playwright setup in [the validation workflow](../.github/workflows/validate.yml). Run the following once with the variable exported as `true`, then again as `false`, leaving the final build in default mode. Stop any development server using the same output directory first. Use a fresh temporary artifact directory per run.

```sh
npm run typecheck -- --incremental false
npm run audit:source
npm test
npm run test:local-auth -- --require-browser
npm run build
npm run verify:exam-bank-client
SAT_BROWSER_TESTS=1 SAT_TEST_ARTIFACT_DIR="$(mktemp -d)" npm run test:integration
```

The full browser run includes API tests and the overview and Phase 8 UI suites. After a matching build, use `npm run test:integration -- --overviews` or `npm run test:integration -- --phase-8-ui` to repeat those checks independently. The fixture uses disposable accounts and loopback services. Do not use production data.

The Phase 8 matrix counts Help once per role. Student 24, instructor 14, parent 9, center 10 and administrator 16 yield 73 destinations. Light and dark at 320, 360, 390, 683, 768, 820, 1024, 1366, 1440 and 1920 CSS pixels yield 1,460 checks per layout. The enabled run covers both layouts. Verify saved Dynamic restoration, switching in both directions, reload and focus. The disabled run checks startup, stale writes, missing selectors and retained historical preferences. Review failed screenshots and verify account changes, access denial, manual workflows, exam recovery and appearance controls before reactivation.
