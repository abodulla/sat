"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Calculator, CheckCircle2, Clock3, FileText, Flag, GraduationCap, LockKeyhole, School, ShieldCheck, Users } from "lucide-react";
import { PlatinumPreviewFrame } from "./PlatinumPreviewFrame";
import { PUBLIC_PAGES, type PublicPageKey } from "@/features/marketing/publicContent";
import { LAUNCH_PAGES, type LaunchPage } from "@/features/marketing/launchContent";
import styles from "@/components/templates/PlatinumLanding.module.css";

type Choice = { label: string; value: string };
function Choices({ label, items, value, onChange }: { label: string; items: readonly Choice[]; value: string; onChange: (value: string) => void }) {
  const {t:ui}=useInterfaceLanguage();
  return <div className={styles.choices} role="group" aria-label={ui(label)}>
    {items.map(item => <button key={item.value} type="button" aria-pressed={value === item.value} onClick={() => onChange(item.value)}>{ui(item.label)}</button>)}
  </div>;
}
function Metric({ value, label }: { value: string; label: string }) {
  const {t:ui}=useInterfaceLanguage();
  return <div className={styles.previewMetric}><strong>{ui(value)}</strong><span>{ui(label)}</span></div>;
}
function ExampleNote({ children = "Example only · No account needed" }: { children?: ReactNode }) {
  const {t:ui}=useInterfaceLanguage();
  return <span>{typeof children==="string"?ui(children):children}</span>;
}

function ExamPreview() {
  const { t: ui } = useInterfaceLanguage();
  const [section, setSection] = useState("rw");
  const [flagged, setFlagged] = useState(false);
  const reading = section === "rw";
  return <PlatinumPreviewFrame title={ui("Explore the exam")} description="Switch sections and try the review flag." footer={<><ExampleNote/><Link href="#exam-workspace">{ui("Exam controls")} <ArrowRight size={13} aria-hidden="true"/></Link></>}>
    <Choices label="Exam section" items={[{label:"Reading & Writing",value:"rw"},{label:"Math",value:"math"}]} value={section} onChange={value=>{setSection(value);setFlagged(false);}}/>
    <div className={styles.previewMetrics}>
      <Metric value={reading ? "27" : "22"} label="Questions per module"/>
      <Metric value={reading ? "32 min" : "35 min"} label="Time per module"/>
    </div>
    <div className={styles.previewInset}>
      <div className={styles.demoTop}><strong>{reading ? ui("Reading & Writing") : ui("Math")} {ui("· Module 1")}</strong><Clock3 size={16} aria-hidden="true"/></div>
      <p>{reading ? ui("Short passages, evidence and grammar.") : ui("Multiple-choice and numeric-entry questions.")}</p>
      <button type="button" className={styles.previewAction} aria-pressed={flagged} onClick={()=>setFlagged(!flagged)}><Flag size={15} aria-hidden="true"/>{flagged ? ui("Remove review flag") : ui("Flag for review")}</button>
      <p className={styles.feedback} role="status">{flagged ? ui("Example question marked for review.") : ui("No example question flagged.")}</p>
    </div>
  </PlatinumPreviewFrame>;
}

const tasks = ["Practice a topic","Review a missed question","Plan the next session"];
function StudentPreview() {
  const { t: ui } = useInterfaceLanguage();
  const [done,setDone] = useState<boolean[]>([false,false,false]);
  const count = done.filter(Boolean).length;
  return <PlatinumPreviewFrame title={ui("Build a study routine")} description="Try completing a sample study checklist." footer={<><ExampleNote/><Link href="#student-routine">{ui("Study planner")} <ArrowRight size={13} aria-hidden="true"/></Link></>}>
    <div className={styles.demoTop}><strong>{ui("Your sample checklist")}</strong><span role="status">{count} {ui("of 3 complete")}</span></div>
    <div className={styles.progress} aria-hidden="true"><i style={{width:count/3*100+"%"}}/></div>
    <div className={styles.previewStack}>{tasks.map((task,index)=><label className={styles.task} key={task}><input type="checkbox" checked={done[index]} onChange={event=>{const checked=event.target.checked;setDone(previous=>previous.map((value,i)=>i===index?checked:value));}}/><span>{ui(task)}</span>{done[index]&&<CheckCircle2 size={15} aria-hidden="true"/>}</label>)}</div>
    <p className={styles.previewHint}>{ui("Your sample progress is not saved to an account.")}</p>
  </PlatinumPreviewFrame>;
}

