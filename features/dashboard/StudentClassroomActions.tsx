"use client";
import {ArrowRight,BookOpen,Clock3,RefreshCcw} from "lucide-react";
import type {Page} from "@/features/studio/model";
import type {StudentClassroomTodo} from "@/lib/domain/classroom-todos";
import {useDashboardResource,dashboardJson} from "./hooks/useDashboardResource";
import {DashboardPanel} from "./components/DashboardPanel";

type ClassroomTasks={
  todos:StudentClassroomTodo[];
  openCount:number;closedCount:number;
  enrolledCount:number;pendingEnrollmentCount:number;
};
const loadClassroomTasks=(signal:AbortSignal)=>dashboardJson<ClassroomTasks>(
  "/api/dashboard/student-todos",signal);

/** Always reads the signed-in student's approved classrooms; never cached
 * between accounts or populated from static seed data.
 */
export function StudentClassroomActions({navigate,openClassroom}:{
  navigate:(page:Page)=>void;openClassroom:(roomId:string,assignmentId?:string)=>void;
}){
  const {data,loading,error,refresh}=useDashboardResource(loadClassroomTasks);
  return <DashboardPanel title="My classroom assignments"
    detail="From classrooms where your instructor approved your membership"
    action={<button type="button" className="btn ghost small" onClick={refresh}
      disabled={loading}><RefreshCcw size={15}/> Refresh</button>}>
    {loading?<p className="dash-empty" role="status">Checking your classroom assignments…</p>:
      error?<div role="alert" className="dash-warning">{error}</div>:
      !data?<p className="dash-empty">Classroom records are unavailable.</p>:
      <>
        <div className="dash-classroom-counts">
          <span><strong>{data.openCount}</strong> To complete</span>
          <span><strong>{data.enrolledCount}</strong> Joined classes</span>
          <span><strong>{data.pendingEnrollmentCount}</strong> Join requests pending</span>
        </div>
        {data.todos.length?<div className="dash-list">
          {data.todos.slice(0,5).map(todo=><div key={todo.roomId+":"+todo.id}
            className="dash-list__row">
            <div className="dash-list__avatar">{todo.status==="open"?<BookOpen size={19}/>:<Clock3 size={19}/>}</div>
            <div className="dash-list__main">
              <strong>{todo.title}</strong>
              <p>{todo.roomName} · {todo.kind} · {todo.count} questions</p>
              <p>{todo.dueAt?
                (todo.status==="closed"?"Past due: ":"Due: ")+new Date(todo.dueAt).toLocaleString():
                "No due date"}</p>
            </div>
            <button type="button" className="btn ghost small"
              onClick={()=>openClassroom(todo.roomId,todo.id)}>
              {todo.status==="open"?"Open assignment":"View classroom"} <ArrowRight size={15}/>
            </button>
          </div>)}
        </div>:<p className="dash-empty">
          {data.pendingEnrollmentCount ? "Your classroom join requests are under review."
            : data.enrolledCount ? "You’re caught up on classroom assignments."
              : "Join a SAT classroom to receive assignments."}
        </p>}
        <button type="button" className="btn secondary" onClick={()=>navigate("classrooms")}>
          View my classrooms <ArrowRight size={16}/>
        </button>
        {data.todos.length>5&&<p className="dash-subtext">Additional tasks are available inside their classrooms.</p>}
      </>}
  </DashboardPanel>;
}
