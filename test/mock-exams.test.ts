import {DEMO_SAT_FORM} from "../lib/domain/demo-sat-form.ts";
import {validCuratedSatForm,normalizePublishedSatAttempt} from "../lib/domain/published-sat-forms.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  mutateExamSnapshot,
  pruneMockExamHistory,
  createExamStartLimiter,
  createExamQuestionSets,
  createMixedExamQuestionSets,
  selectAdaptiveMixedMathQuestions,
  NUMERIC_MATH_PER_MODULE,
  validateExamAnswers,
  gradeExamModule,
  completeExam,
  normalizeExamData,
  MOCK_EXAM_MODULES,
  SAT_PRACTICE_MODULES,
  SAT_BREAK_SECONDS,
  scheduledSatBreak,
  breakCanResume,
  selectAdaptiveQuestions,
} from "../lib/domain/mock-exams.ts";
import type { Question } from "../lib/domain/types.ts";
import { mathInputQuestions, satExamMathInputQuestions } from "../lib/domain/math-response.ts";
import { normalizeStudyData } from "../lib/domain/study.ts";
const bank: Question[] = Array.from({ length: 40 }, (_, index) => ({
  id: `question-${index}`,
  section: index < 20 ? "rw" : "math",
  category: index < 20 ? "Craft & Structure" : "Algebra",
  difficulty: "easy",
  passage: "",
  prompt: `Question ${index}`,
  options: ["A", "B", "C", "D"],
  correct: index % 4,
  explanation: `Explanation ${index}`,
}));

test("SAT-style break starts after R&W module 2 and only for opted-in new attempts", () => {
  const now = Date.parse("2026-10-27T12:00:00Z");
  assert.equal(SAT_BREAK_SECONDS, 600);
  assert.equal(scheduledSatBreak("sat-practice", true, 1, now),
    "2026-10-27T12:10:00.000Z");
  for (const index of [0, 2, 3])
    assert.equal(scheduledSatBreak("sat-practice", true, index, now), null);
  assert.equal(scheduledSatBreak("sat-practice", false, 1, now), null);
  assert.equal(scheduledSatBreak("sat-adaptive", true, 1, now), "2026-10-27T12:10:00.000Z");
  assert.equal(scheduledSatBreak("compact", true, 1, now), null);
  assert.equal(scheduledSatBreak("adaptive-practice", true, 1, now), null);
  assert.equal(breakCanResume("2026-10-27T12:10:00Z", now), false);
  assert.equal(breakCanResume("2026-10-27T12:10:00Z", now + 600000), true);
  assert.equal(breakCanResume("invalid", now + 600000), false);
});

test("mock exam assigns four section-specific modules without repeated questions", () => {
  const sets = createExamQuestionSets(bank, () => 0.5);
  assert.equal(sets.length, 4);
  assert.equal(new Set(sets.flat()).size, 32);
  for (let index = 0; index < sets.length; index++) {
    assert.equal(sets[index].length, 8);
    assert.ok(
      sets[index].every(
        (id) =>
          bank.find((q) => q.id === id)?.section ===
          MOCK_EXAM_MODULES[index].section,
      ),
    );
  }
  assert.throws(() => createExamQuestionSets(bank.slice(0, 8)), /too small/);
});

test("mock exam answer validation rejects unassigned, duplicate and invalid choices", () => {
  const assigned = bank.slice(0, 8);
  assert.deepEqual(
    validateExamAnswers(assigned, [
      { id: "question-0", answer: 2 },
      { id: "question-1", answer: -1 },
    ]),
    { "question-0": 2, "question-1": -1 },
  );
  for (const answers of [
    [{ id: "question-35", answer: 0 }],
    [
      { id: "question-0", answer: 0 },
      { id: "question-0", answer: 1 },
    ],
    [{ id: "question-0", answer: 4 }],
    [{ id: "question-0", answer: 1.5 }],
    null,
  ])
    assert.throws(() => validateExamAnswers(assigned, answers), /Invalid/);
});

