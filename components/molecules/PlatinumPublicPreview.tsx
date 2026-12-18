"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Calculator, CheckCircle2, Clock3, FileText, Flag, GraduationCap, LockKeyhole, School, ShieldCheck, Users } from "lucide-react";
import { PlatinumPreviewFrame } from "./PlatinumPreviewFrame";
import { PUBLIC_PAGES, type PublicPageKey } from "@/features/marketing/publicContent";
import { LAUNCH_PAGES, type LaunchPage } from "@/features/marketing/launchContent";
import styles from "@/components/templates/PlatinumLanding.module.css";

type Choice = { label: string; value: string };
function Choices({ label, items, value, onChange }: { label: string; items: readonly Choice[]; value: string; onChange: (value: string) => void }) {
  return <div className={styles.choices} role="group" aria-label={label}>
    {items.map(item => <button key={item.value} type="button" aria-pressed={value === item.value} onClick={() => onChange(item.value)}>{item.label}</button>)}
  </div>;
}
function Metric({ value, label }: { value: string; label: string }) {
  return <div className={styles.previewMetric}><strong>{value}</strong><span>{label}</span></div>;
}
function ExampleNote({ children = "Example only · No account needed" }: { children?: ReactNode }) {
  return <span>{typeof children==="string"?children:children}</span>;
}

function ExamPreview() {
  const [section, setSection] = useState("rw");
  const [flagged, setFlagged] = useState(false);
  const reading = section === "rw";
  return <PlatinumPreviewFrame title="Explore the exam" description="Switch sections and try the review flag." footer={<><ExampleNote/><Link href="#exam-workspace">Exam controls <ArrowRight size={13} aria-hidden="true"/></Link></>}>
    <Choices label="Exam section" items={[{label:"Reading & Writing",value:"rw"},{label:"Math",value:"math"}]} value={section} onChange={value=>{setSection(value);setFlagged(false);}}/>
    <div className={styles.previewMetrics}>
      <Metric value={reading ? "27" : "22"} label="Questions per module"/>
      <Metric value={reading ? "32 min" : "35 min"} label="Time per module"/>
    </div>
    <div className={styles.previewInset}>
      <div className={styles.demoTop}><strong>{reading ? "Reading & Writing" : "Math"} · Module 1</strong><Clock3 size={16} aria-hidden="true"/></div>
      <p>{reading ? "Short passages, evidence and grammar." : "Multiple-choice and numeric-entry questions."}</p>
      <button type="button" className={styles.previewAction} aria-pressed={flagged} onClick={()=>setFlagged(!flagged)}><Flag size={15} aria-hidden="true"/>{flagged ? "Remove review flag" : "Flag for review"}</button>
      <p className={styles.feedback} role="status">{flagged ? "Example question marked for review." : "No example question flagged."}</p>
    </div>
  </PlatinumPreviewFrame>;
}

const tasks = ["Practice a topic","Review a missed question","Plan the next session"];
function StudentPreview() {
  const [done,setDone] = useState<boolean[]>([false,false,false]);
  const count = done.filter(Boolean).length;
  return <PlatinumPreviewFrame title="Build a study routine" description="Try completing a sample study checklist." footer={<><ExampleNote/><Link href="#student-routine">Study planner <ArrowRight size={13} aria-hidden="true"/></Link></>}>
    <div className={styles.demoTop}><strong>Your sample checklist</strong><span role="status">{count} of 3 complete</span></div>
    <div className={styles.progress} aria-hidden="true"><i style={{width:count/3*100+"%"}}/></div>
    <div className={styles.previewStack}>{tasks.map((task,index)=><label className={styles.task} key={task}><input type="checkbox" checked={done[index]} onChange={event=>{const checked=event.target.checked;setDone(previous=>previous.map((value,i)=>i===index?checked:value));}}/><span>{task}</span>{done[index]&&<CheckCircle2 size={15} aria-hidden="true"/>}</label>)}</div>
    <p className={styles.previewHint}>Your sample progress is not saved to an account.</p>
  </PlatinumPreviewFrame>;
}

