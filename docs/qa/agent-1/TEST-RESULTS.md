# Frontend test results · Agent 1

Audited `d603c14b9b72c45700dcbeb957841307946505a1`. Local production build, Node 24.22.3, Next.js 15.5.29, Playwright 1.56.1, headless Chromium 141.0.7390.0. Tests used disposable accounts on a loopback fixture with `NEXT_PUBLIC_ENABLE_DYNAMIC_WORKSPACE=false`. Artifact paths below are generalized to fresh temporary directories.

## E1 · Build and targeted tests — PASS

```sh
npm run build
node --experimental-strip-types --test test/ai-guidance.test.ts test/workspace-experience.test.ts
node --experimental-strip-types --test test/navigation.test.ts test/public-content.test.ts test/workspace-theme.test.ts test/overview.test.ts
```

The build completed. Guidance and workspace availability passed 8/8. Navigation, public content, theme and overview passed 35/35. Zero tests skipped across those two commands.

## E2 · Original Phase 8 browser run — FAIL

```sh
SAT_BROWSER_TESTS=1 SAT_TEST_ARTIFACT_DIR="$(mktemp -d)" npm run test:integration -- --phase-8-ui
```

Public and account screens passed 320/320 document width checks with a 1 px tolerance and 128/128 detailed layouts. Public links, preview, Help, keyboard navigation, sign-in validation and the invitation gate passed. The AI score backup preview, restore, reload, cancel and undo scenario passed.

The partner test stopped at `scripts/test-partner-ui.mjs:49`. The rail intercepted the matching action until the 20-second click timeout (UI-B03). The original run did not finish. E3 and E7 are separate evidence.

## E3 · Isolated workspace loop — PASS

A local copy of the fixture launcher ran the role loop separately with `node scripts/isolated-matrix.mjs --phase-8-ui`. It omitted the earlier blocking scenario. The launcher is outside Git. The checks correspond to `scripts/phase8-ui.mjs`, `scripts/test-workspace-ui.mjs` and `scripts/test-forced-colors-ui.mjs`.

Each of 73 role destinations passed in AI light and dark at 320, 360, 390, 683, 768, 820, 1024, 1366, 1440 and 1920 CSS px. Result **1,460/1,460**. Each cell in [UI-MATRIX.csv](UI-MATRIX.csv) is a layout result. Separate navigation checks covered Ctrl K order and routing, named main regions, clipping, drawer focus across 780/781 px and forced colors.

All five roles retained saved historical preferences and rendered AI when stale preferences were present. Two attempted preference changes per role returned 403 (10/10). No transient Dynamic control was observed.

## E4 · Populated AI screens — PASS

```sh
SAT_BROWSER_TESTS=1 SAT_TEST_ARTIFACT_DIR="$(mktemp -d)" npm run test:integration -- --ai-pages
```

The run passed 1,500/1,500 layouts. Matching the distinct role, page, theme and width keys to the registry found all 1,460 expected combinations once in each of E3 and E4. The extra 40 in E4 were `daily` and `add-test` across both themes and ten widths. Document overflow measured zero in all 1,500. Headings and content were present. No reported page or network errors. Six Center overview observations included cards outside the viewport in a locally scrollable branch strip.

Keyboard checks for the compact assistant covered Practice, Instructor Gradebook, Parent Progress, Center Calendar and Administrator Users in both themes. Open, suggestion selection, dismissal, reopen and focus return worked on the sampled panels.

## E5–E7 · Supplemental browser diagnostics

These probes used isolated launchers outside the repository. The steps below describe what was measured. The [bug tracker](BUG-TRACKER.csv) gives the reproduction paths.

- **E5 — Guidance.** Open each of the 66 internal destinations directly at 1440 px. Activate each suggestion with Enter and compare the rendered text to the configured response. Follow the next action and verify the destination. All 155 replies and 66 links matched. On Settings, all five roles displayed a stale dual-layout answer at 390 and 1440 px. A typed query about switching layouts also reproduced UI-B01.
- **E6 — Focus.** Focus the Settings main region and press Tab at 390, 1024 and 1179 px. All 15 first presses skipped the visually first assistant. At 390 × 844, reaching it took 42 presses for Student, 21 for Instructor, 16 for Parent, 19 for Center and 16 for Administrator. The panel was inline at 1180 and 1440 px (UI-B02).
- **E7 — Pointer.** In a permitted peer fixture, expand matching using Enter, then hover the rail. Click trials failed at 820, 1280 and 1440 px wide by 720 px high. All three succeeded after moving clear. At 1280 px the action center was near x=204 under a 264 px rail. Escape left it expanded. A separate partner run with the pointer moved clear passed conflict recovery. On Calendar at 1440 × 900, both themes showed a partially obscured day target. The target finding disappeared with the rail collapsed to 80 px (UI-B03).

## E8 · Automated accessibility — FAIL

An isolated launcher invoked `inspectAccessibility` from `scripts/test-accessibility.mjs` with axe-core 4.14.1 at 1440 × 900. The final zero-violations assertion failed after all 150 scans.

| Group | Scans | With violations | Without detected violations |
| --- | ---: | ---: | ---: |
| Public pages plus login and registration | 14 | 0 | 14 |
| Workspace light, excluding shared Help | 68 | 68 | 0 |
| Workspace dark, excluding shared Help | 68 | 1 | 67 |
| Total | 150 | 69 | 81 |

The 10 px shortcut hint measured 1.88 to 1 on white in light mode (UI-B04). There were 68 contrast and two Calendar target-size findings across 69 views. One light view had both. Incomplete results included contrast on 150 views and `aria-prohibited-attr` on 12. These need manual evaluation. Verification and reset received layout checks only in this comparison.

## E9 · Performance samples — PARTIAL

Navigation Timing `loadEventEnd` for the 14 desktop entry scans ranged from 127 to 3,881 ms, with Home at 3,881 ms and Help at 858 ms. A separate 390 × 844 session recorded Home at 737 ms, login at 449 ms and Help at 493 ms. Single local observations with cache effects cannot establish percentiles or hosted performance.

## Evidence limits

**Source** refers to the active-exam condition around `PageAssistant` in `components/templates/WorkspacePageContent.tsx`. Its presence was inspected without executing a timed exam. **Scope** denotes a policy boundary, external dependency or unrun check. Only the build and repository test commands above are directly reusable from the checkout. Local evidence and diagnostic scripts remain outside Git.