function TeacherPreview() {
  const { t: ui } = useInterfaceLanguage();
  const [topic,setTopic] = useState("Algebra");
  const [count,setCount] = useState("10");
  return <PlatinumPreviewFrame title={ui("Build a sample assignment")} description="Choose a topic and question count to see the assignment outline." footer={<><ExampleNote/><Link href="#teacher-authoring">{ui("Classroom tools")} <ArrowRight size={13} aria-hidden="true"/></Link></>}>
    <div className={styles.previewFields}>
      <label>{ui("Practice topic")}<select value={topic} onChange={event=>setTopic(event.target.value)}>{["Algebra","Evidence","Grammar"].map(value=><option key={value} value={value}>{ui(value)}</option>)}</select></label>
      <label>{ui("Sample question count")}<select value={count} onChange={event=>setCount(event.target.value)}>{["5","10","15"].map(value=><option key={value}>{value}</option>)}</select></label>
    </div>
    <div className={styles.previewInset} role="status"><div className={styles.demoTop}><strong><BookOpen size={15} aria-hidden="true"/> {ui("Assignment outline")}</strong><span>{ui("Draft example")}</span></div><h3>{ui(topic)} {ui("practice")}</h3><p>{count} {ui("questions · Choose your due date in the real workspace.")}</p><div className={styles.previewHint}>{ui("No assignment is created or sent.")}</div></div>
  </PlatinumPreviewFrame>;
}

function FamilyPreview() {
  const { t: ui } = useInterfaceLanguage();
  const [role,setRole] = useState("parent");
  const parent = role === "parent";
  return <PlatinumPreviewFrame title={ui("Understand approved access")} description="Explore what each connected role can manage." footer={<><ExampleNote>{ui("Illustration · No access is granted")}</ExampleNote><Link href={parent?"#parent-linking":"#center-operations"}>{ui("Permission details")} <ArrowRight size={13} aria-hidden="true"/></Link></>}>
    <Choices label="Connected role" items={[{label:"Parent",value:"parent"},{label:"Learning center",value:"center"}]} value={role} onChange={setRole}/>
    <div className={styles.previewInset}>
      <div className={styles.demoTop}><strong>{parent?ui("Student approval"):ui("Instructor and classroom approval")}</strong><ShieldCheck size={17} aria-hidden="true"/></div>
      <div className={styles.previewStack}>
        {(parent?[["Shared SAT progress","Student approval"],["Assignment details","Separate consent"],["Private answers and notes","Not shared"]]:[["Instructor connection","Instructor approval"],["Classroom operations","Classroom approval"],["Learner records","Preserved when access is revoked"]]).map(([label,status])=><div className={`${styles.previewRow} ${styles.permissionRow}`} key={label}><LockKeyhole size={16} aria-hidden="true"/><strong>{ui(label)}</strong><span>{ui(status)}</span></div>)}
      </div>
    </div>
    <p className={styles.previewHint}>{parent?ui("A student can decline or revoke a parent connection."):ui("Classroom access is approved separately for each classroom.")}</p>
  </PlatinumPreviewFrame>;
}

function ResourcePreview() {
  const { t: ui } = useInterfaceLanguage();
  const [skill,setSkill] = useState("math");
  const [answer,setAnswer] = useState<string|null>(null);
  const math=skill==="math";
  return <PlatinumPreviewFrame title={ui("Try a skill check")} description="Choose a subject and try an original example question." footer={<><ExampleNote/><Link href={math?"#math-domains":"#rw-domains"}>{ui("Explore the topic")} <ArrowRight size={13} aria-hidden="true"/></Link></>}>
    <Choices label="Skill check subject" items={[{label:"Math",value:"math"},{label:"Reading & Writing",value:"rw"}]} value={skill} onChange={value=>{setSkill(value);setAnswer(null);}}/>
    <div className={styles.previewInset}>
      <div className={styles.demoTop}><strong>{math?ui("Solve for x"):ui("Choose the correct verb")}</strong>{math?<Calculator size={16} aria-hidden="true"/>:<BookOpen size={16} aria-hidden="true"/>}</div>
      <div className={styles.equation} dir="ltr" lang="en">{math?"2x + 6 = 14":"The students ___ reviewing."}</div>
      <Choices label="Example answer" items={(math?["3","4","5"]:["is","are","was"]).map(value=>({label:value,value}))} value={answer??""} onChange={setAnswer}/>
      <p role="status" className={styles.feedback}>{answer===null?ui("Select an answer."):answer===(math?"4":"are")?<><strong>{ui("Correct!")}</strong> {math?ui("Subtract 6, then divide by 2."):ui("The plural subject takes the verb are.")}</>:<><strong>{ui("Try again.")}</strong> {math?ui("Isolate the variable."):ui("Check subject–verb agreement.")}</>}</p>
    </div>
  </PlatinumPreviewFrame>;
}

