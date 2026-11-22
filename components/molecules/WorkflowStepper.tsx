"use client";

import { ChevronRight } from "lucide-react";
import type { WorkflowJourney } from "../../features/workflows/workflow-journeys";
import type { Page } from "../../features/studio/model";

export function WorkflowStepper({journey,page,navigate}:{
  journey:WorkflowJourney;page:Page;navigate:(destination:Page)=>void;
}) {
  return (
    <nav className="hybrid-flow-stepper" aria-label={journey.name+" workflow steps"}>
      <ol>
        {journey.steps.map((step,index)=>(
          <li key={step.page} className={step.page===page?"is-current":""}>
            <button type="button" onClick={()=>navigate(step.page)}
              aria-current={step.page===page?"step":undefined}
              title={step.purpose}>
              <span className="hybrid-flow-step-number" aria-hidden="true">{String(index+1).padStart(2,"0")}</span>
              <span className="hybrid-flow-step-label">{step.label}</span>
              {index!==journey.steps.length-1 && <ChevronRight size={14} aria-hidden="true" className="hybrid-flow-separator"/>}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