function TeacherPreview() {
  const [topic,setTopic] = useState("Algebra");
  const [count,setCount] = useState("10");
  return <PlatinumPreviewFrame title="Build a sample assignment" description="Choose a topic and question count to see the assignment outline." footer={<><ExampleNote/><Link href="#teacher-authoring">Classroom tools <ArrowRight size={13} aria-hidden="true"/></Link></>}>
    <div className={styles.previewFields}>
      <label>Practice topic<select value={topic} onChange={event=>setTopic(event.target.value)}>{["Algebra","Evidence","Grammar"].map(value=><option key={value} value={value}>{value}</option>)}</select></label>
      <label>Sample question count<select value={count} onChange={event=>setCount(event.target.value)}>{["5","10","15"].map(value=><option key={value}>{value}</option>)}</select></label>
    </div>
    <div className={styles.previewInset} role="status"><div className={styles.demoTop}><strong><BookOpen size={15} aria-hidden="true"/> Assignment outline</strong><span>Draft example</span></div><h3>{topic} practice</h3><p>{count} questions · Choose your due date in the real workspace.</p><div className={styles.previewHint}>No assignment is created or sent.</div></div>
  </PlatinumPreviewFrame>;
}

function FamilyPreview() {
  const [role,setRole] = useState("parent");
  const parent = role === "parent";
  return <PlatinumPreviewFrame title="Understand approved access" description="Explore what each connected role can manage." footer={<><ExampleNote>Illustration · No access is granted</ExampleNote><Link href={parent?"#parent-linking":"#center-operations"}>Permission details <ArrowRight size={13} aria-hidden="true"/></Link></>}>
    <Choices label="Connected role" items={[{label:"Parent",value:"parent"},{label:"Learning center",value:"center"}]} value={role} onChange={setRole}/>
    <div className={styles.previewInset}>
      <div className={styles.demoTop}><strong>{parent?"Student approval":"Instructor and classroom approval"}</strong><ShieldCheck size={17} aria-hidden="true"/></div>
      <div className={styles.previewStack}>
        {(parent?[["Shared SAT progress","Student approval"],["Assignment details","Separate consent"],["Private answers and notes","Not shared"]]:[["Instructor connection","Instructor approval"],["Classroom operations","Classroom approval"],["Learner records","Preserved when access is revoked"]]).map(([label,status])=><div className={`${styles.previewRow} ${styles.permissionRow}`} key={label}><LockKeyhole size={16} aria-hidden="true"/><strong>{label}</strong><span>{status}</span></div>)}
      </div>
    </div>
    <p className={styles.previewHint}>{parent?"A student can decline or revoke a parent connection.":"Classroom access is approved separately for each classroom."}</p>
  </PlatinumPreviewFrame>;
}

function ResourcePreview() {
  const [skill,setSkill] = useState("math");
  const [answer,setAnswer] = useState<string|null>(null);
  const math=skill==="math";
  return <PlatinumPreviewFrame title="Try a skill check" description="Choose a subject and try an original example question." footer={<><ExampleNote/><Link href={math?"#math-domains":"#rw-domains"}>Explore the topic <ArrowRight size={13} aria-hidden="true"/></Link></>}>
    <Choices label="Skill check subject" items={[{label:"Math",value:"math"},{label:"Reading & Writing",value:"rw"}]} value={skill} onChange={value=>{setSkill(value);setAnswer(null);}}/>
    <div className={styles.previewInset}>
      <div className={styles.demoTop}><strong>{math?"Solve for x":"Choose the correct verb"}</strong>{math?<Calculator size={16} aria-hidden="true"/>:<BookOpen size={16} aria-hidden="true"/>}</div>
      <div className={styles.equation} dir="ltr" lang="en">{math?"2x + 6 = 14":"The students ___ reviewing."}</div>
      <Choices label="Example answer" items={(math?["3","4","5"]:["is","are","was"]).map(value=>({label:value,value}))} value={answer??""} onChange={setAnswer}/>
      <p role="status" className={styles.feedback}>{answer===null?"Select an answer.":answer===(math?"4":"are")?<><strong>Correct!</strong> {math?"Subtract 6, then divide by 2.":"The plural subject takes the verb are."}</>:<><strong>Try again.</strong> {math?"Isolate the variable.":"Check subject–verb agreement."}</>}</p>
    </div>
  </PlatinumPreviewFrame>;
}

