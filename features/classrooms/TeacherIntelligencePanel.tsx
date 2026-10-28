"use client";
import { useMemo } from "react";
import { teacherIntelligence } from "@/lib/domain/teacher-intelligence";
import { classroomSupportSuggestions } from "@/lib/domain/classroom-support";
import type { RoomDetail } from "./types";

export function TeacherIntelligencePanel({room}: {room: RoomDetail}) {
  const insights = useMemo(()=>teacherIntelligence(room),[room]);
  const suggestions = useMemo(()=>classroomSupportSuggestions(insights.students),[insights.students]);
  if (room.role !== "teacher") return null;
  return <section className="card" aria-label="Teacher intelligence dashboard" style={{marginBottom:18}}>
    <div className="card-title">
      <h3>Teacher intelligence</h3>
      <span className="tag">CLASSROOM RESULTS ONLY</span>
    </div>
    <p className="muted">Highlights are based only on submitted activities in this classroom. Missing attempts are not treated as incorrect answers.</p>
    <div className="academy-metrics">
      <div><span className="muted">Enrolled learners</span><strong style={{display:"block",fontSize:24}}>{insights.enrolled}</strong></div>
      <div><span className="muted">Submissions</span><strong style={{display:"block",fontSize:24}}>{insights.totalSubmissions}</strong></div>
      <div><span className="muted">Check in with</span><strong style={{display:"block",fontSize:24}}>{insights.studentsNeedingSupport}</strong></div>
    </div>
    <h4>Skills to reteach</h4>
    {insights.topics.length ? <div className="academy-stack">
      {insights.topics.slice(0,6).map(t=><div key={t.section+t.category} className="academy-row">
        <span>{t.category} <small className="muted">({t.section === "rw" ? "Reading & Writing":"Math"})</small></span>
        <strong>{t.accuracy}% · {t.attempted} answers</strong>
      </div>)}
    </div> : <p className="muted">Topic patterns appear after at least three reviewed answers.</p>}
    <div className="hr"/>
    <h4>Suggested student support actions</h4>
    <p className="muted">Rule-based prompts from recorded classroom results only. They are not diagnoses or predictions. Review context before taking action.</p>
    {suggestions.length ? <div className="academy-stack" style={{marginTop:12}}>
      {suggestions.slice(0,12).map(item=><div key={item.studentId+":"+item.reason} className="academy-question">
        <div className="academy-row" style={{gap:10,flexWrap:"wrap"}}>
          <strong>{item.studentName}</strong>
          <span className="tag">{item.severity==="action"?"FOLLOW UP":item.severity==="observe"?"CHECK IN":"CELEBRATE"}</span>
        </div>
        <p style={{margin:"6px 0",fontSize:12}}>{item.reason}</p>
        <p className="muted" style={{fontSize:12,lineHeight:1.65}}>Next step: {item.nextStep}</p>
      </div>)}
    </div> : <p className="muted">No specific support prompts from the currently recorded results.</p>}
    <div className="hr"/>
    <h4>Student support overview</h4>
    {!insights.students.length ? <p className="muted">Approve students to begin tracking classroom learning.</p> :
      <div style={{overflowX:"auto"}}>
        <table style={{width:"100%",textAlign:"left",borderSpacing:"0 12px"}}>
          <thead><tr><th scope="col">Student</th><th scope="col">Submitted</th><th scope="col">Accuracy</th><th scope="col">Due work</th><th scope="col">Review focus</th></tr></thead>
          <tbody>{insights.students.map(s=><tr key={s.id}>
            <td><strong>{s.name}</strong></td>
            <td>{s.submitted}/{s.assigned}</td>
            <td>{s.accuracy === null ? "No answers yet" : s.accuracy+"%"}</td>
            <td>{s.overdue ? s.overdue+" overdue" : "None overdue"}</td>
            <td>{s.weakestSkill ?? (s.needsAttention ? "Check in" : "—")}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    <div className="hr"/>
    <h4>Assignment completion</h4>
    {insights.assignments.map(a=><div className="academy-topic" key={a.id}>
      <div className="academy-row">
        <span>{a.title}</span>
        <span>{a.submitted}/{a.enrolled} submitted · {a.averageAccuracy === null ? "No graded answers" : a.averageAccuracy+"% correct"}</span>
      </div>
      <div className="academy-progress"><span style={{width:a.completionPercent+"%"}}/></div>
    </div>)}
    {!insights.assignments.length && <p className="muted">Publish an assignment to track completion.</p>}
  </section>;
}
