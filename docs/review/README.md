# SAT Studio academic and rights review

**Review state — pending.** This packet identifies what to inspect, where it came from and what the software has verified. No reviewer decision, license grant or official SAT endorsement is implied.

## Start with the evidence

- [Item register](ITEMS.csv) lists 2,046 review records. Each row contains an ID, use, source, history anchor, content fingerprint and two pending decisions.
- [Skill coverage](COVERAGE.csv) breaks down all 30 skills by difficulty and pool. The most concentrated area is Words in context, with 319 of the 637 practice choices. Of these, 312 also appear as vocabulary examples. Prioritize the quality of their distractors and the balance of mixed sets.
- [File fingerprints](FILES.csv) identify 37 source and media files by SHA-256. Hashes allow reviewers to detect changes and bind notes to an edition. Copyright ownership needs separate evidence.

### What the counts include

| Material | Records | Review focus |
| --- | ---: | --- |
| Active choice practice | 637 | 235 easy, 294 medium, 108 hard. Re-solve each item and challenge each distractor |
| Numeric drill bank | 24 | Equivalent fractions and decimals, rounding instructions and accepted tolerance |
| Diagnostic items | 32 | Balance across eight domains and two difficulty levels |
| Independent mastery items | 212 | Exact skill, fresh wording and separation from everyday practice |
| Protected exam items | 392 | Two disjoint forms and four independent sections. Check answerability, reasonable pacing and the explanation |
| Historical records without a rights declaration | 144 | Hold outside fresh draws. Trace the source and scope of any permission before reuse |
| Replaced numeric variants | 106 | Compatibility for historic reviews and interrupted work |
| Vocabulary and flashcards | 352 | One record for each term, definition and example used by both features |
| Written lessons and checks | 111 | 37 lessons and 74 separately keyed checks |
| Silent videos and transcripts | 10 | Check each of the six text screens against the transcript, readability, seeking and playback |
| Guides and practice challenges | 15 | Five step-by-step guides and ten skill-linked goals |
| Assembled assessments | 11 | One diagnostic, two complete forms, four section selections from those forms and four separate section exams |
| **Total review records** | **2,046** | Includes assemblies and archived material. The current question bank accounts for 1,297 records |

The admin inventory counts the ten beta deliverables. Its historical governance summary includes the older choice bank and practice variants. The review register also covers superseded diagnostic and mastery variants, checks, media and assemblies. A single item can serve two formats without being counted twice as a distinct question.

## Private reviewer workflow

1. On a trusted checkout, use Node 22.18 or newer. Run `npm run review:content` to validate the three CSV files against the current content. A stale register fails the check.
2. Run `npm run review:packet`. It writes a self-contained HTML file in a new private temporary directory. Open it locally in a browser that permits local documents. Keep it off public sites, the repository, email and shared artifact stores. The file contains protected questions and answer keys. Its comparison control supports independent work, and anyone with the file can inspect its source.
3. Filter by group, use, skill or ID. Record an independent solution before comparing the key. For every choice, identify why the best response follows from the givens and why each alternative fails. Recalculate numerical results separately. Check lesson steps, graphs, units, difficulty, terminology, legibility, keyboard access, transcripts and cultural or linguistic ambiguity. Flag a revision when a second answer is defensible.
4. For rights review, obtain a source document or original-author attestation with item IDs, contributors, dates, use of automated generation, relevant publisher or contractor terms and any third-party dependencies. For licensed material record the grantor, license reference, expiry, territory, digital redistribution, adaptation and attribution terms. Use a private document reference in the notes. Keep personal data and contracts out of the repository.
5. Record findings, export the private JSON and retain it in controlled storage. Each export identifies the reviewed edition and item fingerprints. Resume rejects a mismatched edition or altered fingerprint. Export before closing. Notes in an open tab are held in memory. Each reviewer should use a separate file. The owner must reconcile recommendations and sign off independently.
6. For a correction, preserve existing attempt IDs where the meaning is unchanged. Retire materially different items with a compatibility path for old work. Inspect changes, rebuild with `node --experimental-strip-types scripts/review-content.mjs --register`, review the CSV diff and rerun the full checks. Re-review affected material and dependent selections.

