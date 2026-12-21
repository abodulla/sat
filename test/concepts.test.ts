import test from "node:test";
import assert from "node:assert/strict";
import {
  CONCEPT_LESSONS,
  gradeConceptLesson,
  normalizeConceptData,
  updateConceptProgress,
} from "../lib/domain/concepts.ts";
import { parseImport } from "../lib/domain/backups.ts";
import { emptyData } from "../lib/domain/workspace.ts";

test("original concept library has consistent IDs, categories, and two valid formative checks", () => {
  assert.equal(CONCEPT_LESSONS.length, 37);
  assert.equal(new Set(CONCEPT_LESSONS.map(lesson=>lesson.id)).size, CONCEPT_LESSONS.length);
  for (const lesson of CONCEPT_LESSONS) {
    assert.ok(lesson.rule.length >= 40 && lesson.example.length > 10);
    assert.equal(lesson.checks.length, 2);
    for (const check of lesson.checks) {
      assert.equal(check.options.length, 4);
      assert.ok(check.options.every(option => option.length > 0));
      assert.ok(Number.isInteger(check.correct) && check.correct >= 0 && check.correct < 4);
      assert.ok(check.explanation.length > 10);
    }
  }
  assert.ok(CONCEPT_LESSONS.some(lesson => lesson.section === "math"));
  assert.ok(CONCEPT_LESSONS.some(lesson => lesson.section === "rw"));
});

test("lesson checking validates every response and grades against the original answer key", () => {
  for (const lesson of CONCEPT_LESSONS) {
    const correct = lesson.checks.map(check => check.correct);
    assert.deepEqual(gradeConceptLesson(lesson,correct).correct,[true,true]);
    assert.equal(gradeConceptLesson(lesson,correct).score,2);
    const wrong = lesson.checks.map(check => (check.correct+1)%4);
    assert.equal(gradeConceptLesson(lesson,wrong).score,0);
    assert.throws(() => gradeConceptLesson(lesson,[-1, correct[1]]),/Answer both/);
    assert.throws(() => gradeConceptLesson(lesson,[correct[0]]),/Answer both/);
  }
});

test("mastery persists only after perfect formative checks, survives retakes", () => {
  const id = CONCEPT_LESSONS[0].id;
  const once = updateConceptProgress([],id,1,"2026-10-28T12:00:00Z");
  assert.equal(once[0].bestScore,1);
  assert.equal(once[0].completedAt,undefined);
  const twice = updateConceptProgress(once,id,2,"2026-10-29T12:00:00Z");
  assert.equal(twice[0].attempts,2);
  assert.equal(twice[0].bestScore,2);
  assert.equal(twice[0].completedAt,"2026-10-29T12:00:00.000Z");
  const later = updateConceptProgress(twice,id,0,"2026-10-30T12:00:00Z");
  assert.equal(later[0].completedAt,twice[0].completedAt);
  assert.equal(later[0].bestScore,2);
  assert.equal(later[0].attempts,3);
  assert.throws(()=>updateConceptProgress([], "unknown", 2), /Invalid/);
  assert.throws(()=>updateConceptProgress([], id, 9), /Invalid/);
});

test("concept progress survives export/import and legacy backups remain valid", () => {
  const raw = emptyData();
  assert.deepEqual(normalizeConceptData(raw as unknown as Record<string,unknown>),{});
  const id = CONCEPT_LESSONS[3].id;
  const improved = {...raw,conceptProgress:updateConceptProgress([],id,2,"2026-10-28T13:00:00Z")};
  assert.deepEqual(parseImport(JSON.parse(JSON.stringify(improved))),improved);
  assert.deepEqual(parseImport(JSON.parse(JSON.stringify(raw))),raw);
});

test("invalid, duplicate or fabricated lesson progress is safely discarded", () => {
  const id=CONCEPT_LESSONS[0].id;
  const record=updateConceptProgress([],id,2,"2026-10-28T12:00:00Z")[0];
  const data=normalizeConceptData({conceptProgress:[
    record,record,{...record,lessonId:"unknown"},{...record,lessonId:CONCEPT_LESSONS[1].id,attempts:-1},
    {...record,lessonId:CONCEPT_LESSONS[2].id,bestScore:1}
  ]});
  assert.deepEqual(data.conceptProgress,[record]);
  assert.throws(()=>normalizeConceptData({conceptProgress:Array.from({length:CONCEPT_LESSONS.length + 6},()=>record)}),/too many/);
});
