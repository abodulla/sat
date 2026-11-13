import test from "node:test";
import assert from "node:assert/strict";
import { examFocusReport,filteredExamReview,isUnansweredExamReview } from "../lib/domain/exam-insights.ts";
import type { MockExamModuleResult } from "../lib/domain/exam-types.ts";
import type { ReviewItem } from "../lib/domain/types.ts";

function answer(
  id: string, category: string, section: "rw"|"math", isCorrect: boolean,
  numericResponse?: string,
): ReviewItem {
  return {
    id, category, section, prompt: id, passage: "",
    options: numericResponse !== undefined ? [] : ["A","B","C","D"],
    selected: numericResponse !== undefined ? -1 : isCorrect ? 0 : -1,
    correct: numericResponse !== undefined ? -1 : 0,
    ...(numericResponse !== undefined ? {
      answerType: "numeric" as const,
      numericResponse, numericAnswer: "4",
    } : {}),
    explanation: "Original explanation",
    isCorrect,
  };
}
function module(index:number,review:ReviewItem[]):MockExamModuleResult {
  return {
    index,title:"Module "+index,section:index<2?"rw":"math",total:review.length,
    correct:review.filter(q=>q.isCorrect).length,review,seconds:100,timedOut:false,
  };
}
test("exam focus report groups Math and Reading topics and correctly counts numeric answers",()=>{
  const report=examFocusReport({modules:[
    module(0,[
      answer("a","Craft & Structure","rw",false),
      answer("b","Craft & Structure","rw",true),
      answer("c","Information & Ideas","rw",false),
      answer("d","Information & Ideas","rw",false),
    ]),
    module(2,[
      answer("e","Algebra","math",false,""),
      answer("f","Algebra","math",true,"4"),
      answer("g","Geometry","math",true,"4"),
      answer("h","Geometry","math",false,"3"),
    ]),
  ]});
  assert.deepEqual(report.numericMath,{correct:2,total:4});
  assert.equal(report.unanswered,4); // Two skipped R&W, one other R&W, one empty grid-in
  assert.equal(report.skills.length,4);
  assert.equal(report.skills.find(s=>s.category==="Algebra")?.accuracy,0.5);
  assert.deepEqual(report.practiceNext.map(x=>x.category),[
    "Information & Ideas","Algebra","Craft & Structure","Geometry",
  ]);
});
test("answerless results and all-correct results never invent weaknesses or predictions",()=>{
  const empty=examFocusReport({modules:[]});
  assert.deepEqual(empty,{skills:[],practiceNext:[],numericMath:{correct:0,total:0},unanswered:0});
  const good=examFocusReport({modules:[module(0,[
    answer("a","Algebra","math",true), answer("b","Algebra","math",true),
  ])]});
  assert.equal(good.practiceNext.length,0);
  assert.equal(good.unanswered,0);
  assert.equal(good.skills[0].accuracy,1);
});
test("a one-question category is too small to be classified as a practice priority",()=>{
  const report=examFocusReport({modules:[module(0,[
    answer("single","Advanced Math","math",false),
  ])]});
  assert.equal(report.skills[0].accuracy,0);
  assert.equal(report.practiceNext.length,0);
});

test("exam review filters keep original question numbers and separate incorrect from unanswered",()=>{
  const items=[
    answer("a","Craft & Structure","rw",true),
    {...answer("b","Craft & Structure","rw",false),selected:2},
    answer("c","Information & Ideas","rw",false),
    answer("d","Algebra","math",false,""),
    answer("e","Algebra","math",false,"2"),
    answer("f","Algebra","math",true,"4"),
  ];
  assert.deepEqual(filteredExamReview(items,"all").map(x=>x.index),[0,1,2,3,4,5]);
  assert.deepEqual(filteredExamReview(items,"needs-review").map(x=>x.index),[1,2,3,4]);
  assert.deepEqual(filteredExamReview(items,"unanswered").map(x=>x.index),[2,3]);
  assert.equal(isUnansweredExamReview(items[4]),false);
  assert.equal(isUnansweredExamReview(items[3]),true);
  assert.deepEqual(filteredExamReview([],"needs-review"),[]);
  assert.equal(items.length,6,"Filtering must never modify stored exam reviews");
});
