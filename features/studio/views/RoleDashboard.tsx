"use client";
import { useEffect,useState } from "react";
import { Alert } from "@/components/atoms/Alert";
import { BookOpenCheck,BrainCircuit,ClipboardList,GraduationCap,RefreshCcw,ShieldCheck } from "lucide-react";
import type { Page } from "@/features/studio/model";
import { AdminUsersPanel } from "@/features/admin/AdminUsersPanel";

type TeacherOverview={rooms:{id:string;name:string}[];questions:{status:string}[]};
type AdminOverview={
  services:{
    accountsConfigured:boolean;storageConnected:boolean;
    storageProvider:string;aiAgentConfigured:boolean;
  };
  permissions:{administrator:string;instructor:string;student:string};
  note:string;
};
const overviewStyle={display:"grid",gap:18} as const;

export function InstructorOverview({navigate}:{navigate:(page:Page)=>void}){
  const [value,setValue]=useState<TeacherOverview|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    let active=true;const controller=new AbortController();
    setLoading(true);setError("");
    void Promise.all([
      fetch("/api/classrooms",{cache:"no-store",signal:controller.signal}),
      fetch("/api/question-bank",{cache:"no-store",signal:controller.signal}),
    ]).then(async ([classes,bank])=>{
      if(!classes.ok||!bank.ok)throw Error("Your instructor workspace could not be loaded.");
      const [c,q]=await Promise.all([classes.json(),bank.json()]) as [
        {classrooms:{id:string;name:string}[]},
        {questions:{status:string}[]},
      ];
      return {rooms:c.classrooms??[],questions:q.questions??[]};
    }).then(result=>{if(active)setValue(result);}).catch(err=>{
      if(active)setError(err instanceof Error?err.message:"Could not load workspace.");
    }).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;controller.abort();};
  },[revision]);
  return <div style={overviewStyle}>
    <section className="card feature-card">
      <div className="feature-icon"><GraduationCap size={28}/></div>
      <div><span className="tag lime">INSTRUCTOR WORKSPACE</span>
        <h3 style={{marginTop:9}}>Teach, assign, and review</h3>
        <p>Manage your own classrooms and question bank. Student submissions remain limited to your enrolled classes.</p>
      </div>
    </section>
    {error&&<Alert>{error}</Alert>}
    <section className="card">
      <div className="card-title"><h3>Instructor activity</h3>
        <button type="button" className="btn ghost small" onClick={()=>setRevision(r=>r+1)} disabled={loading}>
          <RefreshCcw size={15}/> Refresh</button></div>
      {loading?<p className="muted">Checking your own classrooms and original questions…</p>:value&&
      <div className="grid two-col">
        <div className="range-visual"><div>
          <span className="muted">My classrooms</span>
          <strong style={{display:"block"}}>{value.rooms.length}</strong>
          <p className="muted">{value.rooms.length?"Ready for assignments and review":"Create your first classroom to start teaching."}</p>
        </div></div>
        <div className="range-visual"><div>
          <span className="muted">My published question bank</span>
          <strong style={{display:"block"}}>{value.questions.filter(q=>q.status==="published").length}</strong>
          <p className="muted">{value.questions.length} total saved question records</p>
        </div></div>
      </div>}
      <div className="practice-options">
        <button className="btn primary" onClick={()=>navigate("classrooms")}>
          <GraduationCap size={17}/> Manage classrooms</button>
        <button className="btn ghost" onClick={()=>navigate("est-i")}>
          <BookOpenCheck size={17}/> EST I workspace</button>
        <button className="btn ghost" onClick={()=>navigate("act")}>
          <BookOpenCheck size={17}/> ACT workspace</button>
        <button className="btn ghost" onClick={()=>navigate("agent")}>
          <BrainCircuit size={17}/> AI study tools</button>
      </div>
      <p className="muted">Only your own classrooms and question-bank records are loaded. Instructor privileges are checked by each API endpoint.</p>
    </section>
    <section className="card">
      <h3><ClipboardList size={18}/> Classroom next steps</h3>
      <p className="muted">Use Classrooms to create a course, approve join requests, publish quizzes, and review submissions. Question Bank is available within the instructor classroom tools.</p>
    </section>
  </div>;
}

export function AdminOverview(){
  const [value,setValue]=useState<AdminOverview|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    let active=true;const controller=new AbortController();
    setLoading(true);setError("");
    void fetch("/api/admin/overview",{cache:"no-store",signal:controller.signal})
    .then(async response=>{
      const data=await response.json() as AdminOverview&{error?:string};
      if(!response.ok)throw Error(data.error||"Admin access unavailable.");
      return data;
    }).then(data=>{if(active)setValue(data);}).catch(err=>{
      if(active)setError(err instanceof Error?err.message:"Admin access unavailable.");
    }).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;controller.abort();};
  },[revision]);
  return <div style={overviewStyle}>
    <section className="card feature-card">
      <div className="feature-icon"><ShieldCheck size={28}/></div>
      <div><span className="tag lime">ADMINISTRATION</span>
        <h3 style={{marginTop:9}}>Platform operations</h3>
        <p>Only server-authorized administrators can manage accounts and staff permissions.</p>
      </div>
    </section>
    <section className="card">
      <div className="card-title"><h3>Service readiness</h3>
        <button className="btn ghost small" type="button" disabled={loading} onClick={()=>setRevision(n=>n+1)}>
          <RefreshCcw size={15}/> Recheck</button></div>
      {loading&&<p className="muted">Checking server permissions and services…</p>}
      {error&&<Alert>{error}</Alert>}
      {value&&<div className="grid two-col">
        {([
          ["Cloud accounts",value.services.accountsConfigured],
          ["Cloud storage",value.services.storageConnected],
          ["AI agent credentials",value.services.aiAgentConfigured],
        ] as const).map(([name,connected])=><div className="range-visual" key={name}>
          <div><strong style={{fontSize:16,display:"block"}}>{name}</strong>
            <p className="muted">{connected?"Configured":"Needs configuration or verification"}</p>
          </div><span className={connected?"tag lime":"tag"}>{connected?"READY":"CHECK"}</span>
        </div>)}
        <div className="range-visual">
          <div><strong style={{fontSize:16,display:"block"}}>Storage provider</strong>
            <p className="muted">{value.services.storageProvider}</p></div>
        </div>
      </div>}
      {value&&<p className="muted">{value.note}</p>}
    </section>
    <AdminUsersPanel/>
    <section className="card">
      <h3>Role boundaries</h3>
      <p className="muted">Administrators: platform health and configuration. Instructors: only their own classroom content and submissions. Students: only their own learning records and approved activities.</p>
      <p className="muted">Administrator-controlled account lookup and role assignments are available above. A complete directory, audit logs and bulk moderation are not yet implemented.</p>
    </section>
  </div>;
}