test("mock grading counts skipped answers, caps elapsed time, and consolidates results", () => {
  const sets = createExamQuestionSets(bank, () => 0.5);
  const modules = sets.map((ids, index) =>
    gradeExamModule(
      bank,
      ids,
      { [ids[0]]: bank.find((q) => q.id === ids[0])!.correct },
      index,
      99999,
      true,
    ),
  );
  assert.ok(
    modules.every((module) => module.correct === 1 && module.total === 8),
  );
  assert.equal(modules[0].review.filter((q) => q.selected === -1).length, 7);
  assert.equal(modules[0].seconds, 600);
  assert.equal(modules[2].seconds, 720);
  const result = completeExam(
    "attempt",
    "2026-10-24T10:00:00Z",
    "2026-10-24T10:44:00Z",
    modules,
  );
  assert.equal(result.correct, 4);
  assert.equal(result.total, 32);
  assert.equal(result.seconds, 2640);
  assert.ok(!("scaledScore" in result));
});

test("exam backup normalization accepts old data and derives totals from bounded reviews", () => {
  assert.deepEqual(normalizeExamData({}), {});
  const sets = createExamQuestionSets(bank, () => 0.5),
    modules = sets.map((ids, index) =>
      gradeExamModule(bank, ids, {}, index, 10, false),
    );
  const result = {
    ...completeExam(
      "attempt",
      "2026-10-24T10:00:00Z",
      "2026-10-24T10:44:00Z",
      modules,
    ),
    correct: 999,
    total: 999,
  };
  const activeExam = {
    id: "12345678-1234-1234-1234-123456789abc",
    accessToken: "a".repeat(64),
    answers: { "question-0": 1, "question-1": 99 },
    questionIndex: 999,
  };
  const normalized = normalizeExamData({ mockExams: [result], activeExam });
  assert.equal(normalized.mockExams?.[0].correct, 0);
  assert.equal(normalized.mockExams?.[0].total, 32);
  assert.equal(normalized.activeExam?.questionIndex, 26);
  assert.deepEqual(normalized.activeExam?.answers, { "question-0": 1 });
  assert.deepEqual(
    normalizeExamData({
      mockExams: [{ ...result, modules: [] }],
      activeExam: { ...activeExam, accessToken: "bad" },
    }),
    { mockExams: [] },
  );
});

test("exam review flags survive compatible workspace normalization and reject unsafe entries", () => {
  const activeExam = {
    id: "12345678-1234-1234-1234-123456789abc",
    accessToken: "a".repeat(64),
    questionIndex: 4,
    answers: {},
    flaggedQuestionIds: ["rw-01", "rw-01", "math_2", "__proto__", "bad id", "x".repeat(121), 77],
  };
  const normalized = normalizeExamData({ activeExam });
  assert.deepEqual(normalized.activeExam?.flaggedQuestionIds, ["rw-01", "math_2"]);
  assert.equal(normalized.activeExam?.questionIndex, 4);
  assert.equal(normalizeExamData({ activeExam: {...activeExam, flaggedQuestionIds: []} }).activeExam?.flaggedQuestionIds?.length, 0);
  const legacy = {...activeExam};
  delete (legacy as Partial<typeof legacy>).flaggedQuestionIds;
  assert.equal(normalizeExamData({activeExam:legacy}).activeExam?.flaggedQuestionIds, undefined);
  const massive = Array.from({length: 40}, (_,i)=>`item-${i}`);
  assert.equal(normalizeExamData({activeExam:{...activeExam, flaggedQuestionIds: massive}}).activeExam?.flaggedQuestionIds?.length, 27);
});

