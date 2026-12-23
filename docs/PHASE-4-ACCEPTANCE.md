# Phase 4 classroom acceptance

Use a local production build with the isolated integration server. Run `npm test`, `npm run build`, `npm run verify:exam-bank-client` and `SAT_BROWSER_TESTS=1 npm run test:integration -- --phase-4`. The phase 2 integration worker also runs Phases 3 and 4 for full validation. These tests require no deployed service. They use temporary accounts, simulated storage and test mail.

The Phase 4 script persists each workspace preference, checks it through the account API and repeats the scenarios with Dynamic and Studio AI selected. Chromium checks the rendered variant and role, first-load classroom controls, keyboard interaction, desktop light and narrow dark layouts, and reload. AI mode exercises the authenticated workspace UI. The fixture does not contact a live model.

## Evidence map

The two mode columns describe the level of verification for each workflow. Browser indicates a relevant control was used in Chromium. API indicates a local session exercised the workflow. Unit indicates mode-independent rule coverage. Review identifies remaining manual checks. A row can have multiple levels. No label certifies every possible UI interaction.

| ID | Dynamic | Studio AI | Behavior to verify |
| --- | --- | --- | --- |
| S14 | Browser + API | Browser + API | One task for overlapping groups, effective deadline, idempotent submission and withheld review. |
| I02 | Browser + API | Browser + API | Select a classroom, save a priority and see it refreshed. Review all drill-down links with active and late work. |
| I08 | API | API | Mix class, groups and individuals. Exclude outsiders and preserve attempts after transfers. |
| I09 | API + unit | API + unit | Preview accommodations and both forms. Check the learner timer, retry limit, recovery and release window. |
| I10 | Browser + API | Browser + API | Exercise all eight shapes, shared lesson file, meeting URL, poll, single response and cancellation. |
| I11 | API + unit | API + unit | Reject a reasonless correction, retain private notes, and distinguish unmarked records. |
| I12 | API | API | Pin a shared file and publish a class notice. Review future delivery after removal and guardian permission changes. |
| I13 | API | API | Keep a draft private, reject early release and publish a separate family summary. |
| I14 | API + unit | API + unit | Compare zero, missing, incomplete, excused, saved and late work. Check CSV and revised key history. |
| T02 | Browser + API | Browser + API | Open the classroom preview and check the form before publishing without creating an attempt. |
| T04 | API + unit | API + unit | Generate separate matched question sets and preserve the assigned form during moves. |
| T05 | Browser + API | Browser + API | Check exit ticket totals and reject a second attempt. |
| T07 | API + unit | API + unit | Save English and Arabic teacher content, remove known identifiers and preview before release. |
| T11 | API | API | Enforce the window for one lesson and one material. Recheck file access after expiry. |
| T12 | API | API | Preview an overlapping workload and expose only the aggregate count. |
| P06 | Browser + API | Browser + API | Open family assignments and verify extensions, hidden marks and controlled summaries. |
| P07 | Browser + API | Browser + API | Check the permitted class date and deadline in the family calendar and the recorded attendance update. |
| C02 | Browser | Browser | Filter by duty, branch and class. Review pending requests and unmarked counts. |
| C03 | API | API | Reserve two rooms, reject a collision and schedule an online meeting. |
| C07 | API + unit | API + unit | Classify import rows, require enrollment consent, accept an offer and race the final seat. |
| C08 | API + unit | API + unit | Preserve submitted work and form on transfer. Review group impact and unique counts. |
| C09 | Browser + API | Browser + API | Reschedule an occurrence, reject overlaps, cancel once and download the authorized calendar. |
| C10 | API | API | Correct attendance from the center and deduplicate the family update. |
| C13 | API | API | Require two distinct approvals and instructor participation. Protect shared timing and individual extensions. |
| L01 | API | API | Offer subject, branch, interval and register capability. Review combinations of lookup filters. |
| L02 | API + unit | API + unit | Advance the fixture clock across the grant boundary. Reject stale marks and downloads. |
| L03 | API | API | Link a replacement to a missed date and reject duplicate acceptance. |
| L04 | Browser + unit | Browser + unit | Check the capacity explanation and combined equipment, step-free access and seat filters. |
| L05 | API | API | Separate evidence and missing inputs. Confirm the instructor decides before membership changes. |
| L06 | Browser + API | Browser + API | Open membership details, request a preferred time and verify the resulting transfer. |
| L07 | Browser + API | Browser + API | Inspect numbered seats, prevent duplicate allocation and honor accessible room requirements. |
| L08 | API | API | Use one reviewed form across branches and exclude the other instructor's participant list. Review local times across zones. |

## Sign-off

Use the exact candidate SHA for quick, security, test and browser-acceptance. Record skipped, unavailable or failed checks separately. Production data, real delivery providers and live AI output stay outside this fixture. No deployment is part of validation.
