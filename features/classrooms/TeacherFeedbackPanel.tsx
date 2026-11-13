"use client";
import { useEffect, useState } from "react";
import type { RoomDetail } from "./types";
import { request, ApiError } from "@/lib/client/api";
export function TeacherFeedbackPanel({room,onRefresh,onToast,target}:{
 room:RoomDetail;
 onRefresh:()=>Promise<unknown>;
 onToast:(message:string,error?:boolean)=>void;
 target?:{id:string;version:number}|null;
}) {
 const [editing,setEditing]=useState<string|null>(null);
 const [draft,setDraft]=useState("");
 const [editingRevision,setEditingRevision]=useState<string|null>(null);
 const [conflict,setConflict]=useState(false);
 const [saving,setSaving]=useState(false);
 useEffect(()=>{
   if(!target||room.role!=="teacher")return;
   const submission=room.submissions.find(item=>item.id===target.id);
   if(!submission)return;
   setEditing(submission.id);
   setDraft(submission.teacherFeedback??"");
   setEditingRevision(submission.feedbackRevision??null);
   setConflict(false);
   const handle=requestAnimationFrame(()=>{
     document.getElementById("classroom-feedback-"+submission.id)
       ?.scrollIntoView({behavior:"smooth",block:"center"});
   });
   return()=>cancelAnimationFrame(handle);
 },[target?.id,target?.version,room.id]);
 if(room.role!=="teacher" || room.submissions.length===0)return null;
 const beginEdit=(submission:RoomDetail["submissions"][number])=>{
   setEditing(submission.id);
   setDraft(submission.teacherFeedback??"");
   setEditingRevision(submission.feedbackRevision??null);
   setConflict(false);
 };
 async function reloadLatest(){
   if(!editing||saving||!window.confirm(
     "Discard your unsaved feedback draft and reload the latest saved comment? Copy anything you need first."
   ))return;
   setSaving(true);
   try{
     const response=await request<{room:RoomDetail}>(
       "/api/classrooms/"+encodeURIComponent(room.id));
     const latest=response.room.submissions.find(s=>s.id===editing);
     if(!latest)throw Error("Submission is no longer available.");
     await onRefresh();
     beginEdit(latest);
     onToast("Latest feedback loaded. Review before editing.");
   }catch(error){onToast((error as Error).message,true);}
   finally{setSaving(false);}
 }
 async function submit() {
  if(!editing || draft.trim().length<3 || saving || conflict)return;
  setSaving(true);
  try {
   await request("/api/classrooms/"+room.id+"/feedback","POST",{
     submissionId:editing,feedback:draft.trim(),
     expectedFeedbackRevision:editingRevision,
   });
   await onRefresh();
   setEditing(null);setDraft("");setEditingRevision(null);setConflict(false);
   onToast("Private instructor feedback saved.");
  } catch(error) {
   if(error instanceof ApiError && (error.status===409||error.status===428))
     setConflict(true);
   onToast(error instanceof Error?error.message:"Could not save feedback.",true);
  } finally {setSaving(false)}
 }
 return <section className="card" aria-label="Instructor feedback" style={{marginBottom:18}}>
  <h3>Written feedback for submissions</h3>
  <p className="muted">Visible only to this learner and their instructor. Do not include sensitive personal information.</p>
  <div className="academy-stack">
    {room.submissions.map(s=><div key={s.id} id={"classroom-feedback-"+s.id} className="academy-question">
      <div className="academy-row"><strong>{s.studentName}</strong><span>{s.correct}/{s.total} correct</span></div>
      <small className="muted">{room.assignments.find(a=>a.id===s.assignmentId)?.title ?? "Classroom activity"}</small>
      {s.teacherFeedback && <p>Saved feedback: {s.teacherFeedback}</p>}
      {editing===s.id ? <form onSubmit={e=>{e.preventDefault();void submit()}}>
        {conflict&&<div className="notice" role="alert">
          Feedback was updated in another tab or device. Your unsaved draft is
          still here and cannot overwrite the newer comment.
          <button type="button" className="btn secondary small" disabled={saving}
            onClick={()=>void reloadLatest()}>
            Discard draft and reload latest feedback
          </button>
        </div>}
        <label className="field"><span>Feedback to student</span>
          <textarea required minLength={3} maxLength={1000} value={draft} rows={3}
            disabled={saving} onChange={e=>setDraft(e.target.value)}/>
        </label>
        <div className="academy-row" style={{marginTop:8}}>
          <button className="btn primary small" type="submit"
            disabled={saving || conflict || draft.trim().length<3}>{saving?"Saving…":"Save feedback"}</button>
          <button className="btn ghost small" type="button" onClick={()=>{
            setEditing(null);setEditingRevision(null);setConflict(false);
          }} disabled={saving}>Cancel</button>
        </div>
      </form> : <button className="btn secondary small" onClick={()=>beginEdit(s)}>
        {s.teacherFeedback?"Edit feedback":"Write feedback"}
      </button>}
    </div>)}
  </div>
 </section>;
}