test("anonymous mock starts are limited per window and new key floods are bounded", () => {
  const limit = createExamStartLimiter(2, 1000, 2);
  assert.equal(limit("one", 0), false);
  assert.equal(limit("one", 1), false);
  assert.equal(limit("one", 2), true);
  assert.equal(limit("two", 2), false);
  assert.equal(limit("three", 3), true);
  assert.equal(limit("one", 1000), false);
  assert.equal(limit("three", 1002), false);
  assert.equal(limit("three", 1003), false);
  assert.equal(limit("three", 1004), true);
});

test("mock result retention keeps recent reviews within count and serialized byte limits", () => {
  const sets = createExamQuestionSets(bank, () => 0.5),
    modules = sets.map((ids, index) =>
      gradeExamModule(bank, ids, {}, index, 10, false),
    );
  const example = completeExam(
    "newest",
    "2026-10-24T10:00:00Z",
    "2026-10-24T10:44:00Z",
    modules,
  );
  const histories = Array.from({ length: 30 }, (_, index) => ({
    ...example,
    id: `result-${index}`,
  }));
  const limited = pruneMockExamHistory(histories);
  assert.equal(limited.length, 20);
  assert.equal(limited[0].id, "result-0");
  assert.equal(limited[19].id, "result-19");
  const budget = new TextEncoder().encode(
    JSON.stringify([histories[0]]),
  ).byteLength;
  const bounded = pruneMockExamHistory(histories, budget);
  assert.equal(bounded.length, 1);
  assert.equal(bounded[0].id, "result-0");
  assert.equal(pruneMockExamHistory([example, example]).length, 1);
  assert.equal(pruneMockExamHistory([example], 10).length, 0);
});

test("a stale save reloads after a competing submit instead of restoring the prior module", async () => {
  let stored = { moduleIndex: 0, deadline: 1000, answers: { q1: 0 } };
  let replacements = 0;
  const result = await mutateExamSnapshot(
    async () => structuredClone(stored),
    (snapshot) =>
      snapshot.moduleIndex > 0
        ? { value: snapshot }
        : { replacement: { ...snapshot, answers: { q1: 1 } }, value: snapshot },
    async () => {
      replacements++;
      stored = { moduleIndex: 1, deadline: 2000, answers: { q1: 2 } };
      return false;
    },
  );
  assert.equal(replacements, 1);
  assert.equal(result.moduleIndex, 1);
  assert.equal(result.deadline, 2000);
  assert.deepEqual(stored.answers, { q1: 2 });
});

test("exam CAS retries are bounded and never fall back to an unconditional write", async () => {
  let reads = 0,
    writes = 0;
  await assert.rejects(
    () =>
      mutateExamSnapshot(
        async () => ({ revision: ++reads }),
        (snapshot) => ({
          replacement: { revision: snapshot.revision + 1 },
          value: true,
        }),
        async () => {
          writes++;
          return false;
        },
      ),
    /changed too often/,
  );
  assert.equal(reads, 5);
  assert.equal(writes, 5);
});

test("SAT-length practice assigns 98 distinct questions with official-length module timing", () => {
  const originals = JSON.parse(
    readFileSync(new URL("../lib/questions.json", import.meta.url), "utf8"),
  ) as Question[];
  const assigned = createExamQuestionSets(originals, () => 0.5, "sat-practice");
  assert.deepEqual(assigned.map((set) => set.length), [27, 27, 22, 22]);
  assert.equal(new Set(assigned.flat()).size, 98);
  assert.deepEqual(
    SAT_PRACTICE_MODULES.map((module) => module.durationSeconds / 60),
    [32, 32, 35, 35],
  );
  for (let index = 0; index < assigned.length; index++) {
    assert.ok(
      assigned[index].every((id) =>
        originals.some((q) => q.id === id && q.section === SAT_PRACTICE_MODULES[index].section),
      ),
    );
  }
  assert.throws(
    () => createExamQuestionSets([...originals.filter(q=>q.section==="rw").slice(0,53),...originals.filter(q=>q.section==="math")], () => 0.5, "sat-practice"),
    /too small/,
  );
});

