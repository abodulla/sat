"use client";
import {
  BookOpen,Calculator,Clock3,Eye,EyeOff,LogOut,
} from "lucide-react";
import type {ExamToolTab} from "./ExamMathToolbox";

type Props={
  section:"rw"|"math"|null;
  title:string;
  moduleIndex:number;
  totalModules:number;
  remaining:number;
  breakRemaining:number;
  showClock:boolean;
  clockLocked?:boolean;
  onToggleClock:()=>void;
  onMathTool:(tab:ExamToolTab)=>void;
  onInstructions:()=>void;
  onExit?:()=>void;
};
function clock(seconds:number){
  return String(Math.floor(Math.max(0,seconds)/60)).padStart(2,"0")+":"+
    String(Math.max(0,seconds)%60).padStart(2,"0");
}

/** Exam-only, intentionally independent of normal student sidebar and topbar.
 * Module timing itself remains enforced by the server exam engine.
 */
export function ExamSessionHeader({
  section,title,moduleIndex,totalModules,remaining,breakRemaining,showClock,clockLocked=false,
  onToggleClock,onMathTool,onInstructions,onExit,
}:Props){
  const titleText=section==="rw"?"Reading & Writing":
    section==="math"?"Math":title==="Resume practice"?"Preparing exam":"Scheduled break";
  const seconds=section===null?breakRemaining:remaining;
  const moduleWithinSection=section==="math"
    ? Math.max(1,moduleIndex-1) : moduleIndex+1;
  return <header className="exam-focused-toolbar exam-active-header">
    <div className="exam-session-identity">
      <span className="exam-session-mark" aria-hidden="true">S</span>
      <div>
        <strong>{titleText}</strong>
        <span>{section
          ? "Module "+moduleWithinSection+" of 2 · Practice module "+(moduleIndex+1)+"/"+totalModules
          : "Reading & Writing complete · Math next"}</span>
      </div>
    </div>
    <div className="exam-session-clock">
      <strong aria-label={section?"Time remaining":"Break remaining"}
        className={seconds<60?"exam-time danger":"exam-time"}>
        <Clock3 size={17} aria-hidden="true"/>
        {showClock?clock(seconds):"••:••"}
      </strong>
      <button type="button" className="exam-session-clock-toggle"
        onClick={onToggleClock} disabled={clockLocked} aria-pressed={!showClock}>
        {showClock?<EyeOff size={14}/>:<Eye size={14}/>}
        {clockLocked?"Final 5 minutes":showClock?"Hide clock":"Show clock"}
      </button>
    </div>
    <div className="exam-session-header-actions">
      {section==="math"&&<>
        <button type="button" className="exam-header-tool"
          onClick={()=>onMathTool("calculator")}><Calculator size={16}/> Calculator</button>
        <button type="button" className="exam-header-tool"
          onClick={()=>onMathTool("reference")}><BookOpen size={16}/> Reference</button>
      </>}
      <button type="button" className="exam-header-tool" onClick={onInstructions}>
        <BookOpen size={16}/> Instructions
      </button>
      {onExit&&<button type="button" className="exam-header-tool exam-header-exit"
        onClick={onExit}><LogOut size={16}/> Exit exam view</button>}
    </div>
  </header>;
}
