import test from "node:test";
import assert from "node:assert/strict";
import {distinctQuestionChoices,questionMatchesActivity} from "../lib/domain/classroom-question-selection.ts";

test("original classroom questions need four distinct choices",()=>{
 assert.equal(distinctQuestionChoices(["2","3","4","5"]),true);
 assert.equal(distinctQuestionChoices(["2"," 2 ","4","5"]),false);
 assert.equal(distinctQuestionChoices(["Hello","hello","4","5"]),false);
 assert.equal(distinctQuestionChoices(["3","３","4","5"]),false);
 assert.equal(distinctQuestionChoices(["2","3","4"]),false);
 assert.equal(distinctQuestionChoices(["2","","4","5"]),false);
});
test("selected reusable questions must match SAT classroom section and difficulty",()=>{
 assert.equal(questionMatchesActivity({section:"math",difficulty:"medium"},
   {section:"math",difficulty:"Medium"}),true);
 assert.equal(questionMatchesActivity({section:"rw",difficulty:"all"},
   {section:"math",difficulty:"Medium"}),false);
 assert.equal(questionMatchesActivity({section:"math",difficulty:"easy"},
   {section:"math",difficulty:"Medium"}),false);
 assert.equal(questionMatchesActivity({section:"all",difficulty:"all"},
   {section:"rw",difficulty:"Hard"}),true);
});