test("SAT-length grading and workspace history preserve complete 98-item answer reviews", () => {
  const originals = JSON.parse(
    readFileSync(new URL("../lib/questions.json", import.meta.url), "utf8"),
  ) as Question[];
  const sets = createExamQuestionSets(originals, () => 0.25, "sat-practice");
  const modules = sets.map((ids, index) =>
    gradeExamModule(originals, ids, {}, index, 5000, true, "sat-practice"),
  );
  assert.deepEqual(modules.map((module) => module.total), [27, 27, 22, 22]);
  assert.equal(modules.reduce((total, module) => total + module.seconds, 0), 134 * 60);
  const result = completeExam(
    "full-sat-test", new Date("2026-10-01").toISOString(),
    new Date("2026-10-02").toISOString(), modules, "sat-practice",
  );
  assert.equal(result.total, 98);
  assert.equal(result.format, "sat-practice");
  const normalized = normalizeExamData({ mockExams: [result] });
  assert.equal(normalized.mockExams?.[0].total, 98);
  assert.equal(normalized.mockExams?.[0].format, "sat-practice");
  assert.equal(normalized.mockExams?.[0].modules.flatMap((module) => module.review).length, 98);
});

test("adaptive routing selects new easy or hard section questions after first-module score", () => {
  const originals = JSON.parse(readFileSync(new URL("../lib/questions.json", import.meta.url), "utf8")) as Question[];
  const sets = createExamQuestionSets(originals, () => 0.5, "adaptive-practice");
  assert.deepEqual(sets.map(s => s.length), [8, 0, 8, 0]);
  const rwLow = selectAdaptiveQuestions(originals,"rw",sets.flat(),1,8);
  const rwHigh = selectAdaptiveQuestions(originals,"rw",sets.flat(),7,8);
  assert.equal(rwLow.length,8);
  assert.equal(rwHigh.length,8);
  assert.equal(new Set([...sets[0],...rwHigh]).size,16);
  assert.ok(rwLow.every(id=>originals.some(q=>q.id===id && q.section==="rw")));
  assert.ok(rwHigh.every(id=>originals.some(q=>q.id===id && q.section==="rw")));
  const difficulty = (id:string) => originals.find(q=>q.id===id)!.difficulty.toLowerCase();
  const levels:Record<string,number> = {easy:1,medium:2,hard:3};
  const avg = (ids:string[]) => ids.reduce((sum,id)=>sum+(levels[difficulty(id)]??0),0)/ids.length;
  assert.ok(avg(rwHigh)>=avg(rwLow));
  const math = selectAdaptiveQuestions(originals,"math",sets.flat(),7,8);
  assert.equal(new Set([...sets[2],...math]).size,16);
  const mock = [sets[0],rwHigh,sets[2],math].map((ids,index)=>
    gradeExamModule(originals,ids,{},index,1,false,"adaptive-practice"));
  const record = completeExam("adaptive-test","2026-10-01","2026-10-02",mock,"adaptive-practice");
  assert.equal(record.total,32);
  assert.equal(record.format,"adaptive-practice");
  assert.equal(normalizeExamData({mockExams:[record]}).mockExams?.[0].format,"adaptive-practice");
});


