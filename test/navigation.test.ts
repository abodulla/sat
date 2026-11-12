import test from "node:test";
import assert from "node:assert/strict";
import { NAVIGATION_GROUPS, NAVIGATION_ITEMS, PAGE_LABELS, searchNavigation } from "../features/studio/navigation.ts";

test("navigation has unique routes, grouped labels and destination titles",()=>{
  const ids=NAVIGATION_ITEMS.map(item=>item.id);
  assert.equal(new Set(ids).size,ids.length);
  assert.ok(NAVIGATION_GROUPS.every(group=>group.label&&group.items.length>0));
  assert.ok(NAVIGATION_ITEMS.every(item=>PAGE_LABELS[item.id]&&item.label&&item.icon));
});

test("primary navigation focuses on three exams; older learning tools stay available",()=>{
  const primary=NAVIGATION_GROUPS.filter(group=>group.label!=="MORE TOOLS")
    .flatMap(group=>group.items.map(item=>item.id));
  assert.deepEqual(primary,[
    "dashboard","classrooms","settings","exams","est-i","act","practice","agent",
  ]);
  const optional=NAVIGATION_GROUPS.find(group=>group.label==="MORE TOOLS")!;
  assert.ok(["daily","mistakes","insights","history","plan"].every(id=>
    optional.items.some(item=>item.id===id)));
});
test("command palette filters labels and aliases predictably",()=>{
  assert.ok(searchNavigation("math").some(item=>item.id==="calculator"));
  assert.ok(searchNavigation("grammar").some(item=>item.id==="concepts"));
  assert.ok(searchNavigation("EXAMS").some(item=>item.id==="exams"));
  assert.ok(searchNavigation("school").some(item=>item.id==="classrooms") === false);
  assert.equal(searchNavigation("something-never-matching").length,0);
  assert.equal(searchNavigation("").length,NAVIGATION_ITEMS.length);
});
