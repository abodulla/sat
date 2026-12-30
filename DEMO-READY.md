# SAT Studio · local demonstration

Use a private computer and synthetic accounts. The demo runner is included in the source. Each installation creates its own private credentials, records and recovery snapshot. Keep the local package and generated data private. Registration still needs an invitation. No live AI, payments, community access, hosted storage or outbound email is required.

## Windows setup

Use a fresh checkout of `dev-compined-workspaces` or extract the local source package to a short, private, nonsynchronized folder. Open PowerShell in the directory containing `package.json`. Use Node.js 22.18 or later, preferably Node 24, and Microsoft Edge. Use an ordinary terminal without deployment credentials. The first dependency installation needs internet access or a populated npm cache. Complete it well before the demonstration.

```powershell
npm ci --no-audit --no-fund
npm install --no-save --no-audit --no-fund playwright@1.56.1
npm run demo:prepare
npm run demo:snapshot
```

Preparation can take several minutes on first use. It starts its own temporary loopback server and creates seven verified synthetic identities through private invitations and one-time email verification. Staff review, learner enrollment and consent use the application APIs. An existing prepared store is checked and retained on a second preparation. The first snapshot is protected against replacement. Create it once before rehearsing. Prepare on the day of the demonstration, at least 15 minutes in advance. For a later date use a **fresh extraction** and keep the old copy intact. This preserves genuine time limits and dates.

## Start and open

In the first PowerShell window run the following and wait for readiness.

```powershell
npm run demo:start
```

In a second window in the same directory run these commands.

```powershell
npm run demo:verify
npm run demo:open
```

Use **http://127.0.0.1:3210**. Keep both terminals running. The launcher signs each role in using the normal form, in separate Playwright browser contexts. It brings the public landing page forward. Use Alt+Tab to move between windows. External requests are blocked in these contexts. For manual use, create five distinct browser profiles. Ordinary tabs and multiple windows in a single private session share cookies.

The private file `.sat-studio-demo/credentials.json` contains the generated identities on this computer. Read it privately only for a manual sign-in. Never project, email or commit it. Select the matching key for each role.

| Key | Presenter view |
| --- | --- |
| student | Nour Hassan, the main learning and practice story |
| instructor | Karim Adel, SAT Workshop · Algebra & Evidence |
| parent | Maha Hassan, approved access to Nour's selected records |
| center | Nile Learning Center, Maadi campus |
| admin | Leila Osman, local administrator |
| learner2 | Omar Farid, optional separate exam resume |
| learner3 | Salma Nabil, additional class member |

All five roles open in the AI layout by default. No layout selection is needed. Existing demo preferences are preserved. Use the sun or moon button to switch themes. Ctrl+K opens page search. Escape closes the dialog.

For a dual-layout rehearsal, follow the [workspace availability guide](docs/WORKSPACE-AVAILABILITY.md). Set `$env:NEXT_PUBLIC_ENABLE_DYNAMIC_WORKSPACE = "true"` in both PowerShell windows before running the demo commands. Restart the demo server after changing the setting. On Overview, students can use **Switch workspace** and **Apply workspace**. Staff and family accounts can use **Workspace layout**. To return to the default, set the variable to `"false"` in both windows and restart.

## Recovery

| Symptom | Safe response |
| --- | --- |
| Port 3210 occupied | Stop your previous demo in its terminal with Ctrl+C. If another program owns the port, close that program only if you recognize it. The launcher refuses an unknown server. |
| Expired session | Use Sign in in the affected profile. Repeated login attempts are limited. After a 429, allow 15 minutes before retrying. |
| Missing dependencies | With a connection, repeat both installation commands in Windows setup. A clean npm installation removes the optional Playwright package. Existing private demo data stays separate. |
| Internet unavailable | Keep the loopback server running. Use local Practice, Calendar, classroom records and overview prompts. Avoid external links, videos and hosted graphing tools. Use the local calculator if needed. |
| Live AI unavailable | Select a suggested question and follow the local action. The tutor labels guided replies. Do not promise live generation, voice or transcription. |
| App stopped | Close the presentation windows, stop the launcher and restart with the two terminal steps above. Check the saved work. A running exam clock continues. |
| Missing or damaged demo data | Stop the app, retain the entire private folder, then follow the restore procedure. A failed integrity check means use a fresh extraction or the screenshot walkthrough. |
| A date or time limit has passed | Use the saved result and explanations. For refreshed activities prepare a new copy in a separate folder. Never change the machine clock. |

### Restore the prepared state

Close the browser launcher, then stop the demo server with Ctrl+C. Only the private demo project is restored. Rehearsal changes will no longer be active. The previous project and credential copy are retained in a dated private backup directory. Run these commands in the source directory.

```powershell
npm run demo:restore
npm run demo:start
```

Verify and open again in the second terminal. The normal development store, other workspaces and hosted databases are outside this procedure. The private snapshot is local recovery material. It is not an off-machine disaster recovery service.

## Scope and provenance

