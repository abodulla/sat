import test from "node:test";
import assert from "node:assert/strict";
import { NAVIGATION_GROUPS, NAVIGATION_ITEMS, PAGE_LABELS, navigationForRole, searchNavigation } from "../features/studio/navigation.ts";

test("navigation has unique routes, grouped labels and destination titles",()=>{
  const ids=NAVIGATION_ITEMS.map(item=>item.id);
  assert.equal(new Set(ids).size,ids.length);
  assert.ok(NAVIGATION_GROUPS.every(group=>group.label&&group.items.length>0));
  assert.ok(NAVIGATION_ITEMS.every(item=>PAGE_LABELS[item.id]&&item.label&&item.icon));
});

test("navigation scopes exams while keeping student history and shared account tools",()=>{
  const ids=(track:"sat"|"est-i"|"act"|null)=>navigationForRole("student",track).flatMap(g=>g.items.map(i=>i.id));
  assert.deepEqual(ids(null),["choose-exam","classrooms","settings"]);
  assert.ok(ids("sat").includes("exams")&&!ids("sat").includes("act"));
  assert.ok(ids("est-i").includes("est-i")&&!ids("est-i").includes("practice"));
  assert.ok(ids("act").includes("act")&&!ids("act").includes("exams"));
  assert.ok(ids("sat").includes("mistakes"));
  assert.ok(!ids("est-i").includes("tutor"));
  assert.deepEqual(navigationForRole("admin",null).flatMap(g=>g.items.map(i=>i.id)),["dashboard","admin-users","settings"]);
  assert.deepEqual(navigationForRole("instructor",null).flatMap(g=>g.items.map(i=>i.id)),["dashboard","classrooms","settings"]);
});
test("command palette filters labels and aliases predictably",()=>{
  assert.ok(searchNavigation("math").some(item=>item.id==="calculator"));
  assert.ok(searchNavigation("grammar").some(item=>item.id==="concepts"));
  assert.ok(searchNavigation("EXAMS").some(item=>item.id==="exams"));
  assert.ok(searchNavigation("school").some(item=>item.id==="classrooms") === false);
  assert.equal(searchNavigation("something-never-matching").length,0);
  assert.equal(searchNavigation("").length,navigationForRole("student","sat").flatMap(g=>g.items).length);
});