## Provenance and outstanding evidence

History anchors point to relevant source editions. The file and row hashes identify what is under review now. An older commit may contain earlier wording, and a contributor name alone cannot establish a chain of title.

| Cohort | Evidence in the repository | Remaining decision |
| --- | --- | --- |
| Core choice and numeric bank | [Phase 3 authoring note](../PHASE-3-EDUCATIONAL-CONTENT.md), [initial bank](https://github.com/abodulla/sat/commit/9bb05923c45523c2223a56b1eb2c6ca1cdeb2458) and [item revisions](https://github.com/abodulla/sat/commit/6bc19e8e3704e3f00535130cb76dac662b1ec7b8) | Confirm underlying text, scenarios, datasets and explanations |
| Protected bank, supplemental pools and variants | [Exam bank](https://github.com/abodulla/sat/commit/7820002d2417c7e485c4658d6bf21580b0ca54b6) and [skill pools](https://github.com/abodulla/sat/commit/c1133f8d2ce78e0df72d019b33ca20b53fa01c0b) | Confirm the declarations and preserve excluded versions |
| Context deck, transfer questions, Form B and workshops | [Expansion](https://github.com/abodulla/sat/commit/49a182926a3d68eefe7cdc141392626bd6c60822) contains AI-assisted authored text and question definitions. The ten 54-second VP9 clips use the lesson text, rendered shapes and DejaVu Sans regular and bold. They contain no audio or third-party footage. See the [DejaVu license](https://dejavu-fonts.github.io/License.html) | Check editorial accuracy, authoring terms, uniqueness, embedded material and permission for the intended use |
| Lessons, vocabulary and assemblies | [Concept library](../../lib/domain/concepts.ts), [supplemental lessons](../../lib/content/sat-lessons.ts), [starter cards](../../lib/domain/vocabulary.ts), [workshop material](../../lib/content/workshops.ts) and referenced item fingerprints | Inspect original writing, modified examples and each linked component |
| Historic choice items | Found 98 IDs at [78dd8e8](https://github.com/abodulla/sat/commit/78dd8e8b77615e207d77e4381ed1c720c90c5da2), 14 at [7a79307](https://github.com/abodulla/sat/commit/7a79307572b3fd905c8c9fd81cf8cb464687f4ec) and 8 at [6279314](https://github.com/abodulla/sat/commit/62793144ddef5cff0ebf05877e1bc264a4cec68e) | Obtain item-level provenance or keep out of new use |
| Historic numeric items | Found 12 IDs at [e6e8a9f](https://github.com/abodulla/sat/commit/e6e8a9f595cbcf4dcb97cd8885263b23229f442a) and 12 at [10d8cd9](https://github.com/abodulla/sat/commit/10d8cd905d75531c9987a93d540049d6d2221c0f) | File-level descriptions are available. Per-item declarations are absent |

## Automated evidence

- [Academic coverage tests](../../test/beta-readiness.test.ts) check distinct IDs and stems, normalized numeric variants, choice validity, explanation presence, domain mapping, tier coverage, actual files and inventory shortfalls. The context cases compare each keyed definition to the corresponding entry and check the rationale.
- [Core](../../test/phase3-content.test.ts), [protected and supplemental](../../test/exam-content.test.ts) and [transfer and Form B](../../test/beta-readiness.test.ts) tests independently recalculate math keys. The [HTTP suite](../../scripts/test-integration.mjs) submits all 196 form items and separately completes each two-module section.
- [Lesson checks](../../test/concepts.test.ts), [vocabulary persistence](../../test/vocabulary.test.ts), [real browser playback](../../scripts/test-local-auth.mjs) and the [offline packet test](../../scripts/test-review-packet.mjs) cover the learning and review interfaces. [Register tests](../../test/content-review.test.ts) check drift and exclude protected assessment text from the shared CSV.
- The [SAT structure](https://satsuite.collegeboard.org/sat/whats-on-the-test/structure) supplies a format reference. The two fixed forms are independent practice materials. Educators must evaluate difficulty and fairness. No official score conversion or empirical calibration has been established.
