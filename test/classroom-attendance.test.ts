import test from "node:test";
import assert from "node:assert/strict";
import {
  validateAttendanceInput,upsertAttendance,attendanceSummary,MAX_ATTENDANCE_MARKS,
  type AttendanceMark,
} from "../lib/domain/classroom-attendance.ts";

const student="d4b81461-f44c-4ae5-8f27-a09d731c9af7";
const second="c4b81461-f44c-4ae5-8f27-a09d731c9af7";
const now=new Date("2026-10-28T18:00:00Z");
function mark(studentId:string,date:string,status:AttendanceMark["status"]="present"):AttendanceMark{
  return {studentId,date,status,note:"",updatedAt:"2026-10-28T18:00:00Z"};
}
test("attendance requires a real date, approved-shaped student ID and known status",()=>{
  const valid={studentId:student,date:"2026-10-28",status:"present",note:"  On time  "};
  assert.deepEqual(validateAttendanceInput(valid,now),{...valid,note:"On time"});
  assert.throws(()=>validateAttendanceInput({...valid,studentId:"not-a-uuid"},now),/valid approved student/);
  assert.throws(()=>validateAttendanceInput({...valid,date:"2026-02-30"},now),/valid class date/);
  assert.throws(()=>validateAttendanceInput({...valid,date:"2035-12-01"},now),/two years/);
  assert.throws(()=>validateAttendanceInput({...valid,date:"2020-01-01"},now),/two years/);
  assert.throws(()=>validateAttendanceInput({...valid,status:"unknown"},now),/valid attendance status/);
  assert.throws(()=>validateAttendanceInput({...valid,note:"a".repeat(201)},now),/200 characters/);
  assert.throws(()=>validateAttendanceInput({...valid,status:"clear"},now),/Clear the note/);
  assert.equal(validateAttendanceInput({...valid,status:"clear",note:""},now).status,"clear");
});
test("attendances for different students/dates are preserved when a record is edited or cleared",()=>{
  const base=[mark(student,"2026-10-21"),mark(second,"2026-10-21")];
  const changed=upsertAttendance(base,mark(student,"2026-10-21","late"));
  assert.equal(changed.length,2);
  assert.equal(changed.find(x=>x.studentId===student)?.status,"late");
  assert.equal(changed.find(x=>x.studentId===second)?.status,"present");
  assert.equal(base[0].status,"present");
  const added=upsertAttendance(changed,mark(student,"2026-10-28","absent"));
  assert.equal(added.length,3);
  assert.equal(added[0].date,"2026-10-28");
  const cleared=upsertAttendance(added,{studentId:student,date:"2026-10-21",status:"clear"});
  assert.equal(cleared.length,2);
  assert.equal(cleared.find(x=>x.studentId===second)?.status,"present");
});
test("only recorded marks count, not unmarked class members",()=>{
  const marks=[mark(student,"2026-10-01"),mark(student,"2026-10-02","late"),
    mark(student,"2026-10-03","excused"),mark(second,"2026-10-04","absent")];
  assert.deepEqual(attendanceSummary(marks,student),{recorded:3,present:1,late:1,absent:0,excused:1});
  assert.deepEqual(attendanceSummary(marks,"missing"),{recorded:0,present:0,late:0,absent:0,excused:0});
});
test("attendance storage refuses uncontrolled growth",()=>{
  const filled=Array.from({length:MAX_ATTENDANCE_MARKS},(_,i)=>
    mark(student,new Date(Date.UTC(2020,0,1+i)).toISOString().slice(0,10)));
  assert.throws(()=>upsertAttendance(filled,mark(second,"2026-10-28")),/storage is full/);
  assert.equal(upsertAttendance(filled,mark(student,"2020-01-01","late")).length,MAX_ATTENDANCE_MARKS);
});
