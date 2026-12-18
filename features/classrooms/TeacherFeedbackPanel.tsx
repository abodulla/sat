"use client";
import { useCommittedCallback } from "@/lib/client/useCommittedCallback";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { InstructorTools } from "./InstructorTools";
import { useEffect, useState } from "react";
import type { RoomDetail } from "./types";
import { request, ApiError } from "@/lib/client/api";
import { confirmedTeacherFeedbackSave } from "@/lib/domain/teacher-feedback";
export function TeacherFeedbackPanel({room,onRefresh,onToast,target}:{
 room:RoomDetail;
 onRefresh:()=>Promise<unknown>;
 onToast:(message:string,error?:boolean)=>void;
 target?:{id:string;version:number}|null;
}) {
  const { t: ui } = useInterfaceLanguage();
 const [editing,setEditing]=useState<string|null>(null);
 const [draft,setDraft]=useState("");
 const [editingRevision,setEditingRevision]=useState<string|null>(null);
 const [conflict,setConflict]=useState(false);
 const [saving,setSaving]=useState(false);
 const [needsRefresh,setNeedsRefresh]=useState(false);
 useEffect(()=>{
   // This panel is reused between rooms. Never carry a stale editor or
   // pending acknowledgement into another classroom's private workspace.
   setEditing(null);setDraft("");setEditingRevision(null);
   setConflict(false);setNeedsRefresh(false);
 },[room.id]);
 const focusFeedback=useCommittedCallback((id:string)=>{
   const submission=room.submissions.find(item=>item.id===id);
   if(!submission)return;
   setEditing(submission.id);
   setDraft(submission.teacherFeedback??"");
   setEditingRevision(submission.feedbackRevision??null);
   setConflict(false);setNeedsRefresh(false);
   const handle=requestAnimationFrame(()=>{
     document.getElementById("classroom-feedback-"+submission.id)
       ?.scrollIntoView({behavior:"smooth",block:"center"});
   });
   return()=>cancelAnimationFrame(handle);
 });
 const targetId=target?.id;
 useEffect(()=>{
   if(targetId && room.role==="teacher")return focusFeedback(targetId);
 },[targetId,target?.version,room.id,room.role,focusFeedback]);
 if(room.role!=="teacher" || room.submissions.length===0)return null;
 const beginEdit=(submission:RoomDetail["submissions"][number])=>{
   setEditing(submission.id);
   setDraft(submission.teacherFeedback??"");
   setEditingRevision(submission.feedbackRevision??null);
   setConflict(false);setNeedsRefresh(false);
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
 function closeEditor(){
  setEditing(null);setDraft("");setEditingRevision(null);
  setConflict(false);setNeedsRefresh(false);
 }
 async function refreshSavedFeedback(){
  if(saving)return;
  setSaving(true);
  try{
   await onRefresh();
   closeEditor();
   onToast("Saved instructor feedback is now up to date.");
  }catch{
   setNeedsRefresh(true);
   onToast("Feedback is saved, but the classroom view could not refresh. Retry the refresh.",true);
  }finally{setSaving(false);}
 }
 async function submit() {
  if(!editing || draft.trim().length<3 || saving || conflict || needsRefresh)return;
  setSaving(true);
  try {
   const text=draft.trim();
   const response=await request<unknown>(
     "/api/classrooms/"+encodeURIComponent(room.id)+"/feedback","POST",{
     submissionId:editing,feedback:text,
     expectedFeedbackRevision:editingRevision,
   });
   const confirmed=confirmedTeacherFeedbackSave(response,editing,text);
   if(!confirmed)throw Error("The server did not confirm this feedback save. Reload the classroom before retrying.");
   setEditingRevision(confirmed.feedbackRevision);
   // Saving and refreshing are separate operations. Never tell the instructor
   // that the write failed just because a subsequent GET was interrupted.
   try{
    await onRefresh();
    closeEditor();
    onToast("Private instructor feedback saved.");
   }catch{
    setNeedsRefresh(true);
    onToast("Feedback was saved, but the classroom view could not refresh.",true);
   }
  } catch(error) {
   if(error instanceof ApiError && (error.status===409||error.status===428))
     setConflict(true);
   onToast(error instanceof Error?error.message:"Could not save feedback.",true);
  } finally {setSaving(false)}
 }
 return <section className="card" aria-label={ui("Instructor feedback")} style={{marginBottom:18}}>
  <h3>{ui("Written feedback for submissions")}</h3>
  <p className="muted">{ui("Visible only to this learner and their instructor. Do not include sensitive personal information.")}</p>
  {needsRefresh&&<div className="notice" role="status">
    {ui("Feedback was saved on the server, but the classroom view is out of date. Do not submit the same comment again.")}
    <button type="button" className="btn secondary small"
      disabled={saving} onClick={()=>void refreshSavedFeedback()}>
      {ui("Refresh saved feedback")}
    </button>
  </div>}
  <div className="academy-stack">
    {room.submissions.map(s=><div key={s.id} id={"classroom-feedback-"+s.id} className="academy-question">
      <div className="academy-row"><strong>{s.studentName}</strong><span>{s.correct}/{s.total} {ui("correct")}</span></div>
      <small className="muted">{room.assignments.find(a=>a.id===s.assignmentId)?.title ?? "Classroom activity"}</small>
      <InstructorTools key={room.id+s.id} roomId={room.id} submissionId={s.id} refresh={onRefresh} copy={text=>{
        if(saving || (editing&&draft.trim()&&!window.confirm("Replace the feedback draft with this private note for review?")))return;
        beginEdit(s);setDraft(text);
      }}/>
      {s.teacherFeedback && <p>{ui("Saved feedback:")} {s.teacherFeedback}</p>}
      {editing===s.id ? <form onSubmit={e=>{e.preventDefault();void submit()}}>
        {conflict&&<div className="notice" role="alert">
          {ui("Feedback was updated in another tab or device. Your unsaved draft is still here and cannot overwrite the newer comment.")}
          <button type="button" className="btn secondary small" disabled={saving}
            onClick={()=>void reloadLatest()}>
            {ui("Discard draft and reload latest feedback")}
          </button>
        </div>}
        <label className="field"><span>{ui("Feedback to student")}</span>
          <textarea required minLength={3} maxLength={1000} value={draft} rows={3}
            disabled={saving||needsRefresh} onChange={e=>setDraft(e.target.value)}/>
        </label>
        <p>{ui("Save feedback releases this text to the learner immediately. Check that it contains no private notes.")}</p>
        <div className="academy-row" style={{marginTop:8}}>
          <button className="btn primary small" type="submit"
            disabled={saving || conflict || needsRefresh || draft.trim().length<3}>{saving?ui("Saving…"):ui("Save feedback")}</button>
          <button className="btn ghost small" type="button" onClick={()=>{
            closeEditor();
          }} disabled={saving}>{ui("Cancel")}</button>
        </div>
      </form> : <button className="btn secondary small" onClick={()=>beginEdit(s)}>
        {s.teacherFeedback?ui("Edit feedback"):ui("Write feedback")}
      </button>}
    </div>)}
  </div>
 </section>;
}
