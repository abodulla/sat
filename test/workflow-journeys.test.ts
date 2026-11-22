import test from "node:test";
import assert from "node:assert/strict";
import {
  ADMIN_JOURNEYS, INSTRUCTOR_JOURNEYS, STUDENT_JOURNEYS,
  workflowActivity, workflowLocation, workflowsForRole,
} from "../features/workflows/workflow-journeys.ts";
import { navigationForRole } from "../features/studio/navigation.ts";
import { emptyData } from "../lib/domain/workspace.ts";

const roles=["student","instructor","admin"] as const;
test("every authorized workflow destination maps to an actual page for that role",()=>{
  for(const role of roles) {
    const allowed=new Set(navigationForRole(role).flatMap(group=>group.items.map(item=>item.id)));
    // The custom student dashboard is the hub rather than a journey step.
    if(role==="student"){allowed.delete("dashboard");allowed.add("add-test");}
    const workflows=workflowsForRole(role);
    const pages=workflows.flatMap(j=>j.steps.map(s=>s.page));
    assert.equal(new Set(pages).size,pages.length,role+" journey contains duplicate pages");
    for(const page of pages)assert.ok(allowed.has(page),role+" journey points outside authorized navigation: "+page);
    for(const page of allowed)assert.ok(workflowLocation(role,page),role+" journey missing real page: "+page);
  }
});
test("role workflows never display other roles' administrative routes",()=>{
  const student=STUDENT_JOURNEYS.flatMap(j=>j.steps.map(s=>s.page));
  const instructor=INSTRUCTOR_JOURNEYS.flatMap(j=>j.steps.map(s=>s.page));
  const admin=ADMIN_JOURNEYS.flatMap(j=>j.steps.map(s=>s.page));
  assert.ok(!student.includes("admin-users"));
  assert.ok(!student.includes("dashboard"));
  assert.deepEqual(instructor,["dashboard","classrooms","settings"]);
  assert.deepEqual(admin,["dashboard","admin-users","settings"]);
  assert.equal(workflowLocation("student","admin-users"),null);
  assert.equal(workflowLocation("instructor","practice"),null);
});
test("workflow step links are ordered consistently and do not imply task completion",()=>{
  const location=workflowLocation("student","mistakes");
  assert.equal(location?.journey.id,"learning");
  assert.equal(location?.previous?.page,"practice");
  assert.equal(location?.current.page,"mistakes");
  assert.equal(location?.next?.page,"concepts");
  assert.equal(workflowLocation("student","settings")?.next,null);
});
test("workflow activity reflects recorded data, including empty states",()=>{
  const data=emptyData();
  assert.equal(workflowActivity("practice",data,"student"),"0 saved practice sessions");
  assert.equal(workflowActivity("calendar",data,"student"),"0 scheduled tasks");
  assert.equal(workflowActivity("history",data,"student"),"0 recorded test scores");
  assert.equal(workflowActivity("practice",data,"instructor"),null);
  data.tasks=[{id:"a",title:"Math",category:"Math",done:false,createdAt:"2026-11-01",scheduledFor:"2026-11-05"}];
  assert.equal(workflowActivity("calendar",data,"student"),"1 scheduled tasks");
  assert.equal(workflowActivity("plan",data,"student"),"1 open study tasks");
});
