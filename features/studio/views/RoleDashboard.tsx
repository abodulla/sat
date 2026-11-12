"use client";
import { useEffect, useState } from "react";
import { Alert } from "@/components/atoms/Alert";
import { RoleDashboardHero } from "@/components/molecules/RoleDashboardHero";
import { RoleDashboardStat } from "@/components/molecules/RoleDashboardStat";
import { BookOpen, CheckCircle2, ClipboardList, Cloud, GraduationCap,
  RefreshCcw, ShieldCheck, UserRoundCog, Users } from "lucide-react";
import type { Page } from "@/features/studio/model";

type TeacherOverview={
  rooms:{id:string;name:string;students?:number;assignments?:number;pendingRequests?:number}[];
  questions:{status:string}[];
};
type AdminServices={
  services:{accountsConfigured:boolean;storageConnected:boolean;
    storageProvider:string;aiAgentConfigured:boolean};
  note:string;
};

/** A teacher sees their own classrooms and saved questions, never global student data. */
export function InstructorOverview({navigate}:{navigate:(page:Page)=>void}) {
  const [value,setValue]=useState<TeacherOverview|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    let live=true;
    const abort=new AbortController();
    setLoading(true);setError("");
    void Promise.all([
      fetch("/api/classrooms",{cache:"no-store",signal:abort.signal}),
      fetch("/api/question-bank",{cache:"no-store",signal:abort.signal}),
    ]).then(async([classrooms,bank])=>{
      if(!classrooms.ok||!bank.ok)throw Error("Instructor records could not be loaded.");
      const [c,q]=await Promise.all([classrooms.json(),bank.json()]) as [
        {classrooms?:TeacherOverview["rooms"]},
        {questions?:TeacherOverview["questions"]},
      ];
      if(!Array.isArray(c.classrooms)||!Array.isArray(q.questions))
        throw Error("Instructor data is temporarily unavailable.");
      return {rooms:c.classrooms,questions:q.questions};
    }).then(result=>{if(live)setValue(result);})
      .catch(err=>{if(live)setError(err instanceof Error?err.message:"Cannot load your teaching dashboard.");})
      .finally(()=>{if(live)setLoading(false);});
    return()=>{live=false;abort.abort();};
  },[revision]);

  const published=value?.questions.filter(item=>item.status==="published").length??0;
  const pending=value?.rooms.reduce((sum,room)=>sum+(room.pendingRequests??0),0)??0;
  const assignments=value?.rooms.reduce((sum,room)=>sum+(room.assignments??0),0)??0;
  return <div className="role-dashboard role-dashboard-instructor">
    <RoleDashboardHero eyebrow="INSTRUCTOR / SAT STUDIO"
      title="Your teaching command center"
      description="Plan lessons, organize classrooms and review your question bank. Everything shown here belongs to your instructor account.">
      <button type="button" className="btn primary" onClick={()=>navigate("classrooms")}>
        <GraduationCap size={17}/> Open classrooms
      </button>
      <button type="button" className="btn secondary" disabled={loading}
        onClick={()=>setRevision(x=>x+1)}>
        <RefreshCcw size={17}/> Refresh
      </button>
    </RoleDashboardHero>
    {error&&<Alert>{error}</Alert>}
    <div className="role-stat-grid">
      <RoleDashboardStat label="My classrooms" value={value?value.rooms.length:"—"}
        detail="Only the classrooms you own" icon={<Users size={20}/>}/>
      <RoleDashboardStat label="Published questions" value={value?published:"—"}
        detail="Questions ready for assignments" icon={<BookOpen size={20}/>}/>
      <RoleDashboardStat label="Pending approvals" value={value?pending:"—"}
        detail="Join requests awaiting your review" icon={<ClipboardList size={20}/>}/>
    </div>
    <div className="grid two-col">
      <section className="card">
        <div className="card-title">
          <h3>My classrooms</h3>
          <button className="btn ghost small" type="button" onClick={()=>navigate("classrooms")}>Manage classes</button>
        </div>
        {loading?<p className="muted" role="status">Loading your classrooms…</p>:
          value?.rooms.length? <div className="role-list">
            {value.rooms.slice(0,5).map(room=><div key={room.id} className="role-list-item">
              <div><strong>{room.name}</strong><p>{room.students??0} enrolled · {room.assignments??0} assignments · {room.pendingRequests??0} pending</p></div>
              <button type="button" className="btn ghost small"
                onClick={()=>navigate("classrooms")}>Open</button>
            </div>)}
          </div>:<p className="muted">No classrooms found. Create a class to begin teaching.</p>}
      </section>
      <section className="card">
        <div className="card-title"><h3>Teaching tools</h3><span className="tag">SAT</span></div>
        <p className="muted">{published} published questions · {value?.questions.length??0} saved questions · {assignments} classroom assignments.</p>
        <p className="muted" style={{marginTop:8}}>Create questions, publish quizzes, set assignments and review student submissions inside your classrooms.</p>
        <div className="role-actions">
          <button type="button" className="btn primary" onClick={()=>navigate("classrooms")}>
            <ClipboardList size={17}/> Assignments and quizzes
          </button>
          <button type="button" className="btn secondary" onClick={()=>navigate("classrooms")}>
            <BookOpen size={17}/> Question bank
          </button>
        </div>
        <p className="muted" style={{marginTop:18,fontSize:12}}>
          Counts update from your saved teacher records. Student grades are visible only inside authorized classrooms.
        </p>
      </section>
    </div>
  </div>;
}

