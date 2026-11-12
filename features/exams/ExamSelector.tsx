"use client";
import { ArrowRight, BookOpen, Calculator, GraduationCap } from "lucide-react";
import type { ExamWorkspace } from "@/features/studio/navigation";

const EXAMS:{id:ExamWorkspace;title:string;subtitle:string;description:string;status:string;sections:string[]}[]=[
  {id:"sat",title:"Digital SAT",subtitle:"SAT preparation",
    description:"Your SAT dashboard, 98-question timed practice exams, topic drills and learning tools.",
    status:"Full SAT-style practice",sections:["Reading & Writing","Math"]},
  {id:"est-i",title:"EST I",subtitle:"Egyptian Scholastic Test",
    description:"Independent Literacy and Math study, short timed sections and private progress.",
    status:"Short practice bank",sections:["Literacy","Math"]},
  {id:"act",title:"Enhanced ACT",subtitle:"ACT preparation",
    description:"Independent English, Math, Reading and optional Science practice and results.",
    status:"Short practice bank",sections:["English","Math","Reading","Optional Science"]},
];
export function ExamSelector({onSelect}:{onSelect:(exam:ExamWorkspace)=>void}) {
  return <div style={{display:"grid",gap:22}}>
    <section className="card feature-card">
      <div className="feature-icon"><GraduationCap size={27}/></div>
      <div><span className="tag lime">YOUR LEARNING PATH</span>
        <h2 style={{marginTop:8}}>Which exam are you preparing for?</h2>
        <p className="muted">Choose an independent workspace. Switch at any time without deleting saved scores, classrooms, or history.</p></div>
    </section>
    <div className="grid" style={{gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,260px),1fr))"}}>
      {EXAMS.map(exam=><section className="card" key={exam.id}
        style={{display:"flex",flexDirection:"column",gap:12}}>
        <div className="academy-row">{exam.id==="sat"?<BookOpen size={24}/>:<Calculator size={24}/>}
          <span className="tag">{exam.status}</span></div>
        <div><h2>{exam.title}</h2><p className="muted">{exam.subtitle}</p></div>
        <p>{exam.description}</p>
        <p className="muted" style={{fontSize:12}}>Sections: {exam.sections.join(" · ")}</p>
        <button className="btn primary" type="button" style={{marginTop:"auto"}}
          onClick={()=>onSelect(exam.id)}>Enter {exam.title} <ArrowRight size={17}/></button>
      </section>)}
    </div>
    <p className="muted" style={{fontSize:12}}>Independent educational preparation; not official test forms or calibrated scores. EST I and ACT currently have short original practice banks.</p>
  </div>;
}
