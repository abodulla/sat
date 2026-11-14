import test from "node:test";
import assert from "node:assert/strict";
import {buildStudentClassroomTodos,type StudentTodoRoom} from "../lib/domain/classroom-todos.ts";
const room:StudentTodoRoom={
  id:"room-own",name:"Algebra group",teacherName:"Instructor",
  assignments:[
    {id:"late",title:"Overdue",kind:"quiz",dueAt:"2026-11-10T10:00:00Z",count:5},
    {id:"done",title:"Submitted",kind:"quiz",dueAt:null,count:8},
    {id:"next",title:"Homework",kind:"assignment",dueAt:"2026-11-20T10:00:00Z",count:10},
    {id:"later",title:"Math review",kind:"exam",dueAt:null,count:12},
  ],submissions:[{assignmentId:"done"}],
};
test("student to-dos reflect ONLY unsubmitted assignments and show closed deadlines",()=>{
  const snapshot=buildStudentClassroomTodos([room],"2026-11-13T12:00:00Z");
  assert.deepEqual(snapshot.todos.map(item=>item.id),["next","later","late"]);
  assert.deepEqual(snapshot.todos.map(item=>item.status),["open","open","closed"]);
  assert.equal(snapshot.openCount,2);
  assert.equal(snapshot.closedCount,1);
  assert.equal(snapshot.todos[0].teacherName,"Instructor");
  assert.ok(!("correct" in snapshot.todos[0]));
  assert.ok(!("questions" in snapshot.todos[0]));
});
test("classroom action summaries handle no classes, equal deadlines and invalid time",()=>{
  assert.deepEqual(buildStudentClassroomTodos([],"2026-11-13T12:00:00Z"),
    {todos:[],openCount:0,closedCount:0});
  const exactlyDue={...room,assignments:[{...room.assignments[0],dueAt:"2026-11-13T12:00:00Z"}],submissions:[]};
  assert.equal(buildStudentClassroomTodos([exactlyDue],"2026-11-13T12:00:00Z").todos[0].status,"open");
  assert.throws(()=>buildStudentClassroomTodos([],"invalid"),/Invalid/);
});
