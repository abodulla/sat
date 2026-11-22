"use client";
import {ArrowRight,ArrowUpRight,BookOpen,CalendarDays,ChartNoAxesCombined,ClipboardCheck,GraduationCap,MessageSquareText,RefreshCcw,Users} from "lucide-react";
import {DashboardHeader} from "./components/DashboardHeader";
import {DashboardStat} from "./components/DashboardStat";
import {DashboardPanel} from "./components/DashboardPanel";

import {useDashboardResource,dashboardJson} from "./hooks/useDashboardResource";
import type {Page} from "@/features/studio/model";
import type {ClassroomSection} from "@/features/classrooms/types";

type ClassroomSummary={id:string;name:string;students:number;assignments:number;pendingRequests:number};
type BankQuestion={id:string;status:string;exam:string};
type FeedbackRoom={id:string;name:string;submissions:number;awaitingFeedback:number};
type FeedbackSummary={rooms:FeedbackRoom[];awaitingFeedback:number;submittedTotal:number};
type InstructorData={rooms:ClassroomSummary[];questions:BankQuestion[];feedback:FeedbackSummary};
async function loadInstructorData(signal:AbortSignal):Promise<InstructorData>{
  const [classrooms,bank,feedback]=await Promise.all([
    dashboardJson<{classrooms:ClassroomSummary[]}>("/api/classrooms",signal),
    dashboardJson<{questions:BankQuestion[]}>("/api/question-bank",signal),
    dashboardJson<FeedbackSummary>("/api/dashboard/instructor-review",signal),
  ]);
  if(!Array.isArray(classrooms.classrooms)||!Array.isArray(bank.questions))
    throw new Error("Teaching records are not available.");
  return {rooms:classrooms.classrooms,questions:bank.questions.filter(q=>q.exam==="sat"),feedback};
}
export function InstructorDashboard({navigate,openClassroom}:{
  navigate:(page:Page)=>void;
  openClassroom:(roomId:string,assignmentId?:string,section?:ClassroomSection)=>void;
}){
  const {data,error,loading,refresh}=useDashboardResource(loadInstructorData);
  const rooms=data?.rooms??[];
  const studentCount=rooms.reduce((n,r)=>n+(r.students??0),0);
  const pending=rooms.reduce((n,r)=>n+(r.pendingRequests??0),0);
  const assignments=rooms.reduce((n,r)=>n+(r.assignments??0),0);
  const published=(data?.questions??[]).filter(q=>q.status==="published").length;
  const feedback=data?.feedback;
  const followUps=rooms.filter(room=>(room.pendingRequests??0)>0||(room.assignments??0)===0)
    .sort((a,b)=>(b.pendingRequests??0)-(a.pendingRequests??0));
  return <div className="dash-page dash-page--instructor">
    <DashboardHeader tone="instructor" eyebrow="INSTRUCTOR / SAT STUDIO"
      title="A better way to lead your classroom."
      description="Your own teaching space—manage SAT classes, questions, assessments and learning progress without seeing anyone else's private workspace."
      actions={<>
        <button type="button" className="btn primary" onClick={()=>navigate("classrooms")}>
          <GraduationCap size={17}/> Manage classrooms <ArrowRight size={16}/>
        </button>
        <button type="button" className="btn ghost" onClick={()=>navigate("instructor-analytics")}>
          <ChartNoAxesCombined size={16}/> Class analytics
        </button>
        <button type="button" className="btn ghost" disabled={loading} onClick={refresh}>
          <RefreshCcw size={16}/> Refresh
        </button>
      </>}
      aside={<div className="dash-feature-kpi">
        <span>JOIN REQUESTS</span>
        <strong>{data?pending:"—"}</strong>
        <p>{pending>0?"Students waiting for your decision":"Keep your classes moving"}</p>
        <button type="button" onClick={()=>navigate("classrooms")}>Review members <ArrowRight size={15}/></button>
      </div>}/>
    {error&&<div role="alert" className="dash-warning">{error}</div>}
    <div className="dash-stats">
      <DashboardStat tone="blue" icon={<GraduationCap size={21}/>} label="My classrooms" value={data?rooms.length:"—"} detail="Classes owned by your account"/>
      <DashboardStat tone="violet" icon={<Users size={20}/>} label="Student enrollments" value={data?studentCount:"—"} detail="Across your own classrooms (may overlap)"/>
      <DashboardStat tone="amber" icon={<ClipboardCheck size={20}/>} label="Published activities" value={data?assignments:"—"} detail="Your classroom assignments"/>
      <DashboardStat tone="lime" icon={<BookOpen size={20}/>} label="Question bank" value={data?published:"—"} detail={data?`${data.questions.length} questions saved`:"Loading your bank"}/>
    </div>
    <div className="dash-grid dash-grid--wide">
      <DashboardPanel title="Your classrooms" detail="Live SAT classes and membership status"
        action={<button className="btn ghost small" type="button" onClick={()=>navigate("classrooms")}>View all <ArrowRight size={15}/></button>}>
        {loading?<p role="status" className="dash-empty">Loading your classrooms…</p>:
          rooms.length===0?<div className="dash-empty"><h3>Make your first class</h3><p>Invite students and manage their SAT assignments in one place.</p>
            <button type="button" className="btn primary" onClick={()=>navigate("classrooms")}>Create classroom</button>
          </div>:<div className="dash-list">{rooms.slice(0,6).map(room=><div className="dash-list__row" key={room.id}>
            <div className="dash-list__avatar"><GraduationCap size={19}/></div>
            <div className="dash-list__main"><strong>{room.name}</strong><p>{room.students??0} students · {room.assignments??0} assignments</p></div>
            {(room.pendingRequests??0)>0&&<span className="dash-tag dash-tag--alert">{room.pendingRequests} pending</span>}
            <button type="button" className="dash-icon-link" onClick={()=>openClassroom(room.id)} aria-label={`Manage ${room.name}`}><ArrowRight size={18}/></button>
          </div>)}</div>}
      </DashboardPanel>
      <DashboardPanel title="Teaching control center" detail="Open a real workspace to complete your next teaching task">
        <div className="hybrid-instructor-action-grid">
          <button type="button" className="hybrid-instructor-action"
            onClick={()=>navigate("classrooms")}>
            <span className="hybrid-instructor-action__icon"><GraduationCap size={19}/></span>
            <strong>Manage classrooms</strong>
            <p>Create SAT classes, share join codes and open your private materials.</p>
            <span>{data?`${rooms.length} teaching groups`:"View classrooms"} <ArrowUpRight size={15}/></span>
          </button>
          <button type="button" className="hybrid-instructor-action"
            onClick={()=>{const target=rooms.find(room=>(room.pendingRequests??0)>0);
              if(target)openClassroom(target.id,undefined,"enrollment");
              else navigate("instructor-students");}}>
            <span className="hybrid-instructor-action__icon"><Users size={19}/></span>
            <strong>Student enrollment</strong>
            <p>Review requests and approve who can enter your classrooms.</p>
            <span>{data?`${pending} awaiting approval`:"Open enrollments"} <ArrowUpRight size={15}/></span>
          </button>
          <button type="button" className="hybrid-instructor-action"
            onClick={()=>navigate("instructor-assignments")}>
            <span className="hybrid-instructor-action__icon"><ClipboardCheck size={19}/></span>
            <strong>Assignments & quizzes</strong>
            <p>Publish SAT practice and inspect submission status.</p>
            <span>{data?`${assignments} published activities`:"Open assignments"} <ArrowUpRight size={15}/></span>
          </button>
          <button type="button" className="hybrid-instructor-action"
            onClick={()=>{const target=feedback?.rooms.find(room=>room.awaitingFeedback>0);
              if(target)openClassroom(target.id,undefined,"gradebook");
              else navigate("instructor-gradebook");}}>
            <span className="hybrid-instructor-action__icon"><MessageSquareText size={19}/></span>
            <strong>Gradebook & feedback</strong>
            <p>Review private learner results and share useful feedback.</p>
            <span>{feedback?`${feedback.awaitingFeedback} to review`:"Open gradebook"} <ArrowUpRight size={15}/></span>
          </button>
          <button type="button" className="hybrid-instructor-action"
            onClick={()=>navigate("instructor-question-bank")}>
            <span className="hybrid-instructor-action__icon"><BookOpen size={19}/></span>
            <strong>Question bank</strong>
            <p>Build and reuse your original Reading & Writing and Math items.</p>
            <span>{data?`${published} published questions`:"Open question bank"} <ArrowUpRight size={15}/></span>
          </button>
          <button type="button" className="hybrid-instructor-action"
            onClick={()=>navigate("instructor-calendar")}>
            <span className="hybrid-instructor-action__icon"><CalendarDays size={19}/></span>
            <strong>Sessions & calendar</strong>
            <p>Keep lessons, class events and deadlines together.</p>
            <span>Open calendar <ArrowUpRight size={15}/></span>
          </button>
        </div>
        <p className="dash-subtext">Student records and grading permissions remain restricted to the owning instructor.</p>
      </DashboardPanel>
    </div>
    <DashboardPanel title="Classroom follow-ups"
      detail="Real next steps from your classrooms — approval requests and classes without assignments"
      action={<button type="button" className="btn ghost small" onClick={refresh} disabled={loading}>
        <RefreshCcw size={15}/> Refresh</button>}>
      {loading?<p className="dash-empty" role="status">Checking classroom action items…</p>:
        followUps.length?<div className="dash-list">
          {followUps.slice(0,6).map(room=><div className="dash-list__row" key={room.id}>
            <div className="dash-list__avatar"><GraduationCap size={19}/></div>
            <div className="dash-list__main">
              <strong>{room.name}</strong>
              <p>{(room.pendingRequests??0)>0?
                `${room.pendingRequests} student join request(s) need a decision`:
                "No assignments published yet — create a SAT quiz or task"}</p>
            </div>
            <button type="button" className="btn secondary small"
              onClick={()=>openClassroom(room.id)}>Manage <ArrowRight size={15}/></button>
          </div>)}
        </div>:<p className="dash-empty">
          {rooms.length?"No pending membership requests or empty lesson plans.":
            "Create your first classroom to start teaching."}
        </p>}
    </DashboardPanel>
    <DashboardPanel title="Submissions awaiting feedback"
      detail="Auto-graded student submissions without an instructor comment or rubric"
      action={<button type="button" className="btn ghost small" onClick={()=>navigate("classrooms")}>
        Open gradebooks <ArrowRight size={15}/></button>}>
      {loading?<p className="dash-empty" role="status">Checking submitted work…</p>:
        feedback?.awaitingFeedback?<div className="dash-list">
          {feedback.rooms.filter(room=>room.awaitingFeedback>0).map(room=><div className="dash-list__row" key={room.id}>
            <div className="dash-list__avatar"><ClipboardCheck size={18}/></div>
            <div className="dash-list__main"><strong>{room.name}</strong>
              <p>{room.awaitingFeedback} of {room.submissions} submissions have no teacher feedback</p></div>
            <button type="button" className="btn secondary small" onClick={()=>openClassroom(room.id,undefined,"gradebook")}>
              Review class
            </button>
          </div>)}
        </div>:<p className="dash-empty">
          {feedback?.submittedTotal?"Every submission has received feedback or a rubric.":
          "No student submissions to review yet."}
        </p>}
      <p className="dash-subtext">Automatic objective grading remains available immediately.
        Teacher feedback is optional and applies only to your own classrooms.</p>
    </DashboardPanel>
  </div>;
}
