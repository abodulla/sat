"use client";
import { useState } from "react";
import { ArrowRight,BookOpenCheck,CheckCircle2,RotateCcw } from "lucide-react";
import {
  lessonsForExam,lessonForQuestion,type ExamLesson,
} from "@/lib/domain/exam-lessons";
import { EXTRA_LABELS,EXTRA_SECTIONS } from "@/lib/domain/extra-exam-metadata";
import type { ExtraExam,ExtraSection } from "@/lib/domain/extra-exam-practice";
import type { ExamStudySettings } from "@/lib/domain/exam-study";

export function ExamLessonsPanel({
  exam,study,busy,initialSection,initialSkill,onPractice,onToggle,
}:{
  exam:ExtraExam;study:ExamStudySettings;busy:boolean;
  initialSection?:ExtraSection;initialSkill?:string;
  onPractice:(section:ExtraSection)=>void;
  onToggle:(action:"lesson-complete"|"lesson-reset",lessonId:string)=>Promise<void>;
}) {
  const initial=initialSection && initialSkill
    ?lessonForQuestion(exam,initialSection,initialSkill):null;
  const [filter,setFilter]=useState<ExtraSection|"all">(initialSection??"all");
  const [selectedId,setSelectedId]=useState(initial?.id??lessonsForExam(exam,initialSection)[0]?.id??"");
  const [answer,setAnswer]=useState<0|1|null>(null);
  const available=lessonsForExam(exam,filter==="all"?undefined:filter);
  const current:ExamLesson|undefined=available.find(x=>x.id===selectedId)??available[0];
  const reviewed=lessonsForExam(exam).filter(x=>Boolean(study.lessons?.[x.id])).length;
  function choose(id:string) {
    setSelectedId(id);
    setAnswer(null);
  }
  function chooseFilter(value:ExtraSection|"all") {
    setFilter(value);
    setSelectedId(lessonsForExam(exam,value==="all"?undefined:value)[0]?.id??"");
    setAnswer(null);
  }
  const isReviewed=current?Boolean(study.lessons?.[current.id]):false;
  const answeredCorrectly=current&&answer!==null&&answer===current.check.correct;
  return <section className="card" aria-label={exam==="est-i"?"EST I lessons":"ACT lessons"} style={{display:"grid",gap:16}}>
    <div className="card-title">
      <div><h3><BookOpenCheck size={20}/> Skill lessons</h3>
        <p className="muted">Learn a rule, follow a worked example, check your understanding and practice it.</p></div>
      <span className="tag lime">{reviewed}/{lessonsForExam(exam).length} reviewed</span>
    </div>
    <p className="muted" style={{fontSize:12}}>Original short teaching notes—not official exam questions or AI explanations. Marking a lesson reviewed does not certify mastery.</p>
    <label className="form-field" style={{maxWidth:300}}>
      <span className="muted">Choose a section</span>
      <select value={filter}
        onChange={event=>chooseFilter(event.target.value as ExtraSection|"all")}>
        <option value="all">All exam sections</option>
        {EXTRA_SECTIONS[exam].map(section=>
          <option value={section} key={section}>{EXTRA_LABELS[section]}</option>)}
      </select>
    </label>
    <div className="grid" style={{gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,200px),1fr))",gap:9}}>
      {available.map(item=><button type="button" key={item.id}
        className={"filter-btn "+(current?.id===item.id?"selected":"")}
        aria-pressed={current?.id===item.id}
        onClick={()=>choose(item.id)}
        style={{textAlign:"left",display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}>
        <span><small style={{display:"block"}}>{EXTRA_LABELS[item.section]}</small>{item.title}</span>
        {study.lessons?.[item.id]?<CheckCircle2 size={16} aria-label="Reviewed"/>:null}
      </button>)}
    </div>
    {current&&<div className="range-visual" style={{display:"grid",gap:15}}>
      <div><span className="tag">{EXTRA_LABELS[current.section]} · {current.skill}</span>
        <h3 style={{marginTop:9}}>{current.title}</h3>
        <p>{current.principle}</p></div>
      <div><h4>Worked example</h4><p>{current.workedExample}</p></div>
      <div><h4>How to approach this skill</h4>
        <ol style={{paddingLeft:20,margin:"8px 0"}}>
          {current.steps.map((step,index)=><li key={index}>{step}</li>)}
        </ol></div>
      <div style={{display:"grid",gap:10}}>
        <h4>Quick understanding check</h4>
        <p>{current.check.prompt}</p>
        {current.check.choices.map((choice,index)=><button type="button"
          className={"option "+(answer===index?"selected":"")}
          key={index} aria-pressed={answer===index}
          onClick={()=>setAnswer(index as 0|1)}>
          <span className="option-letter">{String.fromCharCode(65+index)}</span>{choice}
        </button>)}
        {answer!==null&&<p className={answeredCorrectly?"muted":"notice"} role="status">
          {answeredCorrectly?"Correct. ":"Review the principle and try again. "}
          {current.check.feedback}
        </p>}
      </div>
      <div className="practice-options">
        <button type="button" className="btn primary"
          onClick={()=>onPractice(current.section)}>
          Practice {EXTRA_LABELS[current.section]} <ArrowRight size={16}/></button>
        <button type="button" className="btn ghost" disabled={busy||(!isReviewed&&!answeredCorrectly)}
          onClick={()=>void onToggle(isReviewed?"lesson-reset":"lesson-complete",current.id)}>
          {isReviewed?<RotateCcw size={15}/>:<CheckCircle2 size={15}/>}
          {isReviewed?"Mark as not reviewed":"Mark lesson reviewed"}
        </button>
      </div>
    </div>}
  </section>;
}
