import test from "node:test";
import assert from "node:assert/strict";
import { normalizeMistakeReasons } from "../lib/domain/mistakes.ts";
test("sanitizes learner reflections without losing safe tags",()=>{
 const safe=normalizeMistakeReasons({mistakeReasons:{"q-1":"evidence","prototype__":"concept","x":"invalid"}});
 assert.deepEqual(safe.mistakeReasons,{"q-1":"evidence","prototype__":"concept"});
});
test("never trusts strings or arrays as reflection maps",()=>{
 assert.deepEqual(normalizeMistakeReasons({mistakeReasons:"wrong"}),{});
});
