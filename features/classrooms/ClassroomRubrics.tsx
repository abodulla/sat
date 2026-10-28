"use client";
import { useState,type FormEvent } from "react";
import { ClipboardCheck, Save, BookCheck } from "lucide-react";
import { request as api } from "@/lib/client/api";
import { RUBRIC_CRITERIA,type RubricScores } from "@/lib/domain/teacher-rubric";
import type { RoomDetail } from "./types";

const criterionHelp={
  reasoning:"Shows a logical approach and explains decisions",
  accuracy:"Uses relevant concepts and checks the work",
  clarity:"Communicates steps and conclusions clearly",
  completion:"Addresses all required parts of the task",
};
const defaultScores=():RubricScores=>({reasoning:2,accuracy:2,clarity:2,completion:2});
export function ClassroomRubrics({room,onRefresh,onToast}:{
  room:RoomDetail;onRefresh:()=>Promise<unknown>;
  onToast:(message:string,error?:boolean)=>void;
}) {
  const [editing,setEditing]=useState<string|null>(null);
  const [scores,setScores]=useState<RubricScores>(defaultScores);
  const [comment,setComment]=useState("");
  const [saving,setSaving]=useState(false);
  const teacher=room.role==="teacher";
  const submissions=room.submissions??[];
  function start(id:string){
    const existing=submissions.find(item=>item.id===id)?.teacherRubric;
    setScores(existing?{...existing.scores}:defaultScores());
    setComment(existing?.comment??"");
    setEditing(id);
  }
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!teacher||!editing||saving)return;
    setSaving(true);
    try{
      await api(`/api/classrooms/${room.id}/rubric`,"POST",{
        submissionId:editing,scores,comment
      });
      await onRefresh();
      setEditing(null);
      onToast("Private rubric assessment saved.");
    }catch(error){
      onToast(error instanceof Error?error.message:"Could not save rubric assessment.",true);
    }finally{setSaving(false);}
  }
  if(!submissions.length)return null;
  if(!teacher)return <section className="card classroom-rubric" aria-label="Your instructor rubric results">
    <h3><BookCheck size={18}/> Your instructor rubric results</h3>
    <p className="muted">Your instructor may provide a separate skills assessment. It does not replace your automatically graded quiz score.</p>
    <div className="classroom-rubric-items">
      {submissions.map(item=><article key={item.id} className="classroom-rubric-item">
        <div className="academy-row"><strong>{
          room.assignments.find(a=>a.id===item.assignmentId)?.title??"Classroom activity"
        }</strong><span>{item.correct}/{item.total} objective answers correct</span></div>
        {item.teacherRubric?<>
          <div className="classroom-rubric-total"><ClipboardCheck size={15}/> Instructor rubric: {item.teacherRubric.total}/16</div>
          <div className="classroom-rubric-criteria">{RUBRIC_CRITERIA.map(key=>
            <span key={key}>{key[0].toUpperCase()+key.slice(1)}: {item.teacherRubric!.scores[key]}/4</span>
          )}</div>
          {item.teacherRubric.comment&&<p>{item.teacherRubric.comment}</p>}
        </>:<p className="muted">Your instructor has not posted a rubric for this activity.</p>}
      </article>)}
    </div>
  </section>;
  return <section className="card classroom-rubric" aria-labelledby="teacher-rubric-title">
    <div className="classroom-rubric-heading">
      <h3 id="teacher-rubric-title"><ClipboardCheck size={20}/> Structured rubric grading</h3>
      <span className="tag">INSTRUCTOR ONLY</span>
    </div>
    <p className="muted">Assess reasoning, accuracy, clarity and completion from 0–4 each. Rubric results are private and never overwrite objective quiz scores.</p>
    <div className="classroom-rubric-items">
      {submissions.map(item=><article key={item.id} className="classroom-rubric-item">
        <div className="academy-row"><strong>{item.studentName}</strong>
          <span>{item.correct}/{item.total} objectively correct</span></div>
        <small className="muted">{room.assignments.find(a=>a.id===item.assignmentId)?.title??"Classroom activity"}</small>
        {item.teacherRubric&&<p>Current rubric: <strong>{item.teacherRubric.total}/16</strong> · {
          new Date(item.teacherRubric.gradedAt).toLocaleDateString()}</p>}
        {editing===item.id?<form className="classroom-rubric-form" onSubmit={event=>void save(event)}>
          <div className="classroom-rubric-fields">
            {RUBRIC_CRITERIA.map(key=><label key={key} className="field">
              <span>{key[0].toUpperCase()+key.slice(1)} <small>({criterionHelp[key]})</small></span>
              <select required value={scores[key]} disabled={saving}
                onChange={event=>setScores(previous=>({...previous,[key]:Number(event.target.value)}))}>
                {[0,1,2,3,4].map(score=><option key={score} value={score}>{score} / 4</option>)}
              </select>
            </label>)}
          </div>
          <label className="field"><span>Rubric comment (optional)</span>
            <textarea maxLength={600} rows={3} value={comment} disabled={saving}
              onChange={event=>setComment(event.target.value)}
              placeholder="Mention the evidence behind this assessment."/>
          </label>
          <p className="muted">Total: {RUBRIC_CRITERIA.reduce((n,key)=>n+scores[key],0)} / 16. Only this learner and their classroom instructor can view this assessment.</p>
          <div className="classroom-rubric-actions">
            <button className="btn primary small" type="submit" disabled={saving}><Save size={15}/>{saving?"Saving…":"Save rubric"}</button>
            <button className="btn ghost small" type="button" disabled={saving} onClick={()=>setEditing(null)}>Cancel</button>
          </div>
        </form>:<button className="btn secondary small" type="button" disabled={saving}
          onClick={()=>start(item.id)}>{item.teacherRubric?"Edit rubric":"Grade with rubric"}</button>}
      </article>)}
    </div>
  </section>;
}