function AboutPreview() {
  const { t: ui } = useInterfaceLanguage();
  const [role,setRole] = useState<"students"|"teachers"|"families">("students");
  const Icon=role==="students"?GraduationCap:role==="teachers"?School:Users;
  const page=PUBLIC_PAGES[role];
  return <PlatinumPreviewFrame title={ui("Find your workspace")} description="Discover how SAT Studio supports different roles." footer={<><ExampleNote>{ui("Explore public features")}</ExampleNote><Link href={"/"+role}>{ui("Explore")} {ui(page.navLabel)} <ArrowRight size={13} aria-hidden="true"/></Link></>}>
    <Choices label="Workspace role" items={[{label:"Students",value:"students"},{label:"Teachers",value:"teachers"},{label:"Families & centers",value:"families"}]} value={role} onChange={value=>setRole(value as typeof role)}/>
    <div className={styles.previewInset}><div className={styles.demoTop}><strong>{ui(page.navLabel)}</strong><Icon size={18} aria-hidden="true"/></div><h3>{ui(page.title)}</h3><p>{ui(page.lead)}</p><div className={styles.previewStack}>{page.sections.map(section=><Link className={styles.previewRow} key={section.id} href={"/"+role+"#"+section.id}><FileText size={15} aria-hidden="true"/><strong>{ui(section.title)}</strong><ArrowRight size={13} aria-hidden="true"/></Link>)}</div></div>
  </PlatinumPreviewFrame>;
}

function PricingPreview() {
  const { t: ui } = useInterfaceLanguage();
  const [pass,setPass]=useState("standard");
  const plus=pass==="plus";
  const offer=LAUNCH_PAGES.pricing.sections[plus?1:0];
  return <PlatinumPreviewFrame title={ui("Explore planned passes")} description="Compare the review allowance and term before launch." label="Planned pricing" footer={<><ExampleNote>{ui("Checkout remains closed")}</ExampleNote><Link href="#planned-passes">{ui("Full comparison")} <ArrowRight size={13} aria-hidden="true"/></Link></>}>
    <Choices label="Planned feedback pass" items={[{label:"Feedback Pass",value:"standard"},{label:"Feedback Pass Plus",value:"plus"}]} value={pass} onChange={setPass}/>
    <div className={styles.previewMetrics}><Metric value={plus?"Three reviews":"One review"} label="Included"/><Metric value={plus?"90 days":"30 days"} label="Pass term"/></div>
    <div className={styles.previewInset} role="status"><h3>{plus?ui("3 written reviews"):ui("1 written review")}</h3><p>{ui(offer.body)}</p><div className={styles.previewRow}><LockKeyhole size={16} aria-hidden="true"/><strong>{ui("One-time purchase")}</strong><span>{ui("No automatic renewal")}</span></div></div>
    <p className={styles.previewHint}>{ui("No purchase can be made from this preview.")}</p>
  </PlatinumPreviewFrame>;
}

function PolicyPreview({ pageKey }: { pageKey: Exclude<LaunchPage,"pricing"> }) {
  const { t: ui } = useInterfaceLanguage();
  const page=LAUNCH_PAGES[pageKey];
  return <PlatinumPreviewFrame title={ui("Find the information you need")} description="Open any section to read the full policy text." label="Document guide" footer={<><ExampleNote>{ui("Full wording below")}</ExampleNote><Link href="/help#contact-support">{ui("Contact support")} <ArrowRight size={13} aria-hidden="true"/></Link></>}>
    <div className={styles.previewStack}>{page.sections.map((section,index)=><a className={styles.previewRow} key={section.title} href={"#policy-"+(index+1)}><FileText size={17} aria-hidden="true"/><strong>{ui(section.title)}</strong><ArrowRight size={14} aria-hidden="true"/></a>)}</div>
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