- Repository [abodulla/sat](https://github.com/abodulla/sat), branch `dev-compined-workspaces`, base `fac152a066784a758f22bb21510201c95ab9dc76`. The starter folder is a local source export with the reviewed changes. Keep it private because it contains the application’s server-side source and assessment content.
- New demo commands prepare isolated records, start and warm a server, check the storage and identity of that server, open independent browser contexts, record evidence and restore the snapshot. Normal development data under `.sat-studio-local` is separate. The demo’s generated project has its own storage under `.sat-studio-demo/project`.
- The app now reports local process uptime, retains a tutor question with a readable connection warning and uses distinct React keys for the staff access form and role settings. Hosted backup time and unique visitors remain unavailable. The private snapshot timestamp printed by the verifier describes only this demo.
- The presenter uses the existing Phase 8A designs. Original Figma files and the design ZIP were unavailable for a pixel comparison. The tests used Node 24.22.3 and Chromium on Linux. Windows PowerShell and Edge are the target environment and require a local dress rehearsal. If PowerShell restricts npm scripts, use `npm.cmd` in place of `npm`.
- Installation needs access to dependencies. Once installed, the demo runs on loopback and the launcher blocks nonlocal browser requests. No external AI credentials are required. Suggested actions are role-specific local guidance. Only the student free-text tutor was tested with an interrupted network request. The other roles use local actions. Online media, live model responses, speech, Google sign-in, outbound mail, billing and community are outside this walkthrough.

## What to show

Nour’s score trend is a fictional 1,250 baseline and six later practice scores. Eight saved practice sets and a separate server-graded sample module support review. The module uses rapidly submitted sample answers. Its time and raw score are unsuitable for judging academic performance. The instructor’s Linear models workshop has three submissions. The second assignment is still pending. Maha can see Nour’s permitted results. The center manages one classroom with three learners, three room bookings and nine attendance marks. The administrator can inspect genuine local sign-in activity and a synthetic support case. Leave review, permission and grade controls unchanged.

For the optional break example use a separate profile for learner2. Select **Resume exam** on the student dashboard. Wait until the ten-minute break is complete, then use **Continue to Math**. Starting Math runs a real timer. A snapshot cannot rewind absolute deadlines. For a presentation outside the attempt’s lifetime, use the saved module or prepare a new copy.

For a dual-layout rehearsal, follow the [workspace availability guide](docs/WORKSPACE-AVAILABILITY.md). Set `$env:NEXT_PUBLIC_ENABLE_DYNAMIC_WORKSPACE = "true"` in both PowerShell windows before running the demo commands. Restart the demo server after changing the setting. On Overview, students can use **Switch workspace** and **Apply workspace**. Staff and family accounts can use **Workspace layout**. To return to the default, set the variable to `"false"` in both windows and restart.

## Recovery drill

To rehearse a restore separately, with the presentation stopped, use the following in the same directory. This copies the prepared snapshot to a disposable private project. Run the verification and browser commands from a second terminal while the drill is running.

```powershell
npm run demo:restore -- --drill
npm run demo:start -- --drill
```

```powershell
npm run demo:verify -- --drill
npm run demo:open -- --drill
```

The drill uses **http://127.0.0.1:3211**. Close both drill terminals with Ctrl+C. Use the ordinary start commands for the main demonstration. Browsers and the app must be closed before copying or moving any private demo folder. Keep the local server and the screen private.

## Verification performed on 30 December 2026

| Area | Result |
| --- | --- |
| Source and build | 901/901 unit tests during preparation. After integration, 52/52 focused overview, tutor and center tests, TypeScript and the Next.js build passed. The exam-bank check found none of 1,539 private explanations in 175 browser assets. The source audit listed 12 possible unused files for manual review. They were retained. |
| Authentication | The full local-auth suite with required Chromium passed, including 53 mail policy cases, one-time verification and reset, session invalidation, private invitations, account isolation, independent phone sign-in and offline practice recovery in both modes. The initial concurrent run timed out during phone login. The rerun passed without changing its timeout or assertions. |
| Browser | All 20 role, layout and theme combinations across five screen sizes, 73 role destinations in each layout and 12 public pages. Both layouts passed the core role journeys. The first instructor and center checks found duplicate React keys, corrected and retested. One concurrent instructor reload timed out. The successful run waited for confirmation of the preference change before reloading. |
| Connected records | The new five-question practice set persisted on reload and raised the parent-visible count from eight to nine. Gradebook, consent-based family access, center enrollment, private-data exclusions, admin permissions, activity and exports were checked. |
| Recovery | A genuine process stop and restart preserved all five appearance preferences and the exact practice identifiers. Sign-out and re-entry left the other sessions active. The isolated restoration drill and main restoration retained the preceding data in private backups. The prepared copy contains eight practice sets again. |
| Offline and AI | All overview prompt actions worked locally. One deliberate loss of the tutor request produced the expected browser resource error. The draft was retained and retry returned labeled guidance. No unexpected external requests or uncaught page errors were found on the successful core journeys. Navigation cancellations are recorded separately. |

Allow time for compilation and opening five accounts. Start the app early and leave the foreground tab on the local home page. During the rehearsal a terminal closed while the launcher continued running. The next startup correctly refused a second instance. If this happens in Windows, use the original launcher terminal to stop it, wait for shutdown and try again. Never remove a running process’s lock or disable security controls. Wait for a layout or appearance change to finish saving before refreshing.

These are local walkthrough checks. The earlier 2,920 layout checks, 80 overview combinations, dependency security audit and full 98-question completion are historical results. No new CI or deployment was triggered. The separate evidence archive contains the full matrix, browser captures and rehearsal record. Use [the seven-minute script](DEMO-SCRIPT.md) and [the checklist](DEMO-CHECKLIST.md) together.

**Final startup check passed.** After restoring the main copy, the verifier checked the seven identities, relationships, credentials and snapshot. The launcher in headless check mode opened the landing page and all five role overviews in separate contexts. Authenticated reads confirmed closed checkout and community. The local server was then stopped cleanly. Start it again using the instructions above.