test("full-length adaptive routes preserve domain quotas while selecting different unseen questions", () => {
 const bank=JSON.parse(readFileSync(new URL("../lib/questions.json",import.meta.url),"utf8")) as Question[];
 assert.equal(bank.length,120);
 const first=createMixedExamQuestionSets(bank,satExamMathInputQuestions,()=>0.5,"sat-adaptive");
 assert.deepEqual(first.map(x=>x.length),[27,0,22,0]);
 const easy=selectAdaptiveQuestions(bank,"rw",first.flat(),3,27,27);
 const hard=selectAdaptiveQuestions(bank,"rw",first.flat(),25,27,27);
 assert.notDeepEqual(easy,hard);
 const easyM=selectAdaptiveMixedMathQuestions(
   bank,satExamMathInputQuestions,[...first[0],...hard,...first[2]],3,22,
 );
 const hardM=selectAdaptiveMixedMathQuestions(
   bank,satExamMathInputQuestions,[...first[0],...easy,...first[2]],20,22,
 );
 assert.notDeepEqual(easyM,hardM);
 const modules=[
   gradeExamModule(bank,first[0],{},0,10,false,"sat-adaptive"),
   gradeExamModule(bank,hard,{},1,10,false,"sat-adaptive"),
   gradeExamModule(bank,first[2],{},2,10,false,"sat-adaptive",satExamMathInputQuestions),
   gradeExamModule(bank,hardM,{},3,10,false,"sat-adaptive",satExamMathInputQuestions),
 ];
 const result=completeExam("adaptive-98","2026-10-27","2026-10-27",modules,"sat-adaptive");
 assert.equal(result.total,98);
 assert.equal(new Set(modules.flatMap(m=>m.review.map(r=>r.id))).size,98);
 assert.equal(normalizeExamData({mockExams:[result]}).mockExams?.[0].format,"sat-adaptive");
});

test("SAT-length modules follow rounded College Board content-domain proportions", () => {
  const original = JSON.parse(readFileSync(new URL("../lib/questions.json", import.meta.url), "utf8")) as Question[];
  const sets = createMixedExamQuestionSets(original, satExamMathInputQuestions, () => 0.5, "sat-practice");
  const categoryCounts = (ids: string[]) => {
    const counts: Record<string, number> = {};
    for (const id of ids) {
      const item = original.find((question) => question.id === id) ??
        satExamMathInputQuestions.find((question) => question.id === id);
      assert.ok(item, "Every selected question must exist in its server-side bank.");
      counts[item.category] = (counts[item.category] ?? 0) + 1;
    }
    return counts;
  };
  assert.deepEqual(categoryCounts(sets[0]), {
    "Craft & Structure": 8, "Information & Ideas": 7,
    "Expression of Ideas": 5, "Standard English Conventions": 7,
  });
  assert.deepEqual(categoryCounts(sets[1]), {
    "Craft & Structure": 7, "Information & Ideas": 7,
    "Expression of Ideas": 6, "Standard English Conventions": 7,
  });
  assert.deepEqual(categoryCounts(sets[2]), {
    "Algebra": 8, "Advanced Math": 8,
    "Problem Solving & Data Analysis": 3, "Geometry & Trigonometry": 3,
  });
  assert.deepEqual(categoryCounts(sets[3]), {
    "Algebra": 8, "Advanced Math": 7,
    "Problem Solving & Data Analysis": 4, "Geometry & Trigonometry": 3,
  });
  const mathTotals = categoryCounts([...sets[2], ...sets[3]]);
  assert.deepEqual(mathTotals, {
    "Algebra": 16, "Advanced Math": 15,
    "Problem Solving & Data Analysis": 7, "Geometry & Trigonometry": 6,
  });
});

test("new SAT-length exams mix 16 choice and 6 original numeric Math items in each module", () => {
  const original = JSON.parse(readFileSync(new URL("../lib/questions.json", import.meta.url), "utf8")) as Question[];
  const sets = createMixedExamQuestionSets(original, satExamMathInputQuestions, () => 0.5, "sat-practice");
  assert.deepEqual(sets.map(ids => ids.length), [27, 27, 22, 22]);
  assert.equal(NUMERIC_MATH_PER_MODULE, 6);
  assert.equal(new Set(sets.flat()).size, 98);
  assert.equal(sets[2].filter(id => satExamMathInputQuestions.some(q => q.id === id)).length, 6);
  assert.equal(sets[3].filter(id => satExamMathInputQuestions.some(q => q.id === id)).length, 6);
  const adaptive = createMixedExamQuestionSets(original, satExamMathInputQuestions, () => 0.5, "sat-adaptive");
  assert.deepEqual(adaptive.map(ids => ids.length), [27, 0, 22, 0]);
  const other = selectAdaptiveMixedMathQuestions(original, satExamMathInputQuestions, adaptive.flat(), 15, 22);
  assert.equal(other.length, 22);
  assert.equal(other.filter(id => satExamMathInputQuestions.some(q => q.id === id)).length, 6);
  assert.equal(new Set([...adaptive.flat(),...other]).size, 71);
});