function AboutPreview() {
  const [role,setRole] = useState<"students"|"teachers"|"families">("students");
  const Icon=role==="students"?GraduationCap:role==="teachers"?School:Users;
  const page=PUBLIC_PAGES[role];
  return <PlatinumPreviewFrame title="Find your workspace" description="Discover how SAT Studio supports different roles." footer={<><ExampleNote>Explore public features</ExampleNote><Link href={"/"+role}>Explore {page.navLabel} <ArrowRight size={13} aria-hidden="true"/></Link></>}>
    <Choices label="Workspace role" items={[{label:"Students",value:"students"},{label:"Teachers",value:"teachers"},{label:"Families & centers",value:"families"}]} value={role} onChange={value=>setRole(value as typeof role)}/>
    <div className={styles.previewInset}><div className={styles.demoTop}><strong>{page.navLabel}</strong><Icon size={18} aria-hidden="true"/></div><h3>{page.title}</h3><p>{page.lead}</p><div className={styles.previewStack}>{page.sections.map(section=><Link className={styles.previewRow} key={section.id} href={"/"+role+"#"+section.id}><FileText size={15} aria-hidden="true"/><strong>{section.title}</strong><ArrowRight size={13} aria-hidden="true"/></Link>)}</div></div>
  </PlatinumPreviewFrame>;
}

function PricingPreview() {
  const [pass,setPass]=useState("standard");
  const plus=pass==="plus";
  const offer=LAUNCH_PAGES.pricing.sections[plus?1:0];
  return <PlatinumPreviewFrame title="Explore planned passes" description="Compare the review allowance and term before launch." label="Planned pricing" footer={<><ExampleNote>Checkout remains closed</ExampleNote><Link href="#planned-passes">Full comparison <ArrowRight size={13} aria-hidden="true"/></Link></>}>
    <Choices label="Planned feedback pass" items={[{label:"Feedback Pass",value:"standard"},{label:"Feedback Pass Plus",value:"plus"}]} value={pass} onChange={setPass}/>
    <div className={styles.previewMetrics}><Metric value={plus?"Three reviews":"One review"} label="Included"/><Metric value={plus?"90 days":"30 days"} label="Pass term"/></div>
    <div className={styles.previewInset} role="status"><h3>{plus?"3 written reviews":"1 written review"}</h3><p>{offer.body}</p><div className={styles.previewRow}><LockKeyhole size={16} aria-hidden="true"/><strong>One-time purchase</strong><span>No automatic renewal</span></div></div>
    <p className={styles.previewHint}>No purchase can be made from this preview.</p>
  </PlatinumPreviewFrame>;
}

function PolicyPreview({ pageKey }: { pageKey: Exclude<LaunchPage,"pricing"> }) {
  const page=LAUNCH_PAGES[pageKey];
  return <PlatinumPreviewFrame title="Find the information you need" description="Open any section to read the full policy text." label="Document guide" footer={<><ExampleNote>Full wording below</ExampleNote><Link href="/help#contact-support">Contact support <ArrowRight size={13} aria-hidden="true"/></Link></>}>
    <div className={styles.previewStack}>{page.sections.map((section,index)=><a className={styles.previewRow} key={section.title} href={"#policy-"+(index+1)}><FileText size={17} aria-hidden="true"/><strong>{section.title}</strong><ArrowRight size={14} aria-hidden="true"/></a>)}</div>
  </PlatinumPreviewFrame>;
}

export function PlatinumPublicPreview({pageKey}:{pageKey:PublicPageKey|LaunchPage}) {
  switch(pageKey){
    case "digital-sat":return <ExamPreview/>;
    case "students":return <StudentPreview/>;
    case "teachers":return <TeacherPreview/>;
    case "families":return <FamilyPreview/>;
    case "resources":return <ResourcePreview/>;
    case "about":return <AboutPreview/>;
    case "pricing":return <PricingPreview/>;
    default:return <PolicyPreview pageKey={pageKey}/>;
  }
}
