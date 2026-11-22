"use client";

import { ArrowRight, Route, Sparkles } from "lucide-react";
import { WorkflowStepper } from "../molecules/WorkflowStepper";
import { workflowActivity, workflowLocation } from "../../features/workflows/workflow-journeys";
import type { Page } from "../../features/studio/model";
import type { AccountRole } from "../../lib/roles";
import type { Data } from "../../lib/core";

export function WorkflowBanner({role,page,data,navigate}:{
  role: AccountRole|null;page:Page;data:Data;
  navigate:(destination:Page)=>void;
}) {
  const location = workflowLocation(role,page);
  if (!location) return null;
  const {journey,current,index,next} = location;
  const activity = workflowActivity(page,data,role);

  return (
    <section className="hybrid-flow" aria-label={journey.name+" workflow"}>
      <div className="hybrid-flow__topline">
        <span><Route size={14} aria-hidden="true"/> SAT STUDIO / {journey.name.toUpperCase()}</span>
        <span>SCREEN {index+1} OF {journey.steps.length}</span>
      </div>
      <div className="hybrid-flow__intro">
        <div>
          <h2>{current.label}</h2>
          <p>{current.purpose}</p>
        </div>
        {activity && <span className="hybrid-flow__activity"><Sparkles size={14} aria-hidden="true"/>{activity}</span>}
      </div>
      <WorkflowStepper journey={journey} page={page} navigate={navigate}/>
      {next && (
        <div className="hybrid-flow__next">
          <span>{journey.caption}</span>
          <button type="button" onClick={()=>navigate(next.page)}>
            Continue to {next.label} <ArrowRight size={15} aria-hidden="true"/>
          </button>
        </div>
      )}
    </section>
  );
}

/** Reusable navigation footer: a real action, not a nonfunctional prototype link. */
export function WorkflowContinue({role,page,navigate}:{
  role:AccountRole|null;page:Page;navigate:(destination:Page)=>void;
}) {
  const location=workflowLocation(role,page);
  if(!location)return null;
  const destination=location.next ?? location.journey.steps[0];
  if(destination.page===page)return null;
  return (
    <nav className="hybrid-flow-footer" aria-label="Next workflow destination">
      <div>
        <span>KEEP YOUR WORKFLOW CONNECTED</span>
        <strong>{location.next?"Continue your "+location.journey.name.toLowerCase():"Return to the start of "+location.journey.name.toLowerCase()}</strong>
        <p>{destination.purpose}</p>
      </div>
      <button type="button" className="btn primary" onClick={()=>navigate(destination.page)}>
        {destination.label} <ArrowRight size={16} aria-hidden="true"/>
      </button>
    </nav>
  );
}
