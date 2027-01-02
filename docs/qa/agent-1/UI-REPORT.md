# Frontend audit · Agent 1

**Verdict — PARTIAL.** Hold frontend beta approval for the three P2 issues and the outstanding accessibility and device checks. The browser reached every registered destination, but a student could lose access to controls under the expanded navigation rail.

Revision `d603c14b9b72c45700dcbeb957841307946505a1` · [Test methods](TEST-RESULTS.md) · [Reproduction steps](BUG-TRACKER.csv)

## Entry and account screens

E2 returned HTTP 200 for all 12 public pages and four account entry points. The public routes were `/`, `/digital-sat`, `/students`, `/teachers`, `/families`, `/resources`, `/about`, `/pricing`, `/privacy`, `/terms`, `/refunds` and `/help`. Same-origin link targets and anchors resolved. Mobile menu dismissal and focus return, preview actions and Help search worked.

The sign-in, registration, verification and password reset forms opened at `/?entry=login`, `/?entry=register`, `/?entry=verify` and `/?entry=reset`. Each restored dark mode on its first observed frame. Invalid email focus, password masking after recovery navigation and the invitation gate worked. Live email delivery and full account lifecycles were outside this check.

All 320 theme and width combinations passed document reflow. More detailed navigation, form, target and image checks passed 96/96 public and 32/32 account layouts at 320, 390, 820 and 1440 CSS px.

## Phase 8B design and workspace navigation

The [matrix](UI-MATRIX.csv) counts Help once per role. Light and dark columns below count ten widths per destination. Links and prompts count separate interactions on internal pages, once per configured item.

| Workspace | Destinations | AI light | AI dark | Next links | Prompt replies |
| --- | ---: | ---: | ---: | ---: | ---: |
| Student | 24/24 | 240/240 | 240/240 | 21/21 | 56/56 |
| Instructor | 14/14 | 140/140 | 140/140 | 13/13 | 24/24 |
| Parent | 9/9 | 90/90 | 90/90 | 8/8 | 22/22 |
| Learning Center | 10/10 | 100/100 | 100/100 | 9/9 | 23/23 |
| Administrator | 16/16 | 160/160 | 160/160 | 15/15 | 30/30 |
| Total | 73/73 | 730/730 | 730/730 | 66/66 | 155/155 |

E3 verified quick navigation order, destinations, named main regions, drawer focus and forced-color states. E4 repeated the 1,460 layouts with populated accounts and added 40 checks for Student daily study and score entry. No document overflow occurred in those 1,500 checks. The overview illustration check passed for all 24 assets.

Spot review covered Student Exams and the expanded Practice assistant on phones, Instructor overview at phone and tablet sizes and desktop Settings, Parent progress with long text in dark mode, and Center Calendar filters on a phone. Administrator coverage includes automated navigation, rendering, prompts and keyboard checks. Manual visual review was selective.

Two Center branch cards extended beyond the visible strip at 320, 360 and 390 px in each theme. The strip scrolls locally and offers a branch filter. No page overflow was observed. Verify touch discovery before closing this item. The desktop rail overlap below is a confirmed interaction problem that viewport width assertions missed.

## Phase 8C and contextual assistance

All roles started in AI with Dynamic disabled. Stale URL and browser state did not expose a picker or flash another layout. Saved historical preferences survived. Direct switch and erase attempts were rejected in the local fixture. Settings still describes switching layouts (UI-B01).

The assistant appeared on 71/73 destinations, including five overviews and 66 internal pages. Tutor and Agent avoided a duplicate assistant. The overview panel appeared at sampled widths from 1024 px and internal panels from 1366 px. A separate Settings probe confirmed the internal change between 1179 and 1180 px. Representative compact panels supported keyboard opening, suggestions, Escape and focus return.

All 155 suggested responses matched configured local guidance and all 66 next actions reached their configured destinations (E5). That comparison can pass even when the underlying copy is stale. No missing route was confirmed. In-progress exam suppression, hosted answers and full business workflows remain unverified.

## Interaction and accessibility findings

| ID | Impact | Correction |
| --- | --- | --- |
| UI-B03 · P2 | The expanded Student rail intercepted Find a study partner at 820, 1280 and 1440 px. It also reduced a Calendar day’s safe clickable diameter to 10 px in both themes. | Reserve space or provide reliable dismissal. Recheck pointer paths, Escape and day targets. |
| UI-B04 · P2 | The Ctrl K hint in every scanned light workspace view measured 1.88 to 1 against white. Small text needs 4.5 to 1. | Use an accessible foreground and background pair for the shortcut. |
| UI-B02 · P2 | On compact Settings the visually first assistant follows the form in keyboard order. It took 16–42 Tabs to reach at 390 px. It remained reachable. | Align focus and reading order with the compact layout. |
| UI-B01 · P3 | All five roles offered a Settings question about switching layouts despite the disabled selector. | Adapt prompts and typed answers to the available mode. |

E8 flagged 69/150 views. A shared shortcut accounts for 68 contrast hits. Calendar accounts for two target-size hits, including one view with both findings. The other 81 views had no automated violation. Incomplete checks still need human review. This audit establishes no accessibility conformance claim.

## Performance and unfinished work

The build reported 574 kB first-load JavaScript for the root and 137 kB for Help, with 103 kB shared. Local desktop entry loads ranged from 127 to 3,881 ms. The first root load was slowest. A separate phone-sized root sample took 737 ms. Cache state, concurrent work and loopback networking limit comparison. Measure cold starts and interactive latency under representative network and device conditions before setting a release budget.

The incomplete UI work is concentrated in control access, readable shortcut styling and mode-aware guidance. No missing screen was confirmed in the tested inventory. Dynamic activation, live checkout and live community are intentionally closed. See [remaining work](REMAINING-WORK.md) for sign-off conditions.
