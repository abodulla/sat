"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useMemo, useState } from "react";
import { CalendarCheck2, Check, Clock4, CircleHelp, FileCheck2, UserCheck, UserX } from "lucide-react";
import { request as api } from "@/lib/client/api";
import { ATTENDANCE_STATUSES, attendanceSummary, type AttendanceStatus } from "@/lib/domain/classroom-attendance";
import type { RoomDetail } from "./types";

const LABELS: Record<AttendanceStatus,string> = {
  present:"Present",late:"Late",absent:"Absent",excused:"Excused",
};
const STATUS_ICONS={
  present:UserCheck,late:Clock4,absent:UserX,excused:FileCheck2,
};
const localDay=()=> {
  const d=new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
};

export function ClassroomAttendance({
  room,onRefresh,onToast,
}:{
  room:RoomDetail;
  onRefresh:()=>Promise<unknown>;
  onToast:(message:string,error?:boolean)=>void;
}) {
  const { t: ui } = useInterfaceLanguage();
  const [date,setDate]=useState(localDay);
  const [busyId,setBusyId]=useState<string|null>(null);
  const [filter,setFilter]=useState<"all"|"unmarked"|"marked">("all");
  const marks=useMemo(()=>room.attendance??[],[room.attendance]);
  const selected=useMemo(()=>new Map(marks.filter(item=>item.date===date).map(item=>[item.studentId,item])),[marks,date]);
  const enrolled=room.members;
  const visible=enrolled.filter(member=>filter==="all" ||
    (filter==="marked" ? selected.has(member.id):!selected.has(member.id)));
  const dayCounts=Object.fromEntries(ATTENDANCE_STATUSES.map(status=>[
    status,[...selected.values()].filter(mark=>mark.status===status).length
  ])) as Record<AttendanceStatus,number>;
  const isTeacher=room.role==="teacher";
  const latest=[...marks].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,20);
  const ownSummary=useMemo(()=>{
    const studentId=marks[0]?.studentId??"";
    return attendanceSummary(marks,studentId);
  },[marks]);

  async function record(studentId:string,status:AttendanceStatus|"clear") {
    if(!isTeacher||busyId)return;
    setBusyId(studentId);
    try {
      await api(`/api/classrooms/${room.id}/attendance`,"POST",{
        studentId,date,status,note:"",
      });
      await onRefresh();
      onToast(status==="clear"?"Attendance mark cleared.":"Attendance saved.");
    }catch(error){
      onToast(error instanceof Error?error.message:"Could not save attendance.",true);
    }finally{setBusyId(null);}
  }

  return <section className="card classroom-attendance" aria-labelledby="attendance-title">
    <div className="classroom-attendance-heading">
      <div className="classroom-attendance-heading-left">
        <span className="classroom-attendance-icon"><CalendarCheck2 size={21}/></span>
        <div>
          <h3 id="attendance-title">{ui("Attendance register")}</h3>
          <p className="muted">{isTeacher
            ?ui("Record class attendance by date for approved students.")
            :ui("Your personal class attendance record.")}</p>
        </div>
      </div>
      <span className="tag">{isTeacher?enrolled.length+" STUDENTS":ownSummary.recorded+" ENTRIES"}</span>
    </div>
    {isTeacher?<>
      <div className="classroom-attendance-controls">
        <label className="field"><span>{ui("Class date")}</span>
          <input type="date" value={date} onChange={event=>setDate(event.target.value)}
            disabled={Boolean(busyId)} aria-label={ui("Attendance date")}/>
        </label>
        <label className="field"><span>{ui("Show")}</span>
          <select value={filter} onChange={event=>setFilter(event.target.value as typeof filter)}
            aria-label={ui("Attendance filter")}>
            <option value="all">{ui("All students")}</option>
            <option value="unmarked">{ui("Not yet marked")}</option>
            <option value="marked">{ui("Marked")}</option>
          </select>
        </label>
      </div>
      <div className="classroom-attendance-summary">
        <div><strong>{selected.size}</strong><span>{ui("Recorded")}</span></div>
        {ATTENDANCE_STATUSES.map(status=>
          <div key={status}><strong>{dayCounts[status]}</strong><span>{LABELS[status]}</span></div>)}
      </div>
      {!enrolled.length?<p className="classroom-attendance-empty">{ui("Approve students before recording attendance.")}</p>:
        !visible.length?<p className="classroom-attendance-empty">{ui("No students match the selected filter.")}</p>:
        <div className="classroom-attendance-list">
          {visible.map(member=>{
            const item=selected.get(member.id);
            return <div className="classroom-attendance-row" key={member.id}>
              <div className="classroom-attendance-person">
                <strong>{member.name}</strong>
                <span>{item ? LABELS[item.status] : ui("Not recorded")}</span>
              </div>
              <div className="classroom-attendance-buttons" role="group" aria-label={`Attendance for ${member.name}`}>
                {ATTENDANCE_STATUSES.map(status=>{
                  const Icon=STATUS_ICONS[status];
                  return <button key={status} type="button"
                    className={`classroom-attendance-choice ${item?.status===status?"active "+status:""}`}
                    disabled={Boolean(busyId)}
                    aria-pressed={item?.status===status}
                    onClick={()=>void record(member.id,status)}>
                    <Icon size={14}/>{LABELS[status]}
                  </button>;
                })}
                {item&&<button type="button" className="classroom-attendance-clear"
                  disabled={Boolean(busyId)} onClick={()=>void record(member.id,"clear")}
                  aria-label={`Clear attendance mark for ${member.name}`}>
                  {ui("Clear")}
                </button>}
              </div>
            </div>;
          })}
        </div>}
      <p className="muted classroom-attendance-note"><CircleHelp size={14}/>
        {ui("Unmarked students are not counted absent. Only approved students appear in this register.")}
      </p>
    </>:<>
      {ownSummary.recorded > 0 && <div className="classroom-attendance-personal" aria-label={ui("Your attendance summary")}>
        {ATTENDANCE_STATUSES.map(status=>{
          const Icon=STATUS_ICONS[status];
          return <div key={status} data-status={status}>
            <Icon size={18} aria-hidden="true"/>
            <strong>{ownSummary[status]}</strong>
            <span>{LABELS[status]}</span>
          </div>;
        })}
      </div>}
      {latest.length?<div className="classroom-attendance-history">
        {latest.map(entry=><div key={entry.date} className="classroom-attendance-row">
          <time dateTime={entry.date}>{entry.date}</time>
          <span className={`classroom-attendance-status ${entry.status}`}><Check size={13}/>{LABELS[entry.status]}</span>
        </div>)}
      </div>:<p className="classroom-attendance-empty">
        {ui("No attendance recorded yet. Your attendance will appear here after your instructor records it.")}
      </p>}
      <p className="muted classroom-attendance-note">{ui("You can see your own attendance only. Ask your instructor about any correction.")}</p>
    </>}
  </section>;
}
