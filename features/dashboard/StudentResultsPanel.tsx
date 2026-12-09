"use client";
import {ArrowRight,CheckCircle2,RefreshCcw,MessageSquareText} from "lucide-react";
import type {StudentResultSummary} from "@/lib/domain/student-results";
import {DashboardPanel} from "./components/DashboardPanel";
import {useDashboardResource,dashboardJson} from "./hooks/useDashboardResource";

type ResultsSummary={results:StudentResultSummary[];count:number;withFeedback:number};
const loadResults=(signal:AbortSignal)=>dashboardJson<ResultsSummary>(
  "/api/dashboard/student-results",signal);
export function StudentResultsPanel({openClassroom}:{
  openClassroom:(roomId:string,assignmentId?:string)=>void;
}){
  const {data,loading,error,refresh}=useDashboardResource(loadResults);
  return <DashboardPanel className="student-results-overview" title="My grades & teacher feedback"
    detail="Only your own submitted SAT classroom assessments"
    action={<button type="button" className="btn ghost small"
      onClick={refresh} disabled={loading}><RefreshCcw size={15}/> Refresh</button>}>
    {loading?<p className="dash-empty" role="status">Loading your graded assignments…</p>:
      error?<p className="dash-warning" role="alert">{error}</p>:
      !data||data.count===0?<div className="dash-empty"><strong>No submitted assignments yet.</strong>
        <p>After you complete a classroom quiz, your score and any teacher feedback will appear here.</p>
      </div>:<>
        <div className="dash-classroom-counts">
          <span><strong>{data.count}</strong> Graded submissions</span>
          <span><strong>{data.withFeedback}</strong> With teacher feedback</span>
        </div>
        <div className="dash-list">
          {data.results.slice(0,5).map(result=><div className="dash-list__row"
            key={result.roomId+":"+result.assignmentId}>
            <div className="dash-list__avatar"><CheckCircle2 size={18}/></div>
            <div className="dash-list__main">
              <strong>{result.title}</strong>
              <p>{result.roomName} · {result.kind} · {result.correct}/{result.total} correct</p>
              {result.teacherFeedback?<p><MessageSquareText size={13} style={{verticalAlign:"middle"}}/>
                {" "}{result.teacherFeedback}</p>:null}
              {result.rubric?<p>Teacher rubric: {result.rubric.total}/{result.rubric.maximum}
                {result.rubric.comment?" · "+result.rubric.comment:""}</p>:null}
            </div>
            <button type="button" className="btn ghost small"
              onClick={()=>openClassroom(result.roomId,result.assignmentId)}>
              Review <ArrowRight size={15}/>
            </button>
          </div>)}
        </div>
        {data.count>5&&<p className="dash-subtext">See the rest of your results inside your classrooms.</p>}
      </>}
  </DashboardPanel>;
}
