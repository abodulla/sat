import test from "node:test";
import assert from "node:assert/strict";
import {
  instructorPriorities,
  type InstructorRoomSnapshot,
  type InstructorFeedbackRoom,
} from "../lib/domain/instructor-priorities.ts";

const rooms: InstructorRoomSnapshot[] = [
  {id:"a",name:"Reading A",students:12,assignments:2,pendingRequests:3,role:"teacher"},
  {id:"b",name:"Math B",students:9,assignments:0,pendingRequests:0,role:"teacher"},
  {id:"c",name:"Reading C",students:7,assignments:1,pendingRequests:1,role:"teacher"},
  {id:"other",name:"Not owned",students:9,assignments:0,pendingRequests:5,role:"student"},
];
const feedback: InstructorFeedbackRoom[] = [
  {id:"a",name:"Reading A",submissions:5,awaitingFeedback:2},
  {id:"c",name:"Reading C",submissions:3,awaitingFeedback:1},
  {id:"other",name:"Not owned",submissions:3,awaitingFeedback:3},
];

test("instructor action queue uses live counts and respects owner-only classrooms",()=>{
  const result = instructorPriorities(rooms,feedback);
  assert.deepEqual(result.map(item=>item.id),[
    "enrollment:a","enrollment:c","feedback:a","feedback:c","publish:b",
  ]);
  assert.equal(result[0].count,3);
  assert.equal(result[0].section,"enrollment");
  assert.equal(result[2].section,"gradebook");
  assert.equal(result[4].section,"activities");
  assert.ok(result.every(item=>item.roomId!=="other"));
});
test("instructor queue does not invent work or create phantom priorities",()=>{
  assert.deepEqual(instructorPriorities([],[]),[]);
  assert.deepEqual(instructorPriorities([
    {id:"a",name:"Active",students:1,assignments:1,pendingRequests:0,role:"teacher"},
  ],[]),[]);
  assert.equal(instructorPriorities(rooms,feedback,2).length,2);
  assert.deepEqual(instructorPriorities(rooms,feedback,0),[]);
});
test("instructor queue handles equal counts and no-feedback classrooms predictably",()=>{
  const result=instructorPriorities([
    {id:"z",name:"Z class",students:1,assignments:0,pendingRequests:1},
    {id:"a",name:"A class",students:1,assignments:1,pendingRequests:1},
  ],[]);
  assert.deepEqual(result.map(item=>item.id),["enrollment:a","enrollment:z","publish:z"]);
  assert.equal(result[0].title,"1 enrollment request");
});
