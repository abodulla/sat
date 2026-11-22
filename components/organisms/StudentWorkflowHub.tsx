"use client";

import { ArrowRight, BookOpenCheck, CalendarDays, ChartNoAxesCombined, LibraryBig } from "lucide-react";
import type { Data } from "../../lib/core";
import type { Page } from "../../features/studio/model";
import { STUDENT_JOURNEYS } from "../../features/workflows/workflow-journeys";

const ICONS = {
  learning: BookOpenCheck,
  assessment: ChartNoAxesCombined,
  planning: CalendarDays,
  resources: LibraryBig,
} as const;

function realActivity(id:string,data:Data):string {
  switch(id){
    case "learning":
      return data.practices.length+" completed practice "+(data.practices.length===1?"session":"sessions");
    case "assessment":
      return data.activeExam ? "Unfinished SAT exam ready to resume":
        (data.mockExams?.length ?? 0)+" saved mock exam "+((data.mockExams?.length ?? 0)===1?"result":"results");
    case "planning":
      return data.tasks.filter(task=>!task.done).length+" open study tasks";
    case "resources":
      return (data.bookmarks?.length ?? 0)+" saved questions • "+
        (data.vocabulary?.length ?? 0)+" vocabulary cards";
    default:return "";
  }
}

/** Real routes and account-owned progress, not a static prototype dashboard. */
export function StudentWorkflowHub({data,navigate}:{
  data:Data;navigate:(page:Page)=>void;
}) {
  return (
    <section className="hybrid-flow-hub" aria-labelledby="hybrid-flow-hub-title">
      <div className="hybrid-flow-hub__heading">
        <div>
          <span>YOUR SAT STUDIO WORKSPACE</span>
          <h2 id="hybrid-flow-hub-title">Explore your learning workflows</h2>
          <p>Move between connected tools without leaving your own saved SAT progress.</p>
        </div>
      </div>
      <div className="hybrid-flow-hub__grid">
        {STUDENT_JOURNEYS.filter(journey=>journey.id!=="profile").map(journey=>{
          const Icon=ICONS[journey.id as keyof typeof ICONS] ?? LibraryBig;
          const first=journey.steps[0];
          return <article className="hybrid-flow-hub__card" key={journey.id}>
            <div className="hybrid-flow-hub__top">
              <span className="hybrid-flow-hub__icon"><Icon size={21} aria-hidden="true"/></span>
              <small>{journey.steps.length} CONNECTED SCREENS</small>
            </div>
            <h3>{journey.name}</h3>
            <p>{journey.caption}</p>
            <span className="hybrid-flow-hub__activity">{realActivity(journey.id,data)}</span>
            <div className="hybrid-flow-hub__actions">
              <button type="button" onClick={()=>navigate(first.page)}>
                Open {first.label} <ArrowRight size={15} aria-hidden="true"/>
              </button>
              <span>{journey.steps.map(step=>step.label).join(" · ")}</span>
            </div>
          </article>;
        })}
      </div>
    </section>
  );
}
