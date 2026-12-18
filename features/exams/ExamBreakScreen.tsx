"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useEffect,useRef } from "react";
import { ArrowRight,BookOpen,Calculator,Check,Clock3,Coffee,LockKeyhole } from "lucide-react";
import { SAT_BREAK_SECONDS,SAT_PRACTICE_MODULES } from "@/lib/domain/mock-exams";

type Props={remaining:number;busy:boolean;onContinue:()=>void};
export function ExamBreakScreen({remaining,busy,onContinue}:Props){
  const { t: ui } = useInterfaceLanguage();
  const seconds=Math.max(0,Math.ceil(remaining));
  const ready=seconds===0;
  const fraction=Math.max(0,Math.min(1,seconds/SAT_BREAK_SECONDS));
  const time=String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");
  const next=SAT_PRACTICE_MODULES[2];
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{heading.current?.focus({preventScroll:true});},[]);
  return <section className="exam-break-screen" aria-label={ui("Scheduled exam break")} data-ready={ready}>
    <div className="exam-break-screen__inner">
      <div className="exam-break-completed">
        <span aria-hidden="true"><Check size={15} strokeWidth={2.7}/></span>
        {ui("Reading & Writing complete")}
      </div>
      <h2 ref={heading} tabIndex={-1}>{ready?ui("Your break is complete"):ui("10-minute break before Math")}</h2>
      <p className="exam-break-screen__intro">{ready?ui("Start Math whenever you're ready."):ui("Rest your eyes, stretch, or get some water.")}</p>
      <div className="exam-break-countdown" role="timer" aria-label={ui("Break remaining")}>
        <svg className="exam-break-countdown__ring" viewBox="0 0 240 240" fill="none" aria-hidden="true">
          <circle className="exam-break-countdown__track" cx="120" cy="120" r="108" strokeWidth="5"/>
          <circle className="exam-break-countdown__progress" cx="120" cy="120" r="108" strokeWidth="5"
            pathLength="100" strokeDasharray="100" strokeDashoffset={100*(1-fraction)}
            strokeLinecap="round" transform="rotate(-90 120 120)"/>
        </svg>
        <div className="exam-break-countdown__face">
          {ready?<Check size={25} aria-hidden="true"/>:<Coffee size={25} aria-hidden="true"/>}
          <strong>{time}</strong>
          <span>{ready?ui("Break finished"):ui("Time remaining")}</span>
        </div>
      </div>
      <div className="exam-break-next">
        <div className="exam-break-next__icon"><Calculator size={25} strokeWidth={1.8} aria-hidden="true"/></div>
        <div className="exam-break-next__details">
          <span>{ui("UP NEXT")}</span>
          <h3>{next.title}</h3>
          <div className="exam-break-next__facts">
            <span><BookOpen size={15} aria-hidden="true"/>{next.count} {ui("questions")}</span>
            <span><Clock3 size={15} aria-hidden="true"/>{next.durationSeconds/60} {ui("minutes")}</span>
          </div>
        </div>
        <ArrowRight className="exam-break-next__arrow" size={19} aria-hidden="true"/>
      </div>
      <div className="exam-break-controls">
        <button type="button" className="btn primary exam-break-continue" disabled={busy||!ready} onClick={onContinue}>
          {busy?ui("Starting Math…"):ui("Continue to Math")}
          {ready?<ArrowRight size={19} aria-hidden="true"/>:<LockKeyhole size={17} aria-hidden="true"/>}
        </button>
        <p role="status">{ready?ui("Your Math timer has not started."):ui("Continue unlocks when your break ends. Your Math timer will not start automatically.")}</p>
      </div>
    </div>
  </section>;
}