test("numeric Math answers are type-checked, safely graded, and preserved in exam/backup reviews", () => {
  const original = JSON.parse(readFileSync(new URL("../lib/questions.json", import.meta.url), "utf8")) as Question[];
  const assigned = [original.find(q => q.section === "math")!, mathInputQuestions[0], mathInputQuestions[9]];
  assert.deepEqual(validateExamAnswers(assigned, [
    {id:assigned[0].id,answer:1}, {id:mathInputQuestions[0].id,answer:"9"},
    {id:mathInputQuestions[9].id,answer:"1/4"}
  ]), {[assigned[0].id]:1,[mathInputQuestions[0].id]:"9",[mathInputQuestions[9].id]:"1/4"});
  for (const input of [999, null, "1".repeat(41), "9<script>", "2e4"]) {
    assert.throws(() => validateExamAnswers([mathInputQuestions[0]], [{id:mathInputQuestions[0].id,answer:input}]),
      /Invalid numeric/);
  }
  assert.throws(() => validateExamAnswers([assigned[0]], [{id:assigned[0].id,answer:"2"}]),
    /Invalid multiple-choice/);
  const sets = createMixedExamQuestionSets(original, satExamMathInputQuestions, () => 0.5, "sat-practice");
  const answers: Record<string,number|string> = {};
  for (const id of sets[2]) if (satExamMathInputQuestions.some(q => q.id === id)) {
    const q = satExamMathInputQuestions.find(q => q.id === id)!;
    answers[id] = q.id === "grid-10" ? "1/4" : String(q.answer);
  }
  const reviewed = gradeExamModule(original,sets[2],answers,2,100,false,"sat-practice",satExamMathInputQuestions);
  assert.equal(reviewed.total,22);
  const numeric = reviewed.review.filter(q => q.answerType === "numeric");
  assert.equal(numeric.length,6);
  assert.ok(numeric.every(q => q.isCorrect));
  assert.ok(numeric.every(q => q.options.length === 0 && q.numericAnswer && q.numericResponse));
  const result = completeExam("mixed", "2026-10-27", "2026-10-27", [
    gradeExamModule(original,sets[0],{},0,10,false,"sat-practice"),
    gradeExamModule(original,sets[1],{},1,10,false,"sat-practice"),
    reviewed,
    gradeExamModule(original,sets[3],{},3,10,false,"sat-practice",satExamMathInputQuestions),
  ],"sat-practice");
  const restored = normalizeExamData({mockExams:[result]});
  assert.equal(restored.mockExams?.[0].total,98);
  assert.equal(restored.mockExams?.[0].modules[2].review.filter(q => q.answerType === "numeric").length,6);
  const saved = normalizeStudyData({bookmarks:[{
    id:numeric[0].id,list:"Math",savedAt:"2026-10-27T00:00:00Z",question:numeric[0],
  }]});
  assert.equal(saved.bookmarks?.[0].question.answerType,"numeric");
  const workspace = normalizeExamData({activeExam:{
    id:"12345678-1234-1234-1234-123456789abc",
    accessToken:"a".repeat(64), answers:{[mathInputQuestions[0].id]:"1/4",x:2}, questionIndex:5,
  }});
  assert.equal(workspace.activeExam?.answers[mathInputQuestions[0].id],"1/4");
  assert.equal(workspace.activeExam?.answers.x,2);
});


