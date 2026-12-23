# Phase 3 educational content

> **Branch policy:** Historical implementation branches and validation results in this document are evidence only. All current development and pushes must use `dev-compined-workspaces` exclusively; never push or merge into another branch. See [AGENTS.md](../AGENTS.md).

6 December 2026 · `dev-v2-dashboard`

## Active question and lesson inventory

| SAT domain | Multiple-choice | Numeric-entry |
| --- | ---: | ---: |
| Craft & Structure | 19 | 0 |
| Information & Ideas | 17 | 0 |
| Expression of Ideas | 16 | 0 |
| Standard English Conventions | 16 | 0 |
| Algebra | 15 | 7 |
| Advanced Math | 14 | 7 |
| Problem Solving & Data Analysis | 21 | 5 |
| Geometry & Trigonometry | 12 | 5 |
| **Total** | **130** | **24** |

Reading & Writing has 68 multiple-choice items. Math has 62 multiple-choice and 24 numeric-entry items. The taxonomy contains 30 selectable skills. Every skill has at least one original multiple-choice item at each of the three difficulty levels and a linked lesson. The 37 lessons include 18 new worked examples with two formative checks each. The Math response drill selects 12 items from the new bank.

Question Bank searches the full active multiple-choice catalog and pages through the results. Learners can filter by section, domain, skill and difficulty, open an explanation, save the item for later review, and carry structured filters into a practice drill. Lessons open a drill for the selected lesson's skill. The study guide links directly to official Bluebook practice, the Student Question Bank and Official SAT Prep on Khan Academy. [Reading & Writing specifications](https://satsuite.collegeboard.org/k12-educators/about/alignment/reading) · [Math specifications](https://satsuite.collegeboard.org/k12-educators/about/alignment/math) · [Official prep resources](https://satsuite.collegeboard.org/practice/practice-tests/bluebook)

## Adaptive practice

Full-length practice uses four timed modules of 27, 27, 22 and 22 questions, with 134 minutes of timed work and a 10-minute break between Reading & Writing and Math. Each Math module includes 16 multiple-choice and six numeric-entry questions. Domain quotas are SAT Studio's whole-question allocation based on the published domain distributions. [Official structure](https://satsuite.collegeboard.org/sat/whats-on-the-test/structure)

SAT Studio mixes difficulty in the first module of each section. On the full-length adaptive format, 17 of 27 correct in the first Reading & Writing module or 14 of 22 correct in the first Math module selects the corresponding challenge route. Lower results select the foundation route. The server uses unseen items within each domain and applies Math difficulty routing to both item types. Accuracy stays hidden until the attempt ends. SAT Studio reports practice accuracy and uses its own instructional thresholds. College Board's official test uses separately calibrated multistage routing and scaled scoring. [College Board scoring](https://satsuite.collegeboard.org/scores/what-scores-mean/how-scores-calculated)

## Provenance and editorial review

- `lib/content/sat-questions.json` and `lib/content/sat-numeric.json` contain the 154 items written for this change. The `original` and `sat-studio-phase3` fields record the declared origin. Reading passages and example datasets were written as practice scenarios. No external test-bank item, article excerpt, chart image or answer explanation was imported.
- `lib/content/sat-lessons.ts` contains the 18 new worked lessons and their checks. Existing lesson and completion IDs were preserved.
- The 120 legacy multiple-choice records and 24 legacy numeric records still resolve for previously assigned work, attempts and review. Fresh draws use the new bank. Repository records do not establish item-level rights for the legacy questions. The admin audit reports stored multiple-choice declarations and separate current catalog counts. It does not grant publication clearance.
- The author checked the new reading keys against each passage, the intended grammatical convention, or the supplied notes. The Math keys were independently recomputed in the content regression suite. Independent educator review of distractors, reading levels and difficulty labels, and owner approval of provenance are pending. The bank covers the mapped skills, with limited variety for some skill and difficulty combinations and repeat items possible across separate attempts.
- The SAT specifications were used for skill labels, structure and timing. Learners reach official materials via outbound links. Any proposed reuse of third-party content requires documented authorization. [College Board testing and content rules](https://satsuite.collegeboard.org/testing-rules/sat)

## Verification

- TypeScript, the production build and all 455 unit tests passed.
- Content checks matched each active item to its section and skill, checked answer indices and distinct options, recomputed Math answers and exercised both adaptive routes across 128 seeded attempts.
- Isolated HTTP integration passed for skill filters, whole-bank search, pagination, explanation access, the 12-item numeric drill and both complete 98-item adaptive attempts at the threshold boundaries.
- Chromium acceptance passed for the five workspaces, the Question Bank search and explanation flow, skill handoff from lessons and the bank, and both full-length and compact exam journeys.
- Browser bundle scanning checked 89 JavaScript assets against 247 private answer-explanation fingerprints.
- The source audit completed with existing unused-component advisories. Prettier still flags the same 287 files as the prior branch baseline.

The next editorial action is an independent educator review using the authored item IDs and skill labels, beginning with the smallest skill pools. Record any key, distractor or difficulty changes and rerun the same unit, API and browser checks.
