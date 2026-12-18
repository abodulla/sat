"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useMemo, useState, type FormEvent } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Pencil, Plus, Trash2, BookOpenCheck } from "lucide-react";
import { request as api } from "@/lib/client/api";
import { classroomAgenda, CLASS_EVENT_KINDS, type ClassroomAgendaItem, type ClassroomEvent, type ClassroomEventKind } from "@/lib/domain/classroom-events";
import type { RoomDetail } from "./types";

type Props={
  room:RoomDetail;
  onRefresh:()=>Promise<unknown>;
  onToast:(message:string,error?:boolean)=>void;
};

function localDay(input:string|Date):string {
  const date=typeof input==="string"?new Date(input):input;
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
}
function localInput(iso:string):string {
  const d=new Date(iso);
  return `${localDay(d)}T${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`;
}
function monthCells(year:number,month:number):Array<{key:string;day:number;inMonth:boolean}>{
  const first=new Date(year,month,1);
  const offset=(first.getDay()+6)%7;
  return Array.from({length:42},(_,i)=>{
    const d=new Date(year,month,1+i-offset);
    return {key:localDay(d),day:d.getDate(),inMonth:d.getMonth()===month};
  });
}
const KIND_LABELS:Record<ClassroomEventKind,string>={
  lesson:"Lesson",exam:"Exam",deadline:"Deadline",other:"Class event",
};

