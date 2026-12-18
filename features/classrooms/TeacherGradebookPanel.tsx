"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useMemo, useState } from "react";
import { Download, Filter, GraduationCap, ShieldCheck } from "lucide-react";
import { buildGradebook, gradebookCounts, type GradebookStatus, type GradebookFeedbackFilter } from "@/lib/domain/gradebook";
import type { RoomDetail } from "./types";

export function TeacherGradebookPanel({room,onWriteFeedback,initialFeedbackStatus=""}:{room:RoomDetail;
  onWriteFeedback?:(submissionId:string)=>void;
  initialFeedbackStatus?:GradebookFeedbackFilter | "";}) {
  const { t: ui } = useInterfaceLanguage();
  const [studentId,setStudentId] = useState("");
  const [assignmentId,setAssignmentId] = useState("");
  const [status,setStatus] = useState<GradebookStatus | "">("");
  const [feedbackStatus,setFeedbackStatus]=useState<GradebookFeedbackFilter | "">(initialFeedbackStatus);
  const [visible,setVisible] = useState(60);
  const rows = useMemo(()=>buildGradebook(room,{
    ...(studentId ? {studentId}:{}),
    ...(assignmentId ? {assignmentId}:{}),
    ...(status ? {status}:{}),
    ...(feedbackStatus ? {feedbackStatus}:{}),
  }),[room,studentId,assignmentId,status,feedbackStatus]);
  const counts = gradebookCounts(rows);
  const query = new URLSearchParams();
  if(studentId)query.set("studentId",studentId);
  if(assignmentId)query.set("assignmentId",assignmentId);
  if(status)query.set("status",status);
  if(feedbackStatus)query.set("feedbackStatus",feedbackStatus);
  const downloadUrl = `/api/classrooms/${encodeURIComponent(room.id)}/report${query.size?"?"+query.toString():""}`;

  if(room.role!=="teacher")return null;
  return (
    <section className="card gradebook-shell" aria-labelledby="gradebook-title">
      <div className="gradebook-header">
        <div className="gradebook-heading">
          <span className="gradebook-symbol"><GraduationCap size={21}/></span>
          <div>
            <h3 id="gradebook-title">{ui("Gradebook & reports")}</h3>
            <p className="muted">{ui("Filter classroom results and export a private CSV report.")}</p>
          </div>
        </div>
        <a className="btn secondary gradebook-export" href={downloadUrl}>
          <Download size={16}/> {ui("Export filtered CSV")}
        </a>
      </div>
      <p className="gradebook-privacy"><ShieldCheck size={15}/>
        {ui("Only the classroom instructor can view or download these student results. Missing submissions are not graded as incorrect.")}
      </p>
      <div className="gradebook-filters" aria-label={ui("Report filters")}>
        <div className="gradebook-filter-heading"><Filter size={16}/> {ui("Filter results")}</div>
        <label className="field">
          <span>{ui("Student")}</span>
          <select value={studentId} onChange={event=>{setStudentId(event.target.value);setVisible(60);}}>
            <option value="">{ui("All students")}</option>
            {room.members.map(student=><option key={student.id} value={student.id}>{student.name}</option>)}
          </select>
        </label>
        <label className="field">
          <span>{ui("Activity")}</span>
          <select value={assignmentId} onChange={event=>{setAssignmentId(event.target.value);setVisible(60);}}>
            <option value="">{ui("All activities")}</option>
            {room.assignments.map(activity=><option key={activity.id} value={activity.id}>{activity.title}</option>)}
          </select>
        </label>
        <label className="field">
          <span>{ui("Submission status")}</span>
          <select value={status} onChange={event=>{setStatus(event.target.value as GradebookStatus | "");setVisible(60);}}>
            <option value="">{ui("All statuses")}</option>
            <option value="submitted">{ui("Submitted")}</option>
            <option value="overdue">{ui("Overdue")}</option>
            <option value="pending">{ui("Not due / unscheduled")}</option>
          </select>
        </label>
        <label className="field">
          <span>{ui("Teacher feedback")}</span>
          <select value={feedbackStatus} onChange={event=>{
            setFeedbackStatus(event.target.value as GradebookFeedbackFilter|"");setVisible(60);
          }}>
            <option value="">{ui("All feedback states")}</option>
            <option value="missing">{ui("Needs feedback")}</option>
            <option value="provided">{ui("Feedback provided")}</option>
          </select>
        </label>
      </div>
      <div className="gradebook-metrics" aria-label={ui("Filtered gradebook summary")}>
        <div><strong>{counts.total}</strong><span>{ui("Student–activity records")}</span></div>
        <div><strong>{counts.submitted}</strong><span>{ui("Submitted")}</span></div>
        <div><strong>{counts.overdue}</strong><span>{ui("Overdue")}</span></div>
        <div><strong>{counts.pending}</strong><span>{ui("Not yet due")}</span></div>
      </div>
      {room.members.length===0 || room.assignments.length===0 ? (
        <div className="gradebook-empty">
          <strong>{room.members.length===0?ui("No approved students yet"):ui("No published activities yet")}</strong>
          <p>{ui("Gradebook records appear once students are approved and classroom activities are published.")}</p>
        </div>
      ) : rows.length===0 ? (
        <div className="gradebook-empty">
          <strong>{ui("No results match these filters.")}</strong>
          <p>{ui("Choose another student, activity, or status to see classroom records.")}</p>
        </div>
      ) : (
        <>
          <div className="gradebook-table-wrap">
            <table className="gradebook-table">
              <caption>{ui("Gradebook results for")} {room.members.length} {ui("enrolled learners and")} {room.assignments.length} {ui("activities")}</caption>
              <thead><tr>
                <th scope="col">{ui("Student")}</th><th scope="col">{ui("Activity")}</th><th scope="col">{ui("Status")}</th>
                <th scope="col">{ui("Result")}</th><th scope="col">{ui("Accuracy")}</th>
                <th scope="col">{ui("Due date")}</th><th scope="col">{ui("Submitted at")}</th><th scope="col">{ui("Feedback")}</th><th scope="col">{ui("Action")}</th>
              </tr></thead>
              <tbody>
                {rows.slice(0,visible).map(row=><tr key={row.studentId+":"+row.assignmentId}>
                  <td><strong>{row.studentName}</strong></td>
                  <td>{row.assignmentTitle}</td>
                  <td><span className={`gradebook-status ${row.status}`}>{
                    row.status==="submitted"?ui("Submitted"):row.status==="overdue"?ui("Overdue"):ui("Pending")
                  }</span></td>
                  <td>{row.correct===null?"—":`${row.correct}/${row.total}`}</td>
                  <td>{row.accuracy===null?"—":`${row.accuracy}%`}</td>
                  <td>{row.dueAt && Number.isFinite(Date.parse(row.dueAt))
                    ? new Date(row.dueAt).toLocaleDateString():"—"}</td>
                  <td>{row.submittedAt && Number.isFinite(Date.parse(row.submittedAt))
                    ? new Date(row.submittedAt).toLocaleDateString():"—"}</td>
                  <td>{row.feedback?ui("Provided"):row.status==="submitted"?ui("Needs feedback"):"—"}</td>
                  <td>{row.submissionId?
                    <button type="button" className="btn ghost small"
                      onClick={()=>onWriteFeedback?.(row.submissionId!)}
                      disabled={!onWriteFeedback}>
                      {row.feedback?ui("Edit feedback"):ui("Write feedback")}
                    </button>:"—"}</td>
                </tr>)}
              </tbody>
            </table>
          </div>
          <div className="gradebook-footer">
            <span className="muted">{ui("Showing")} {Math.min(rows.length,visible)} {ui("of")} {rows.length} {ui("records")}</span>
            {rows.length>visible && (
              <button className="btn ghost small" type="button" onClick={()=>setVisible(current=>current+60)}>
                {ui("Show more results")}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
