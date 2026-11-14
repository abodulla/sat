/** Build actionable student classroom reminders from ONLY approved, signed-in
 * learner's assignments and submissions. This has no answer keys, students
 * list, classroom invite code, or instructor-only content.
 */
export type TodoAssignment={
  id:string;title:string;kind:"assignment"|"quiz"|"exam";
  dueAt:string|null;count:number;
};
export type StudentTodoRoom={
  id:string;name:string;teacherName:string;
  assignments:readonly TodoAssignment[];
  submissions:readonly {assignmentId:string}[];
};
export type StudentClassroomTodo={
  id:string;roomId:string;roomName:string;teacherName:string;
  title:string;kind:TodoAssignment["kind"];dueAt:string|null;
  count:number;status:"open"|"closed";
};
export function buildStudentClassroomTodos(
  rooms:readonly StudentTodoRoom[],now:string,
):{todos:StudentClassroomTodo[];openCount:number;closedCount:number}{
  const timestamp=Date.parse(now);
  if(!Number.isFinite(timestamp))throw new TypeError("Invalid current time.");
  const todos=rooms.flatMap(room=>{
    const completed=new Set(room.submissions.map(item=>item.assignmentId));
    return room.assignments.filter(assignment=>!completed.has(assignment.id)).map(assignment=>{
      const deadline=assignment.dueAt===null?null:Date.parse(assignment.dueAt);
      const closed=deadline!==null&&Number.isFinite(deadline)&&deadline<timestamp;
      return {
        id:assignment.id,roomId:room.id,roomName:room.name,
        teacherName:room.teacherName,title:assignment.title,
        kind:assignment.kind,dueAt:assignment.dueAt,
        count:assignment.count,status:closed?"closed" as const:"open" as const,
      };
    });
  });
  todos.sort((a,b)=>{
    if(a.status!==b.status)return a.status==="open"?-1:1;
    const deadlineA=a.dueAt?Date.parse(a.dueAt):Number.POSITIVE_INFINITY;
    const deadlineB=b.dueAt?Date.parse(b.dueAt):Number.POSITIVE_INFINITY;
    return (Number.isFinite(deadlineA)?deadlineA:Number.POSITIVE_INFINITY)-
      (Number.isFinite(deadlineB)?deadlineB:Number.POSITIVE_INFINITY) ||
      a.roomName.localeCompare(b.roomName) || a.title.localeCompare(b.title);
  });
  return {todos,openCount:todos.filter(item=>item.status==="open").length,
    closedCount:todos.filter(item=>item.status==="closed").length};
}
