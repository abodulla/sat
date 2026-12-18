"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import {ArrowRight} from "lucide-react";

export type DashboardWorkflowStep={
  id:string;
  title:string;
  description:string;
  context?:string;
  attention?:boolean;
  actionLabel:string;
  onAction:()=>void;
};

/** Reusable, accessible workflow steps that call existing authorized screens. */
export function DashboardWorkflow({steps}:{steps:readonly DashboardWorkflowStep[]}){
  const { t: ui } = useInterfaceLanguage();
  return <ol className="dash-workflow" aria-label={ui("Workflow steps")}>
    {steps.map((step,index)=><li key={step.id} className="dash-workflow__step">
      <span className="dash-workflow__number" aria-hidden="true">
        {String(index+1).padStart(2,"0")}
      </span>
      <div className="dash-workflow__body">
        <strong>{ui(step.title)}</strong>
        <p>{ui(step.description)}</p>
        {step.context&&<span className={`dash-workflow__context ${step.attention?"dash-workflow__context--attention":""}`}>{step.context}</span>}
      </div>
      <button type="button" className="dash-workflow__action" onClick={step.onAction}
        aria-label={`${ui(step.actionLabel)}: ${ui(step.title)}`}>
        {ui(step.actionLabel)}<ArrowRight size={15} aria-hidden="true"/>
      </button>
    </li>)}
  </ol>;
}