test("published forms require complete rights-reviewed unique ordered SAT modules and preserve standalone results",()=>{
  const fixtureBank:Question[]=Array.from({length:98},(_,i)=>({...bank[0],id:"fixture-"+i,section:i<54?"rw":"math"}));
  const sets=[fixtureBank.slice(0,27),fixtureBank.slice(27,54),fixtureBank.slice(54,76),fixtureBank.slice(76)].map(items=>items.map(q=>q.id));
  const form={id:"fixture",title:"Fixture form",examDate:"2026-01-01",region:"International" as const,formCode:"A",rightsReview:"test-only",questionSets:sets};
  assert.equal(validCuratedSatForm(form,fixtureBank,[],"2026-02-01"),true);
  assert.equal(validCuratedSatForm({...form,rightsReview:""},fixtureBank,[],"2026-02-01"),false);
  assert.equal(validCuratedSatForm({...form,questionSets:[sets[0],sets[0],sets[2],sets[3]]},fixtureBank,[],"2026-02-01"),false);
  assert.equal(validCuratedSatForm({...form,examDate:"2026-03-01"},fixtureBank,[],"2026-02-01"),false);
  const selection=normalizePublishedSatAttempt({form,moduleIndex:3})!;
  assert.equal(selection.moduleIndex,3);
  const module=gradeExamModule(fixtureBank,sets[3],{},0,60,false,"sat-practice",[],3);
  assert.equal(module.title,"Math · Module 2");
  const result=completeExam("fixture-attempt","2026-01-01T00:00:00Z","2026-01-01T00:01:00Z",[module],"sat-practice",selection);
  const restored=normalizeExamData({mockExams:[result]}).mockExams?.[0];
  assert.equal(restored?.total,22);
  assert.equal(restored?.modules.length,1);
  assert.equal(restored?.publishedForm?.moduleIndex,3);
  assert.equal(restored?.publishedForm?.form.id,"fixture");
  assert.equal(normalizePublishedSatAttempt({form,moduleIndex:4}),null);
});


test("demo uses 98 unique original questions, six numeric items per Math module and preserves its label",()=>{
  const choices=JSON.parse(readFileSync(new URL("../lib/content/sat-questions.json",import.meta.url),"utf8"));
  const numeric=JSON.parse(readFileSync(new URL("../lib/content/sat-numeric.json",import.meta.url),"utf8"));
  assert.equal(validCuratedSatForm(DEMO_SAT_FORM,choices,numeric),true);
  assert.deepEqual(DEMO_SAT_FORM.questionSets.map(set=>set.length),[27,27,22,22]);
  assert.equal(new Set(DEMO_SAT_FORM.questionSets.flat()).size,98);
  const originals=new Set([...choices,...numeric].filter(q=>q.rights==="original").map(q=>q.id));
  assert.ok(DEMO_SAT_FORM.questionSets.flat().every(id=>originals.has(id)));
  const numbers=new Set(numeric.map((q: { id: string })=>q.id));
  assert.deepEqual(DEMO_SAT_FORM.questionSets.map(set=>set.filter(id=>numbers.has(id)).length),[0,0,6,6]);
  const attempt=normalizePublishedSatAttempt({form:DEMO_SAT_FORM,moduleIndex:3});
  assert.equal(attempt?.form.demo,true);
  assert.equal(attempt?.moduleIndex,3);
  const module=gradeExamModule(choices,[...DEMO_SAT_FORM.questionSets[3]],{},0,60,false,"sat-practice",numeric,3);
  const result=completeExam("demo-test","2026-12-08T00:00:00Z","2026-12-08T00:01:00Z",[module],"sat-practice",attempt!);
  assert.equal(normalizeExamData({mockExams:[result]}).mockExams?.[0].publishedForm?.form.demo,true);
});
