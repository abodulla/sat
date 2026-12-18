"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { BrandMark } from "@/components/atoms/HybridBrand";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BookOpen, Calculator, ChevronDown, Clock3, Eye, EyeOff, LogOut } from "lucide-react";
import type {ExamToolTab} from "./ExamMathToolbox";

type Props={
  section:"rw"|"math"|null;
  title:string;
  moduleIndex:number;
  standalone?:boolean;
  breakActive?:boolean;
  remaining:number;
  breakRemaining:number;
  showClock:boolean;
  clockLocked?:boolean;
  onToggleClock:()=>void;
  onMathTool:(tab:ExamToolTab)=>void;
  onExit?:()=>void;
  onDiscard?:()=>void;
  saveIndicator?:ReactNode;
};
function clock(seconds:number){
  return String(Math.floor(Math.max(0,seconds)/60)).padStart(2,"0")+":"+
    String(Math.max(0,seconds)%60).padStart(2,"0");
}
export function ExamSessionHeader({
  section,title,moduleIndex,standalone=false,breakActive=false,remaining,breakRemaining,showClock,clockLocked=false,
  onToggleClock,onMathTool,onExit,onDiscard,saveIndicator,
}:Props){
  const { t: ui } = useInterfaceLanguage();
  const [menu,setMenu]=useState<"instructions"|"exit"|null>(null);
  const instructionsRef=useRef<HTMLDivElement>(null);
  const exitRef=useRef<HTMLDivElement>(null);
  const instructionsButton=useRef<HTMLButtonElement>(null);
  const exitButton=useRef<HTMLButtonElement>(null);
  useEffect(()=>setMenu(null),[moduleIndex,section,breakActive]);
  useEffect(()=>{
    if(!menu)return;
    const closeOutside=(event:PointerEvent)=>{
      const container=menu==="instructions"?instructionsRef.current:exitRef.current;
      if(event.target instanceof Node&&!container?.contains(event.target))setMenu(null);
    };
    const closeOnEscape=(event:KeyboardEvent)=>{
      if(event.key!=="Escape" || event.defaultPrevented)return;
      setMenu(null);
      (menu==="instructions"?instructionsButton:exitButton).current?.focus();
    };
    const closeOnFocusChange=(event:FocusEvent)=>{
      const container=menu==="instructions"?instructionsRef.current:exitRef.current;
      if(event.target instanceof Node&&!container?.contains(event.target))setMenu(null);
    };
    document.addEventListener("focusin",closeOnFocusChange);
    document.addEventListener("pointerdown",closeOutside);
    document.addEventListener("keydown",closeOnEscape);
    return ()=>{document.removeEventListener("focusin",closeOnFocusChange);document.removeEventListener("pointerdown",closeOutside);document.removeEventListener("keydown",closeOnEscape);};
  },[menu]);
  const titleText=breakActive?"Scheduled break":section==="rw"?"Reading & Writing":
    section==="math"?"Math":title==="Resume practice"?"Preparing exam":"Scheduled break";
  const seconds=section===null?breakRemaining:remaining;
  const moduleWithinSection=section==="math"?Math.max(1,moduleIndex-1):moduleIndex+1;
  return <header className={`exam-focused-toolbar exam-active-header${breakActive?" exam-break-header":""}`}>
    <div className="exam-session-identity">
      <BrandMark size={36} />
      <div><strong>{titleText}</strong><span>{section?"Module "+moduleWithinSection+(standalone?" · Standalone practice":" of 2"):breakActive?ui("SAT Studio · Full exam"):ui("Preparing your exam")}</span></div>
    </div>
    {!breakActive&&<div className="exam-session-clock">
      <strong role="timer" aria-label={section?ui("Time remaining"):ui("Break remaining")} className={seconds<60?"exam-time danger":"exam-time"}>
        <Clock3 size={17} aria-hidden="true"/>{showClock?clock(seconds):"••:••"}
      </strong>
      <button type="button" className="exam-session-clock-toggle" onClick={onToggleClock} disabled={clockLocked} aria-pressed={!showClock}>
        {showClock?<EyeOff size={14} aria-hidden="true"/>:<Eye size={14} aria-hidden="true"/>}
        {clockLocked?ui("Final 5 minutes"):showClock?ui("Hide clock"):ui("Show clock")}
      </button>
    </div>}
    <div className="exam-session-header-actions">
      {saveIndicator}
      {section==="math"&&<>
        <button type="button" className="exam-header-tool" onClick={()=>onMathTool("calculator")}><Calculator size={16} aria-hidden="true"/> {ui("Calculator")}</button>
        <button type="button" className="exam-header-tool" onClick={()=>onMathTool("reference")}><BookOpen size={16} aria-hidden="true"/> {ui("Reference")}</button>
      </>}
      {!breakActive&&<div className="exam-header-dropdown" ref={instructionsRef}>
        <button type="button" ref={instructionsButton} className="exam-header-tool" aria-expanded={menu==="instructions"}
          aria-controls={menu==="instructions"?"exam-instructions-dropdown":undefined} onClick={()=>setMenu(value=>value==="instructions"?null:"instructions")}>
          <BookOpen size={16} aria-hidden="true"/> {ui("Instructions")} <ChevronDown size={14} aria-hidden="true"/>
        </button>
        {menu==="instructions"&&<section className="exam-header-popover exam-instructions-dropdown" id="exam-instructions-dropdown" tabIndex={0} aria-label={ui("Exam instructions")}>
          <h2>{ui("Exam instructions")}</h2>
          <ul>
            <li>{ui("Work within the current timed module. Submitted modules cannot be reopened.")}</li>
            <li>{ui("Use the question map to revisit questions and review flags before submitting.")}</li>
            <li>{ui("Answers save automatically. Retry failed saves before time expires or leaving.")}</li>
            <li>{ui("When time expires, the module submits automatically using confirmed answers.")}</li>
            <li>{ui("Results are independent practice accuracy, not official SAT scores.")}</li>
          </ul>
        </section>}
      </div>}
      {onExit&&<div className="exam-header-dropdown" ref={exitRef}>
        <button type="button" ref={exitButton} className="exam-header-tool exam-header-exit" aria-expanded={menu==="exit"}
          aria-controls={menu==="exit"?"exam-exit-dropdown":undefined} onClick={()=>setMenu(value=>value==="exit"?null:"exit")}>
          <LogOut size={16} aria-hidden="true"/> {ui("Exit exam view")} <ChevronDown size={14} aria-hidden="true"/>
        </button>
        {menu==="exit"&&<div id="exam-exit-dropdown" className="exam-header-popover exam-exit-dropdown" role="group" aria-label={ui("Exit options")}>
          <button type="button" onClick={()=>{setMenu(null);onExit();}}>{ui("Return to workspace")}</button>
          {onDiscard&&<button type="button" className="exam-exit-discard" onClick={()=>{setMenu(null);onDiscard();}}>{ui("Discard attempt")}</button>}
          <p>{breakActive?ui("Your break continues if you return to the workspace."):ui("The timer continues if you keep your attempt.")} {ui("Switch designs from the workspace.")}</p>
        </div>}
      </div>}
    </div>
  </header>;
}
