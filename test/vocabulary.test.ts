import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_VOCABULARY_CARDS,
  addStarterVocabulary,
  addVocabularyDays,
  createVocabularyCard,
  dueVocabularyCards,
  normalizeVocabularyData,
  reviewVocabularyCard,
} from "../lib/domain/vocabulary.ts";
import { emptyData } from "../lib/domain/workspace.ts";
import { parseImport } from "../lib/domain/backups.ts";

const day = "2026-10-28";
const first = createVocabularyCard(
  "bolster", "To strengthen or support.", "Evidence bolstered the claim.", "custom-1", day,
);

test("starter deck adds distinct cards and can be added repeatedly without duplication", () => {
  const added = addStarterVocabulary([], day);
  assert.equal(added.length, 352);
  assert.equal(addStarterVocabulary(added, day).length, 352);
  assert.deepEqual(parseImport({...emptyData(), vocabulary:added}).vocabulary,added);
  assert.ok(added.every(card => card.dueOn === day && card.source === "starter"));
  assert.equal(dueVocabularyCards(added, day).length, 352);
});

test("review scheduling remembers difficulty and returns missed cards to today's due queue", () => {
  const again = reviewVocabularyCard(first, "again", day);
  assert.equal(again.dueOn, day);
  assert.equal(again.successfulReviews, 0);
  const hard = reviewVocabularyCard(first, "hard", day);
  assert.equal(hard.dueOn, "2026-10-29");
  const good = reviewVocabularyCard(hard, "good", "2026-10-29");
  assert.equal(good.reviews, 2);
  assert.equal(good.successfulReviews, 2);
  assert.ok(good.dueOn > "2026-10-29");
  assert.ok(reviewVocabularyCard(first, "easy", day).dueOn > hard.dueOn);
  assert.equal(dueVocabularyCards([again, good], day).length, 1);
  assert.equal(reviewVocabularyCard(good, "again", day).level, 0);
});

test("calendar date arithmetic handles leap years and year boundaries", () => {
  assert.equal(addVocabularyDays("2024-02-28", 1), "2024-02-29");
  assert.equal(addVocabularyDays("2026-12-31", 1), "2027-01-01");
  assert.throws(() => addVocabularyDays("2026-02-30", 1), /Invalid/);
});

test("word creation validates content and backup safely drops malformed cards", () => {
  assert.throws(() => createVocabularyCard(" ", "definition", "", "id", day), /Word/);
  assert.throws(() => createVocabularyCard("word", "", "", "id", day), /Definition/);
  assert.throws(() => reviewVocabularyCard(first, "other" as never, day), /Invalid/);
  const normalized = normalizeVocabularyData({vocabulary:[
    first, first, {...first, id:"bad", dueOn:"2026-02-30"},
    {...first, id:"invalid", level:Infinity},
    {...first, id:"valid", lastReviewedAt:"2026-10-27"}
  ]});
  assert.deepEqual(normalized.vocabulary?.map(c=>c.id), ["custom-1","valid"]);
  assert.deepEqual(normalizeVocabularyData({}), {});
});

test("vocabulary has bounded persistence and survives backup round-trips", () => {
  const data = {...emptyData(), vocabulary:[reviewVocabularyCard(first,"good",day)]};
  assert.deepEqual(parseImport(JSON.parse(JSON.stringify(data))), data);
  assert.throws(
    () => normalizeVocabularyData({vocabulary:Array.from({length:MAX_VOCABULARY_CARDS+1},()=>first)}),
    /500-card/,
  );
});

test("workspace import preserves both a legacy snapshot and a deliberately emptied collection", () => {
  const legacy = { ...emptyData(), name: "Existing student", studyGoalMinutes: 45 };
  assert.deepEqual(parseImport(JSON.parse(JSON.stringify(legacy))), legacy);
  const emptied = { ...legacy, vocabulary: [] };
  assert.deepEqual(parseImport(JSON.parse(JSON.stringify(emptied))), emptied);
});