export function ClassroomCalendar({room,onRefresh,onToast}:Props) {
  const { t: ui } = useInterfaceLanguage();
  const today=localDay(new Date());
  const [selected,setSelected]=useState(today);
  const [month,setMonth]=useState(()=>new Date(new Date().getFullYear(),new Date().getMonth(),1));
  const [formOpen,setFormOpen]=useState(false);
  const [editing,setEditing]=useState<string|null>(null);
  const [title,setTitle]=useState("");
  const [description,setDescription]=useState("");
  const [kind,setKind]=useState<ClassroomEventKind>("lesson");
  const [start,setStart]=useState("");
  const [end,setEnd]=useState("");
  const [busy,setBusy]=useState(false);
  const isTeacher=room.role==="teacher";
  const agenda=useMemo(()=>classroomAgenda(room.events??[],room.assignments),[room.events,room.assignments]);
  const byDay=useMemo(()=>{
    const result=new Map<string,ClassroomAgendaItem[]>();
    for(const item of agenda){
      const key=localDay(item.startsAt);
      result.set(key,[...(result.get(key)??[]),item]);
    }
    return result;
  },[agenda]);
  const items=byDay.get(selected)??[];
  const cells=monthCells(month.getFullYear(),month.getMonth());
  const monthlyCount=agenda.filter(item=>{
    const d=new Date(item.startsAt);
    return d.getFullYear()===month.getFullYear()&&d.getMonth()===month.getMonth();
  }).length;

  function navigateMonth(delta:number){
    const next=new Date(month.getFullYear(),month.getMonth()+delta,1);
    setMonth(next);
    setSelected(localDay(next));
  }
  function openNew(){
    setEditing(null);
    setTitle("");setDescription("");setKind("lesson");
    const target=selected>=today?selected:today;
    setStart(`${target}T16:00`);
    setEnd("");
    setFormOpen(true);
  }
  function editEvent(item:ClassroomAgendaItem){
    if(item.source!=="event")return;
    const current=(room.events??[]).find(event=>event.id===item.id);
    if(!current)return;
    setEditing(current.id);
    setTitle(current.title);setDescription(current.description);
    setKind(current.kind);setStart(localInput(current.startsAt));
    setEnd(current.endsAt?localInput(current.endsAt):"");
    setFormOpen(true);
  }
  async function mutate(payload:Record<string,unknown>){
    setBusy(true);
    try{
      await api(`/api/classrooms/${room.id}/events`,"POST",payload);
      await onRefresh();
      onToast(payload.action==="delete"?"Calendar event removed.":"Class calendar updated.");
      return true;
    }catch(error){
      onToast(error instanceof Error?error.message:"Could not update class calendar.",true);
      return false;
    }finally{setBusy(false);}
  }
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!isTeacher||busy)return;
    const startDate=new Date(start),endDate=end?new Date(end):null;
    if(!start||!Number.isFinite(startDate.getTime())||(end&&(!endDate||!Number.isFinite(endDate.getTime())))){
      onToast("Choose a valid date and time.",true);return;
    }
    const saved=await mutate({
      action:editing?"update":"create",
      ...(editing?{id:editing}:{}),
      title,description,kind,
      startsAt:startDate.toISOString(),endsAt:endDate?endDate.toISOString():null,
    });
    if(saved){setFormOpen(false);setEditing(null);}
  }
  function remove(item:ClassroomAgendaItem){
    if(!isTeacher||item.source!=="event"||busy)return;
    if(!window.confirm(`Delete "${item.title}" from this classroom calendar?`))return;
    void mutate({action:"delete",id:item.id});
  }
  function eventTime(iso:string) {
    return new Date(iso).toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"});
  }

  return (
    <section className="card class-calendar" aria-labelledby="class-calendar-title">
      <div className="class-calendar-heading">
        <div className="class-calendar-heading-left">
          <span className="class-calendar-icon"><CalendarDays size={21}/></span>
          <div>
            <h3 id="class-calendar-title">{ui("Class calendar")}</h3>
            <p className="muted">{ui("Lessons, class events and assignment deadlines in one place.")}</p>
          </div>
        </div>
        {isTeacher&&<button className="btn secondary small" type="button" onClick={openNew} disabled={busy}>
          <Plus size={16}/> {ui("Add event")}
        </button>}
      </div>
      {formOpen&&isTeacher&&(
        <form className="class-calendar-form" onSubmit={event=>void save(event)}>
          <h4>{editing?ui("Edit calendar event"):ui("New class event")}</h4>
          <div className="class-calendar-fields">
            <label className="field"><span>{ui("Event title")}</span>
              <input required minLength={3} maxLength={100} value={title} onChange={e=>setTitle(e.target.value)}
                placeholder={ui("e.g. Reading revision session")} disabled={busy}/>
            </label>
            <label className="field"><span>{ui("Type")}</span>
              <select value={kind} disabled={busy} onChange={e=>setKind(e.target.value as ClassroomEventKind)}>
                {CLASS_EVENT_KINDS.map(item=><option value={item} key={item}>{KIND_LABELS[item]}</option>)}
              </select>
            </label>
            <label className="field"><span>{ui("Start date & time")}</span>
              <input required type="datetime-local" value={start} onChange={e=>setStart(e.target.value)} disabled={busy}/>
            </label>
            <label className="field"><span>{ui("End date & time (optional)")}</span>
              <input type="datetime-local" value={end} onChange={e=>setEnd(e.target.value)} disabled={busy}/>
            </label>
          </div>
          <label className="field"><span>{ui("Details (optional)")}</span>
            <textarea rows={3} maxLength={600} value={description} onChange={e=>setDescription(e.target.value)}
              placeholder={ui("What should students prepare?")} disabled={busy}/>
          </label>
          <p className="muted">{ui("Times are entered in your device's local time zone. This is a shared in-app calendar; no automatic emails are sent.")}</p>
          <div className="class-calendar-form-actions">
            <button className="btn primary" type="submit" disabled={busy||title.trim().length<3||!start}>
              {busy?ui("Saving…"):editing?ui("Save changes"):ui("Add to calendar")}
            </button>
            <button className="btn ghost" type="button" onClick={()=>setFormOpen(false)} disabled={busy}>{ui("Cancel")}</button>
          </div>
        </form>
      )}
      <div className="class-calendar-layout">
        <div className="class-calendar-month">
          <div className="class-calendar-month-heading">
            <button type="button" aria-label={ui("Previous month")} className="class-calendar-arrow" onClick={()=>navigateMonth(-1)}>
              <ChevronLeft size={19}/>
            </button>
            <div><strong>{month.toLocaleDateString(undefined,{month:"long",year:"numeric"})}</strong>
              <span>{monthlyCount} {ui("scheduled")} {monthlyCount===1?ui("item"):ui("items")}</span>
            </div>
            <button type="button" aria-label={ui("Next month")} className="class-calendar-arrow" onClick={()=>navigateMonth(1)}>
              <ChevronRight size={19}/>
            </button>
          </div>
          <div className="class-calendar-grid" role="group" aria-label={ui("Select a calendar day")}>
            {["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(day=>
              <span key={day} className="class-calendar-day-name">{day}</span>)}
            {cells.map(cell=>{
              const count=byDay.get(cell.key)?.length??0;
              return <button type="button" key={cell.key}
                className={`class-calendar-day ${cell.inMonth?"":"outside"} ${selected===cell.key?"selected":""} ${today===cell.key?"today":""}`}
                aria-label={`${new Date(cell.key+"T12:00:00").toLocaleDateString("en-US",{month:"long",day:"numeric",year:"numeric"})}, ${count} scheduled ${count===1?"item":"items"}`}
                aria-pressed={selected===cell.key}
                onClick={()=>{setSelected(cell.key);
                  if(!cell.inMonth){const d=new Date(cell.key+"T12:00:00");setMonth(new Date(d.getFullYear(),d.getMonth(),1));}
                }}>
                <span>{cell.day}</span>
                {count>0&&<span className="class-calendar-dot" aria-hidden="true"/>}
              </button>;
            })}
          </div>
          <button className="btn ghost small class-calendar-today" type="button" onClick={()=>{
            const now=new Date();setMonth(new Date(now.getFullYear(),now.getMonth(),1));setSelected(localDay(now));
          }}>{ui("Go to today")}</button>
        </div>
        <div className="class-calendar-agenda">
          <div className="class-calendar-agenda-heading">
            <span>{ui("SELECTED DAY")}</span>
            <h4>{new Date(selected+"T12:00:00").toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"})}</h4>
          </div>
          {items.length===0?<div className="class-calendar-empty">
            <CalendarDays size={22}/><strong>{ui("Nothing scheduled")}</strong>
            <p>{isTeacher?ui("Select another day or add a class event."):ui("Check another day for upcoming lessons or deadlines.")}</p>
          </div>:<div className="class-calendar-list">
            {items.map(item=><article key={item.source+":"+item.id}
              className={`class-calendar-item ${item.source==="assignment"?"assignment":""}`}>
              <div className="class-calendar-item-top">
                <span className="class-calendar-kind">{item.source==="assignment"?<BookOpenCheck size={13}/>:<Clock3 size={13}/>}
                  {item.source==="assignment"?ui("Assignment due"):KIND_LABELS[item.kind]}</span>
                <time dateTime={item.startsAt}>{eventTime(item.startsAt)}
                  {item.endsAt&&` – ${eventTime(item.endsAt)}`}</time>
              </div>
              <strong>{item.title}</strong>
              {item.description&&<p>{item.description}</p>}
              {isTeacher&&item.source==="event"&&<div className="class-calendar-item-actions">
                <button className="btn ghost small" type="button" disabled={busy} onClick={()=>editEvent(item)}>
                  <Pencil size={14}/> {ui("Edit")}
                </button>
                <button className="btn ghost small" type="button" disabled={busy} onClick={()=>remove(item)}>
                  <Trash2 size={14}/> {ui("Delete")}
                </button>
              </div>}
            </article>)}
          </div>}
        </div>
      </div>
      <p className="muted class-calendar-footer">{ui("Published assignment deadlines appear automatically. Only the instructor can change shared events; approved students can view them.")}</p>
    </section>
  );
}
