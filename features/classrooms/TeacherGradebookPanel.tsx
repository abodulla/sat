"use client";

import { useContext, useMemo, useState } from "react";
import { OverviewAI } from "@/features/dashboard/components/Overview";
import { Download, Filter, GraduationCap, ShieldCheck } from "lucide-react";
import { buildGradebook, gradebookCounts, type GradebookStatus, type GradebookFeedbackFilter } from "@/lib/domain/gradebook";
import type { RoomDetail } from "./types";

export function TeacherGradebookPanel({room,onWriteFeedback,initialFeedbackStatus="",initialAssignmentId="",initialStatus=""}:{room:RoomDetail;
  initialAssignmentId?:string;
  initialStatus?:GradebookStatus | "";
  onWriteFeedback?:(submissionId:string)=>void;
  initialFeedbackStatus?:GradebookFeedbackFilter | "";}) {
  const ai = useContext(OverviewAI);
  const mobileLabel = (text: string) => ai && <span className="gradebook-label" aria-hidden="true">{text}</span>;
  const [studentId,setStudentId] = useState("");
  const [assignmentId,setAssignmentId] = useState(initialAssignmentId);
  const [status,setStatus] = useState<GradebookStatus | "">(initialStatus);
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
  const selectedStudentMissing = studentId && !room.members.some(member => member.id === studentId);
  const selectedActivityMissing = assignmentId && !room.assignments.some(item => item.id === assignmentId);
  function clearFilters() {
    setStudentId("");
    setAssignmentId("");
    setStatus("");
    setFeedbackStatus("");
    setVisible(60);
  }
  const downloadUrl = `/api/classrooms/${encodeURIComponent(room.id)}/report${query.size?"?"+query.toString():""}`;

  if(room.role!=="teacher")return null;
  return (
    <section className="card gradebook-shell" aria-labelledby="gradebook-title">
      <div className="gradebook-header">
        <div className="gradebook-heading">
          <span className="gradebook-symbol"><GraduationCap size={21}/></span>
          <div>
            <h3 id="gradebook-title">Gradebook & reports</h3>
            <p className="muted">Filter classroom results and export a private CSV report.</p>
          </div>
        </div>
        {rows.length > 0 && <a className="btn secondary gradebook-export" href={downloadUrl}>
          <Download size={16}/> Export filtered CSV
        </a>}
      </div>
      <p className="gradebook-privacy"><ShieldCheck size={15}/>
        Only the classroom instructor can view or download these student results. Missing submissions are not graded as incorrect.
      </p>
      <div className="gradebook-filters" aria-label="Report filters">
        <div className="gradebook-filter-heading"><Filter size={16}/> Filter results
          <button type="button" className="btn secondary small" disabled={!query.size} onClick={clearFilters}>Clear filters</button>
        </div>
        <label className="field">
          <span>Student</span>
          <select value={studentId} onChange={event=>{setStudentId(event.target.value);setVisible(60);}}>
            <option value="">All students</option>
            {selectedStudentMissing && <option disabled value={studentId}>Student unavailable</option>}
            {room.members.map(student=><option key={student.id} value={student.id}>{student.name}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Activity</span>
          <select value={assignmentId} onChange={event=>{setAssignmentId(event.target.value);setVisible(60);}}>
            <option value="">All activities</option>
            {selectedActivityMissing && <option disabled value={assignmentId}>Activity unavailable</option>}
            {room.assignments.map(activity=><option key={activity.id} value={activity.id}>{activity.title}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Submission status</span>
          <select value={status} onChange={event=>{setStatus(event.target.value as GradebookStatus | "");setVisible(60);}}>
            <option value="">All statuses</option>
            <option value="submitted">Submitted on time</option>
            {["late","missing","excused","incomplete","ungraded","saved"].map(value=><option key={value} value={value}>{value[0].toUpperCase()+value.slice(1)}</option>)}<option value="overdue">Overdue</option>
            <option value="pending">Not due / unscheduled</option>
          </select>
        </label>
        <label className="field">
          <span>Teacher feedback</span>
          <select value={feedbackStatus} onChange={event=>{
            setFeedbackStatus(event.target.value as GradebookFeedbackFilter|"");setVisible(60);
          }}>
            <option value="">All feedback states</option>
            <option value="missing">Needs feedback</option>
            <option value="provided">Feedback provided</option>
          </select>
        </label>
      </div>
      {(selectedStudentMissing || selectedActivityMissing) && (
        <p role="alert">The selected student or activity is no longer available. Clear filters to see current records.</p>
      )}
      <div className="gradebook-metrics" aria-label="Filtered gradebook summary">
        <div><strong>{counts.total}</strong><span>Matching records</span></div>
        <div><strong>{counts.submitted}</strong><span>Submitted on time</span></div>
        <div><strong>{counts.overdue}</strong><span>Overdue</span></div>
        {Object.entries(counts).filter(([key])=>!["total","submitted","overdue","pending"].includes(key)).map(([key,n])=><div key={key}><strong>{n}</strong><span>{key}</span></div>)}
        <div><strong>{counts.pending}</strong><span>Not due or unscheduled</span></div>
      </div>
      {room.members.length===0 || room.assignments.length===0 ? (
        <div className="gradebook-empty">
          <strong>{room.members.length===0?"No approved students yet":"No published activities yet"}</strong>
          <p>Gradebook records appear once students are approved and classroom activities are published.</p>
        </div>
      ) : rows.length===0 ? (
        <div className="gradebook-empty">
          <strong>No results match these filters.</strong>
          <p>Choose another student, activity, or status to see classroom records.</p>
        </div>
      ) : (
        <>
          <div className="gradebook-table-wrap" tabIndex={0} role="region" aria-label="Scrollable gradebook">
            <table className="gradebook-table">
              <caption>Showing {Math.min(visible, rows.length)} of {rows.length} matching records</caption>
              <thead><tr>
                <th scope="col">Student</th><th scope="col">Activity</th><th scope="col">Status</th>
                <th scope="col">Result</th><th scope="col">Accuracy</th>
                <th scope="col">Due date</th><th scope="col">Submitted at</th><th scope="col">Feedback</th><th scope="col">Action</th>
              </tr></thead>
              <tbody>
                {rows.slice(0,visible).map(row=><tr key={row.studentId+":"+row.assignmentId}>
                  <td><strong>{row.studentName}</strong></td>
                  <td>{mobileLabel("Activity")}{row.assignmentTitle}</td>
                  <td><span className={`gradebook-status ${row.status}`}>{
                    row.status==="submitted"?"Submitted":row.status.charAt(0).toUpperCase()+row.status.slice(1)
                  }</span></td>
                  <td>{mobileLabel("Result")}{row.correct===null?"—":`${row.correct}/${row.total}`}</td>
                  <td>{mobileLabel("Accuracy")}{row.accuracy===null?"—":`${row.accuracy}%`}</td>
                  <td>{mobileLabel("Due date")}{row.dueAt && Number.isFinite(Date.parse(row.dueAt))
                    ? new Date(row.dueAt).toLocaleDateString("en-US"):"—"}</td>
                  <td>{mobileLabel("Submitted at")}{row.submittedAt && Number.isFinite(Date.parse(row.submittedAt))
                    ? new Date(row.submittedAt).toLocaleDateString("en-US"):"—"}</td>
                  <td>{row.feedback?"Provided":row.submissionId?"Needs feedback":"—"}</td>
                  <td>{row.submissionId?
                    <button type="button" className="btn ghost small"
                      onClick={()=>onWriteFeedback?.(row.submissionId!)}
                      disabled={!onWriteFeedback}>
                      {row.feedback?"Edit feedback":"Write feedback"}
                    </button>:"—"}</td>
                </tr>)}
              </tbody>
            </table>
          </div>
          <div className="gradebook-footer">
            <span className="muted">Showing {Math.min(rows.length,visible)} of {rows.length} records</span>
            {rows.length>visible && (
              <button className="btn ghost small" type="button" onClick={()=>setVisible(current=>current+60)}>
                Show more results
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
