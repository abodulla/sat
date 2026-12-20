"use client";
import { useTabDraft } from "@/features/studio/useTabDraft";
import { useState,type FormEvent } from "react";
import { ClipboardCheck, Save, BookCheck } from "lucide-react";
import { request as api, ApiError } from "@/lib/client/api";
import { RUBRIC_CRITERIA,type RubricScores,confirmedTeacherRubricSave } from "@/lib/domain/teacher-rubric";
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
  const [editingRevision,setEditingRevision]=useState<string|null>(null);
  const [conflict,setConflict]=useState(false);
  const [saving,setSaving]=useState(false);
  const [needsRefresh,setNeedsRefresh]=useState(false);
  const teacher=room.role==="teacher";
  const submissions=room.submissions??[];
  const local=useTabDraft<Record<string,{scores:RubricScores;comment:string;revision:string|null}>>(teacher?"rubric:"+room.id:"");
  function store(id:string,value?:{scores:RubricScores;comment:string}){
    const entries=local.read()??{};
    if(!value)delete entries[id];else entries[id]={...value,revision:editingRevision};
    local.write(Object.keys(entries).length?entries:undefined);
  }
  function start(id:string,latest?:RoomDetail["submissions"][number]){
    const existing=(latest??submissions.find(item=>item.id===id))?.teacherRubric;
    if(latest)store(id);
    const prior=local.read()?.[id];
    const revision=existing?.revision??null;
    setScores(prior?.scores??(existing?{...existing.scores}:defaultScores()));
    setComment(prior?.comment??existing?.comment??"");
    setEditingRevision(prior?prior.revision:revision);
    setConflict(!!prior&&prior.revision!==revision);
    if(prior)onToast("Rubric draft recovered. Check before saving.");
    setNeedsRefresh(false);
    setEditing(id);
  }
  async function reloadLatest(){
    if(!editing||saving||!window.confirm(
      "Discard unsaved rubric scores and reload the latest assessment? Copy any comments you need first."
    ))return;
    setSaving(true);
    try{
      const response=await api<{room:RoomDetail}>(
        "/api/classrooms/"+encodeURIComponent(room.id));
      const latest=response.room.submissions.find(item=>item.id===editing);
      if(!latest)throw Error("This student submission is unavailable.");
      await onRefresh();
      start(latest.id,latest);
      onToast("Latest rubric loaded. Review the current scores before grading again.");
    }catch(error){onToast((error as Error).message,true);}
    finally{setSaving(false);}
  }
  function closeEditor(){
    setEditing(null);setEditingRevision(null);
    setConflict(false);setNeedsRefresh(false);
  }
  async function refreshSavedRubric(){
    if(saving)return;
    setSaving(true);
    try{
      await onRefresh();
      closeEditor();
      onToast("Saved instructor rubric is now up to date.");
    }catch{
      setNeedsRefresh(true);
      onToast("Rubric was saved, but the classroom view could not refresh. Retry the refresh.",true);
    }finally{setSaving(false);}
  }
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!teacher||!editing||saving||conflict||needsRefresh)return;
    setSaving(true);
    try{
      const response=await api<unknown>(
        `/api/classrooms/${encodeURIComponent(room.id)}/rubric`,"POST",{
        submissionId:editing,scores,comment,
        expectedRubricRevision:editingRevision,
      });
      const confirmation=confirmedTeacherRubricSave(response,editing,scores,comment);
      if(!confirmation)
        throw Error("The server did not confirm this rubric save. Reload the classroom before retrying.");
      store(editing);setEditingRevision(confirmation.revision);
      // A failed refresh must not disguise a successful instructor write.
      try{
        await onRefresh();
        closeEditor();
        onToast("Private rubric assessment saved.");
      }catch{
        setNeedsRefresh(true);
        onToast("Rubric was saved, but the classroom view could not refresh.",true);
      }
    }catch(error){
      if(error instanceof ApiError && (error.status===409||error.status===428))
        setConflict(true);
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
    {needsRefresh&&<div className="notice" role="status">
      Rubric was saved on the server, but the classroom view is out of date. Do not submit the same assessment again.
      <button type="button" className="btn secondary small"
        disabled={saving} onClick={()=>void refreshSavedRubric()}>
        Refresh saved rubric
      </button>
    </div>}
    <div className="classroom-rubric-items">
      {submissions.map(item=><article key={item.id} className="classroom-rubric-item">
        <div className="academy-row"><strong>{item.studentName}</strong>
          <span>{item.correct}/{item.total} objectively correct</span></div>
        <small className="muted">{room.assignments.find(a=>a.id===item.assignmentId)?.title??"Classroom activity"}</small>
        {item.teacherRubric&&<p>Current rubric: <strong>{item.teacherRubric.total}/16</strong> · {
          new Date(item.teacherRubric.gradedAt).toLocaleDateString("en-US")}</p>}
        {editing===item.id?<form className="classroom-rubric-form" onSubmit={event=>void save(event)}>
          {conflict&&<div className="notice" role="alert">
            Rubric grading changed in another tab or device. Your unsaved scores and comment are preserved, but cannot overwrite newer grades.
            <button className="btn secondary small" type="button"
              disabled={saving} onClick={()=>void reloadLatest()}>
              Discard draft and reload latest rubric
            </button>
          </div>}
          <div className="classroom-rubric-fields">
            {RUBRIC_CRITERIA.map(key=><label key={key} className="field">
              <span>{key[0].toUpperCase()+key.slice(1)} <small>({criterionHelp[key]})</small></span>
              <select required value={scores[key]} disabled={saving||needsRefresh}
                onChange={event=>{const next={...scores,[key]:Number(event.target.value)};setScores(next);store(item.id,{scores:next,comment})}}>
                {[0,1,2,3,4].map(score=><option key={score} value={score}>{score} / 4</option>)}
              </select>
            </label>)}
          </div>
          <label className="field"><span>Rubric comment (optional)</span>
            <textarea maxLength={600} rows={3} value={comment} disabled={saving||needsRefresh}
              onChange={event=>{setComment(event.target.value);store(item.id,{scores,comment:event.target.value})}}
              placeholder="Mention the evidence behind this assessment."/>
          </label>
          <p className="muted">Total: {RUBRIC_CRITERIA.reduce((n,key)=>n+scores[key],0)} / 16. Only this learner and their classroom instructor can view this assessment.</p>
          <div className="classroom-rubric-actions">
            <button className="btn primary small" type="submit" disabled={saving||conflict||needsRefresh}>
              <Save size={15}/>{saving?"Saving…":"Save rubric"}
            </button>
            <button className="btn ghost small" type="button" disabled={saving}
              onClick={()=>{store(item.id);closeEditor()}}>
              Cancel
            </button>
          </div>
        </form>:<button className="btn secondary small" type="button" disabled={saving}
          onClick={()=>start(item.id)}>{item.teacherRubric?"Edit rubric":"Grade with rubric"}</button>}
      </article>)}
    </div>
  </section>;
}
