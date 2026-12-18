"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import {useEffect,useMemo,useRef,useState} from "react";
import {Calculator,ChartNoAxesCombined,ClipboardList, X} from "lucide-react";
import {graphEvaluate} from "@/lib/graph";

export type ExamToolTab="calculator"|"reference";
type Props={
  tab:ExamToolTab;
  onChange:(tab:ExamToolTab)=>void;
  onClose:()=>void;
};

/** Uses the same allowlisted math parser as the existing Math Graphing Lab.
 * No eval, external requests, answer-key access or official SAT calculator claims.
 */
function useGraphPreview(expression:string,scale:number){
  return useMemo(()=>{
    try{
      const segments:string[]=[];
      let path="";
      for(let index=0;index<=200;index++){
        const x=(index/100-1)*scale;
        const y=graphEvaluate(expression,x);
        if(!Number.isFinite(y)||Math.abs(y)>scale*2){
          if(path){segments.push(path);path="";}
          continue;
        }
        const px=180+x/scale*152;
        const py=116-y/scale*100;
        path+=(path?" L":"M")+px.toFixed(1)+" "+py.toFixed(1);
      }
      if(path)segments.push(path);
      return {segments,error:""};
    }catch(error){
      return {segments:[],error:error instanceof Error?error.message:"Invalid expression"};
    }
  },[expression,scale]);
}
const references=[
  ["Circle area","A = πr²"],
  ["Circle circumference","C = 2πr"],
  ["Triangle area","A = ½bh"],
  ["Rectangle area","A = lw"],
  ["Pythagorean theorem","a² + b² = c²"],
  ["Cylinder volume","V = πr²h"],
  ["Rectangular prism volume","V = lwh"],
  ["Sphere volume","V = 4πr³/3"],
];
export function ExamMathToolbox({tab,onChange,onClose}:Props){
  const { t: ui } = useInterfaceLanguage();
  const closeButton=useRef<HTMLButtonElement>(null);
  const drawerRef=useRef<HTMLElement>(null);
  const closeRef=useRef(onClose);
  closeRef.current=onClose;
  const [expression,setExpression]=useState("x^2 - 3*x + 2");
  const [calculation,setCalculation]=useState("sqrt(49) + 3");
  const [scale,setScale]=useState(8);
  const graph=useGraphPreview(expression,scale);
  const answer=useMemo(()=>{
    try{
      const value=graphEvaluate(calculation,0);
      if(!Number.isFinite(value))return {value:"",error:"Expression has no finite value."};
      return {value:String(Number(value.toPrecision(10))),error:""};
    }catch(error){
      return {value:"",error:error instanceof Error?error.message:"Invalid expression"};
    }
  },[calculation]);

  useEffect(()=>{
    // The exam timer rerenders every second. Focus only on opening the tool,
    // then keep keyboard focus inside the drawer while it is visible.
    closeButton.current?.focus();
    const onKey=(event:KeyboardEvent)=>{
      if(event.key==="Escape"){
        event.preventDefault();
        closeRef.current();
        return;
      }
      if(event.key!=="Tab")return;
      const controls=drawerRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled])'
      );
      if(!controls?.length)return;
      const first=controls[0],last=controls[controls.length-1];
      if(event.shiftKey&&document.activeElement===first){
        event.preventDefault();last.focus();
      }else if(!event.shiftKey&&document.activeElement===last){
        event.preventDefault();first.focus();
      }
    };
    window.addEventListener("keydown",onKey);
    return()=>window.removeEventListener("keydown",onKey);
  },[]);
  return <div className="exam-tool-overlay">
    <button type="button" className="exam-tool-backdrop" aria-label={ui("Close Math tools")} onClick={onClose}/>
    <aside ref={drawerRef} className="exam-tool-drawer" role="dialog" aria-modal="true"
      aria-label={ui("SAT Studio Math tools")}>
      <header className="exam-tool-heading">
        <div><span>{ui("MATH MODULE / UTILITIES")}</span><h2>{ui("Math tools")}</h2></div>
        <button ref={closeButton} className="exam-tool-close" type="button"
          aria-label={ui("Close Math tools")} onClick={onClose}><X size={18}/></button>
      </header>
      <div className="exam-tool-tabs" role="group" aria-label={ui("Choose Math tool")}>
        <button type="button" aria-pressed={tab==="calculator"}
          className={tab==="calculator"?"active":""}
          onClick={()=>onChange("calculator")}>
          <Calculator size={16}/> {ui("Graphing lab")}
        </button>
        <button type="button" aria-pressed={tab==="reference"}
          className={tab==="reference"?"active":""}
          onClick={()=>onChange("reference")}>
          <ClipboardList size={16}/> {ui("Reference")}
        </button>
      </div>
      {tab==="reference"?<div className="exam-reference-body">
        <h3>{ui("Common Math formulas")}</h3>
        <p>{ui("Study reference for this independent SAT-style practice exam. Not an official College Board reference sheet.")}</p>
        <div className="exam-formula-grid">
          {references.map(([title,formula])=><div key={title}>
            <span>{title}</span><strong>{formula}</strong>
          </div>)}
        </div>
        <div className="exam-reference-hint">
          <strong>{ui("Symbols")}</strong>
          <p><em>r</em> {ui("= radius,")} <em>h</em> {ui("= height,")} <em>b</em> {ui("= base,")}
            <em> l</em> {ui("= length,")} <em>w</em> {ui("= width.")}</p>
        </div>
      </div>:<div className="exam-calculator-body">
        <div className="exam-tool-field">
          <label htmlFor="exam-calculate-input">{ui("Calculate an expression")}</label>
          <input id="exam-calculate-input" spellCheck={false}
            value={calculation} onChange={event=>setCalculation(event.target.value)}
            placeholder="sqrt(49) + 3" maxLength={120}/>
          <div role="status" className="exam-calculation-result">
            {answer.error?<span>{answer.error}</span>:<><small>{ui("RESULT")}</small><strong>{answer.value}</strong></>}
          </div>
        </div>
        <div className="exam-tool-field">
          <label htmlFor="exam-graph-input"><ChartNoAxesCombined size={16}/> {ui("Graph y = f(x)")}</label>
          <input id="exam-graph-input" spellCheck={false}
            value={expression} onChange={event=>setExpression(event.target.value)}
            placeholder="x^2 - 3*x + 2" maxLength={120}/>
          <label htmlFor="exam-graph-scale" className="exam-tool-scale">{ui("Graph range")}
            <select id="exam-graph-scale" value={scale}
              onChange={event=>setScale(Number(event.target.value))}>
              {[3,5,8,12,20].map(value=><option key={value} value={value}>±{value}</option>)}
            </select>
          </label>
        </div>
        <div className="exam-tool-graph">
          <svg role="img" aria-label={"Graph of y = "+expression}
            viewBox="0 0 360 232" preserveAspectRatio="xMidYMid meet">
            {[0,1,2,3,4].map(n=><g key={n}>
              <line x1={28+n*76} x2={28+n*76} y1="12" y2="220" stroke="#dce3ef"/>
              <line x1="18" x2="342" y1={16+n*50} y2={16+n*50} stroke="#dce3ef"/>
            </g>)}
            <line x1="180" x2="180" y1="9" y2="224" stroke="#6c7e9b" strokeWidth="1.5"/>
            <line x1="14" x2="346" y1="116" y2="116" stroke="#6c7e9b" strokeWidth="1.5"/>
            {graph.segments.map((path,index)=><path key={index} d={path}
              fill="none" stroke="#4f66ec" strokeWidth="2.8" strokeLinecap="round"/>)}
            <text x="334" y="110" fontSize="11" fill="#65728a">x</text>
            <text x="186" y="20" fontSize="11" fill="#65728a">y</text>
          </svg>
        </div>
        {graph.error&&<p role="alert" className="exam-tool-error">{graph.error}</p>}
        <p className="exam-tool-caption">{ui("Use explicit multiplication (2*x). Supports powers (^), parentheses, sin, cos, tan, sqrt, abs, log, pi and e. This is not the official Desmos calculator.")}</p>
      </div>}
    </aside>
  </div>;
}
