import test from "node:test";
import assert from "node:assert/strict";
import { NAVIGATION_GROUPS, NAVIGATION_ITEMS, PAGE_LABELS, navigationForRole, searchNavigation, mayOpenPage } from "../features/studio/navigation.ts";

test("navigation has unique routes, grouped labels and destination titles",()=>{
  const ids=NAVIGATION_ITEMS.map(item=>item.id);
  assert.equal(new Set(ids).size,ids.length);
  assert.ok(NAVIGATION_GROUPS.every(group=>group.label&&group.items.length>0));
  assert.ok(NAVIGATION_ITEMS.every(item=>PAGE_LABELS[item.id]&&item.label&&item.icon));
});

test("independent role dashboards use SAT-only menus",()=>{
  const ids=(role:"student"|"instructor"|"admin")=>navigationForRole(role,"sat").flatMap(g=>g.items.map(i=>i.id));
  assert.ok(ids("student").includes("practice"));
  assert.ok(ids("student").includes("exams"));
  assert.ok(ids("student").includes("classrooms"));
  assert.ok(ids("student").includes("mistakes"));
  assert.ok(ids("student").includes("student-assignments"));
  assert.ok(ids("student").includes("add-test"));
  assert.ok(ids("student").includes("student-parent-access"));
  assert.equal(new Set(ids("student")).size,ids("student").length);
  assert.deepEqual(navigationForRole("student").map(group=>group.label),[
    "WORKSPACE","PRACTICE & EXAMS","LEARNING",
    "PLANNER & CLASSROOMS","RESULTS & ANALYTICS","TOOLS & ACCOUNT",
  ]);
  const studentGroups=navigationForRole("student");
  const groupFor=(id:string)=>studentGroups.find(group=>group.items.some(item=>item.id===id))?.label;
  assert.equal(groupFor("exams"),"PRACTICE & EXAMS");
  assert.equal(groupFor("mistakes"),"PRACTICE & EXAMS");
  assert.equal(groupFor("student-assignments"),"PLANNER & CLASSROOMS");
  assert.equal(groupFor("insights"),"RESULTS & ANALYTICS");
  assert.equal(groupFor("calculator"),"TOOLS & ACCOUNT");
  assert.ok(!ids("student").some(id=>["choose-exam","est-i","act","admin-users"].includes(id)));
  assert.deepEqual(ids("admin"),["dashboard","admin-users","admin-approvals","admin-activity","admin-security","settings"]);
  assert.deepEqual(ids("instructor"),[
    "dashboard","classrooms","instructor-students","instructor-assignments",
    "instructor-question-bank","instructor-gradebook","instructor-analytics",
    "instructor-calendar","instructor-centers","settings",
  ]);
  assert.deepEqual(navigationForRole("instructor").map(group=>group.label),[
    "WORKSPACE","TEACHING","INSIGHTS & SCHEDULING","PARTNERSHIPS","ACCOUNT",
  ]);
  const instructorGroupFor=(id:string)=>navigationForRole("instructor").find(group=>
    group.items.some(item=>item.id===id))?.label;
  assert.equal(instructorGroupFor("instructor-assignments"),"TEACHING");
  assert.equal(instructorGroupFor("instructor-gradebook"),"INSIGHTS & SCHEDULING");
  assert.ok(!ids("instructor").includes("practice"));
  assert.ok(!NAVIGATION_ITEMS.some(item=>item.label.includes("EST")||item.label.includes("ACT")));
});
test("parent and center navigation remains isolated and useful",()=>{
  const pages=(role:"parent"|"center")=>navigationForRole(role)
    .flatMap(group=>group.items.map(item=>item.id));
  assert.deepEqual(pages("parent"),["dashboard","parent-children","parent-progress","parent-calendar","settings"]);
  assert.deepEqual(pages("center"),["dashboard","center-instructors","center-classrooms",
    "center-performance","center-calendar","settings"]);
  for(const role of ["parent","center"] as const){
    assert.equal(mayOpenPage(role,"practice"),false);
    assert.equal(mayOpenPage(role,"admin-users"),false);
    assert.equal(mayOpenPage(role,"instructor-assignments"),false);
    assert.equal(mayOpenPage(role,"settings"),true);
  }
  assert.equal(mayOpenPage("student","student-parent-access"),true);
  assert.equal(mayOpenPage("instructor","instructor-centers"),true);
});
test("command palette filters labels and aliases predictably",()=>{
  assert.ok(searchNavigation("math").some(item=>item.id==="calculator"));
  assert.ok(searchNavigation("grammar").some(item=>item.id==="concepts"));
  assert.ok(searchNavigation("EXAMS").some(item=>item.id==="exams"));
  assert.ok(searchNavigation("school").some(item=>item.id==="classrooms") === false);
  assert.equal(searchNavigation("something-never-matching").length,0);
  assert.equal(searchNavigation("").length,navigationForRole("student","sat").flatMap(g=>g.items).length);
});

test("account roles cannot navigate to other roles' operation screens",()=>{
  const instructorPages=["instructor-students","instructor-assignments","instructor-question-bank",
    "instructor-gradebook","instructor-analytics","instructor-calendar"] as const;
  const adminPages=["admin-users","admin-approvals","admin-activity","admin-security"] as const;
  for(const page of instructorPages){
    assert.equal(mayOpenPage("instructor",page),true);
    assert.equal(mayOpenPage("admin",page),false);
    assert.equal(mayOpenPage("student",page),false);
  }
  for(const page of adminPages){
    assert.equal(mayOpenPage("admin",page),true);
    assert.equal(mayOpenPage("instructor",page),false);
    assert.equal(mayOpenPage("student",page),false);
  }
  assert.equal(mayOpenPage("student","student-assignments"),true);
  assert.equal(mayOpenPage("instructor","student-assignments"),false);
  assert.equal(mayOpenPage("admin","student-assignments"),false);
});