/** The admin layout consumes live operational status, not fabricated platform metrics. */
export function AdminOverview({navigate}:{navigate:(page:Page)=>void}) {
  const [value,setValue]=useState<AdminServices|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    let live=true;
    const abort=new AbortController();
    setLoading(true);setError("");
    void fetch("/api/admin/overview",{cache:"no-store",signal:abort.signal})
      .then(async response=>{
        const result=await response.json() as AdminServices&{error?:string};
        if(!response.ok)throw Error(result.error??"Admin status unavailable.");
        return result;
      }).then(result=>{if(live)setValue(result);})
      .catch(err=>{if(live)setError(err instanceof Error?err.message:"Admin status unavailable.");})
      .finally(()=>{if(live)setLoading(false);});
    return()=>{live=false;abort.abort();};
  },[revision]);
  const status=(v:boolean|undefined)=>v===undefined?"—":v?"Ready":"Check needed";
  return <div className="role-dashboard role-dashboard-admin">
    <RoleDashboardHero eyebrow="ADMIN / SAT STUDIO"
      title="Platform control center"
      description="Manage registered users and approved staff, monitor essential services and maintain platform access.">
      <button className="btn primary" type="button" onClick={()=>navigate("admin-users")}>
        <UserRoundCog size={17}/> Manage accounts
      </button>
      <button className="btn secondary" type="button" disabled={loading}
        onClick={()=>setRevision(n=>n+1)}><RefreshCcw size={17}/> Recheck status</button>
    </RoleDashboardHero>
    {error&&<Alert>{error}</Alert>}
    <div className="role-stat-grid">
      <RoleDashboardStat label="Account service" value={status(value?.services.accountsConfigured)}
        detail="Cloud sign-in configuration" icon={<ShieldCheck size={20}/>}/>
      <RoleDashboardStat label="Cloud storage" value={status(value?.services.storageConnected)}
        detail="Live storage connection check" icon={<Cloud size={20}/>}/>
      <RoleDashboardStat label="AI provider" value={status(value?.services.aiAgentConfigured)}
        detail="Available provider credentials" icon={<CheckCircle2 size={20}/>}/>
    </div>
    <div className="grid two-col">
      <section className="card">
        <div className="card-title"><h3>Account administration</h3><span className="tag lime">ADMIN ONLY</span></div>
        <p className="muted">
          Find a registered user by exact email, change their profile,
          grant instructor privileges or authorize another administrator.
          Account updates are verified on the server.
        </p>
        <div className="role-actions">
          <button type="button" className="btn primary" onClick={()=>navigate("admin-users")}>
            <UserRoundCog size={17}/> Open user management
          </button>
        </div>
        <p className="muted" style={{marginTop:16,fontSize:12}}>
          Indexed accounts are browsable and profile/role edits have per-account activity history. Older accounts may need exact-email lookup.
        </p>
      </section>
      <section className="card">
        <div className="card-title"><h3>Platform health</h3><span className="tag">LIVE CHECK</span></div>
        {loading?<p role="status" className="muted">Checking configuration and cloud connectivity…</p>:
          value?<div className="role-list">
            <div className="role-list-item"><span>Storage provider</span><strong>{value.services.storageProvider}</strong></div>
            <div className="role-list-item"><span>Cloud accounts</span><strong>{status(value.services.accountsConfigured)}</strong></div>
            <div className="role-list-item"><span>Agent integration</span><strong>{status(value.services.aiAgentConfigured)}</strong></div>
          </div>:<p className="muted">Status unavailable. Recheck after the service is restored.</p>}
        {value&&<p className="muted" style={{fontSize:12,marginTop:14}}>{value.note}</p>}
      </section>
    </div>
  </div>;
}
