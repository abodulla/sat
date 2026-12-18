"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useMemo } from "react";
import { teacherIntelligence } from "@/lib/domain/teacher-intelligence";
import { classroomSupportSuggestions } from "@/lib/domain/classroom-support";
import type { RoomDetail } from "./types";

export function TeacherIntelligencePanel({room}: {room: RoomDetail}) {
  const { t: ui } = useInterfaceLanguage();
  const insights = useMemo(()=>teacherIntelligence(room),[room]);
  const suggestions = useMemo(()=>classroomSupportSuggestions(insights.students),[insights.students]);
  if (room.role !== "teacher") return null;
  return <section className="card" aria-label={ui("Teacher intelligence dashboard")} style={{marginBottom:18}}>
    <div className="card-title">
      <h3>{ui("Teacher intelligence")}</h3>
      <span className="tag">{ui("CLASSROOM RESULTS ONLY")}</span>
    </div>
    <p className="muted">{ui("Highlights are based only on submitted activities in this classroom. Missing attempts are not treated as incorrect answers.")}</p>
    <div className="academy-metrics">
      <div><span className="muted">{ui("Enrolled learners")}</span><strong style={{display:"block",fontSize:24}}>{insights.enrolled}</strong></div>
      <div><span className="muted">{ui("Submissions")}</span><strong style={{display:"block",fontSize:24}}>{insights.totalSubmissions}</strong></div>
      <div><span className="muted">{ui("Check in with")}</span><strong style={{display:"block",fontSize:24}}>{insights.studentsNeedingSupport}</strong></div>
    </div>
    <h4>{ui("Skills to reteach")}</h4>
    {insights.topics.length ? <div className="academy-stack">
      {insights.topics.slice(0,6).map(t=><div key={t.section+t.category} className="academy-row">
        <span>{t.category} <small className="muted">({t.section === "rw" ? ui("Reading & Writing"):ui("Math")})</small></span>
        <strong>{t.accuracy}% · {t.attempted} {ui("answers")}</strong>
      </div>)}
    </div> : <p className="muted">{ui("Topic patterns appear after at least three reviewed answers.")}</p>}
    <div className="hr"/>
    <h4>{ui("Suggested student support actions")}</h4>
    <p className="muted">{ui("Rule-based prompts from recorded classroom results only. They are not diagnoses or predictions. Review context before taking action.")}</p>
    {suggestions.length ? <div className="academy-stack" style={{marginTop:12}}>
      {suggestions.slice(0,12).map(item=><div key={item.studentId+":"+item.reason} className="academy-question">
        <div className="academy-row" style={{gap:10,flexWrap:"wrap"}}>
          <strong>{item.studentName}</strong>
          <span className="tag">{item.severity==="action"?ui("FOLLOW UP"):item.severity==="observe"?ui("CHECK IN"):ui("CELEBRATE")}</span>
        </div>
        <p style={{margin:"6px 0",fontSize:12}}>{item.reason}</p>
        <p className="muted" style={{fontSize:12,lineHeight:1.65}}>{ui("Next step:")} {item.nextStep}</p>
      </div>)}
    </div> : <p className="muted">{ui("No specific support prompts from the currently recorded results.")}</p>}
    <div className="hr"/>
    <h4>{ui("Student support overview")}</h4>
    {!insights.students.length ? <p className="muted">{ui("Approve students to begin tracking classroom learning.")}</p> :
      <div style={{overflowX:"auto"}}>
        <table style={{width:"100%",textAlign:"left",borderSpacing:"0 12px"}}>
          <thead><tr><th scope="col">{ui("Student")}</th><th scope="col">{ui("Submitted")}</th><th scope="col">{ui("Accuracy")}</th><th scope="col">{ui("Due work")}</th><th scope="col">{ui("Review focus")}</th></tr></thead>
          <tbody>{insights.students.map(s=><tr key={s.id}>
            <td><strong>{s.name}</strong></td>
            <td>{s.submitted}/{s.assigned}</td>
            <td>{s.accuracy === null ? ui("No answers yet") : s.accuracy+"%"}</td>
            <td>{s.overdue ? s.overdue+" overdue" : ui("None overdue")}</td>
            <td>{s.weakestSkill ?? (s.needsAttention ? "Check in" : "—")}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    <div className="hr"/>
    <h4>{ui("Assignment completion")}</h4>
    {insights.assignments.map(a=><div className="academy-topic" key={a.id}>
      <div className="academy-row">
        <span>{a.title}</span>
        <span>{a.submitted}/{a.enrolled} {ui("submitted ·")} {a.averageAccuracy === null ? ui("No graded answers") : a.averageAccuracy+"% correct"}</span>
      </div>
      <div className="academy-progress"><span style={{width:a.completionPercent+"%"}}/></div>
    </div>)}
    {!insights.assignments.length && <p className="muted">{ui("Publish an assignment to track completion.")}</p>}
  </section>;
}
