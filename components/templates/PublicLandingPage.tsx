"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { BrandMark } from "@/components/atoms/HybridBrand";
import { useState } from "react";

import {
  ArrowRight,
  BookOpen,
  Calculator,
  Coffee,
  CalendarDays,
  Clock3,
  CheckCircle2,
  GraduationCap,
  Layers,
  LockKeyhole,
  Target,
} from "lucide-react";
import { PublicWebsiteHeader } from "@/components/organisms/PublicWebsiteHeader";
import { PublicWebsiteFooter } from "@/components/organisms/PublicWebsiteFooter";
import { VisualFeatureCard } from "@/components/molecules/PublicVisual";
import styles from "./PlatinumLanding.module.css";
import { HOME_FEATURES, PUBLIC_HEROES } from "@/features/marketing/publicVisualContent";

type PublicLandingPageProps = {
  onSignIn: () => void;
  onRegister: () => void;
};

const formatModules = [
  { icon: BookOpen, title: "Reading & Writing 1", questions: "27 questions", time: "32 min" },
  { icon: BookOpen, title: "Reading & Writing 2", questions: "27 questions", time: "32 min" },
  { icon: Coffee, title: "Scheduled break", questions: "Before Math", time: "10 min", isBreak: true },
  { icon: Calculator, title: "Math 1", questions: "22 questions", time: "35 min" },
  { icon: Calculator, title: "Math 2", questions: "22 questions", time: "35 min" },
];

const tools = [
  { id: "practice", label: "Practice", icon: Target, href: "/students" },
  { id: "exam", label: "Exam", icon: Clock3, href: "/digital-sat" },
  { id: "plan", label: "Plan", icon: CalendarDays, href: "/students#student-routine" },
] as const;
const exampleTasks = ["Review algebra mistakes", "Practice reading and writing", "Try a timed module"];

function StudyPreview() {
  const { t: ui } = useInterfaceLanguage();
  const [active, setActive] = useState<(typeof tools)[number]["id"]>("practice");
  const [answer, setAnswer] = useState<number | null>(null);
  const [tasks, setTasks] = useState([false, false, false]);
  const count = tasks.filter(Boolean).length;
  return (
    <section className={styles.stage} data-platinum-surface="card" aria-label={ui("Interactive study preview")}>
      <div className={styles.stageInner}>
        <div className={styles.windowBar}>
          <span className={styles.windowTitle}><BrandMark size={19} /> SAT Studio</span>
          <span>{ui("Interactive preview")}</span>
          <span className={styles.windowDots} aria-hidden="true"><i/><i/><i/></span>
        </div>
        <div className={styles.preview}>
          <h2>{ui("Try a study session")}</h2>
          <p>{ui("Explore an example before creating an account.")}</p>
          <div className={styles.tabs} role="group" aria-label={ui("Study preview tools")}>
            {tools.map(({id,label,icon:Icon}) => <button key={id} type="button" aria-pressed={active===id} onClick={()=>setActive(id)}><Icon size={15} aria-hidden="true"/>{ui(label)}</button>)}
          </div>
          <div className={styles.demo}>
            {active === "practice" && <>
              <div className={styles.demoTop}><strong>{ui("Math · Algebra")}</strong><span>{ui("Example question")}</span></div>
              <div className={styles.equation} dir="ltr">3x + 5 = 17</div>
              <div className={styles.answers} role="group" aria-label={ui("Choose the value of x")}>
                {[3,4,5,6].map((value,i)=><button className={styles.answer} key={value} type="button" aria-pressed={answer===value} onClick={()=>setAnswer(value)}><span className={styles.answerLetter} aria-hidden="true">{"ABCD"[i]}</span><span>{value}</span></button>)}
              </div>
              <p role="status" className={styles.feedback}>{answer===null?ui("Choose the value of x to check your answer."):answer===4?<><strong>{ui("Correct!")}</strong> {ui("Subtract 5, then divide 12 by 3.")}</>:<><strong>{ui("Try again.")}</strong> {ui("Subtract 5 from both sides first.")}</>}</p>
            </>}
            {active === "exam" && <>
              <div className={styles.demoTop}><strong>{ui("Full practice exam")}</strong><span>{ui("134 min of testing")}</span></div>
              <div className={styles.demoExam}>{formatModules.slice(0,2).map(m=><div key={m.title}><span>{ui(m.title)}</span><strong>{ui(m.time)}</strong><small>{ui(m.questions)}</small></div>)}</div>
              <div className={styles.break}><Coffee size={14} aria-hidden="true"/> {ui("10-minute scheduled break")}</div>
              <div className={styles.demoExam}>{formatModules.slice(3).map(m=><div key={m.title}><span>{ui(m.title)}</span><strong>{ui(m.time)}</strong><small>{ui(m.questions)}</small></div>)}</div>
            </>}
            {active === "plan" && <>
              <div className={styles.demoTop}><strong>{ui("Example study plan")}</strong><span role="status">{count} {ui("of 3 complete")}</span></div>
              <div className={styles.progress} aria-hidden="true"><i style={{width:(count/3*100)+"%"}}/></div>
              {exampleTasks.map((task,i)=><label className={styles.task} key={task}><input type="checkbox" checked={tasks[i]} onChange={event=>{const checked=event.target.checked;setTasks(previous=>previous.map((value,j)=>j===i?checked:value));}}/><span>{ui(task)}</span>{tasks[i]&&<CheckCircle2 size={15} aria-hidden="true"/>}</label>)}
              <p className={styles.feedback}>{ui("This sample checklist is not saved to an account.")}</p>
            </>}
          </div>
        </div>
        <div className={styles.previewFoot}><span>{ui("Example only · No account needed")}</span><a href={tools.find(tool=>tool.id===active)!.href}>{ui("Explore this tool")} <ArrowRight size={13} aria-hidden="true"/></a></div>
      </div>
    </section>
  );
}

export function PublicLandingPage({
  onSignIn,
  onRegister,
}: PublicLandingPageProps) {
  const { t: ui, language: pageLanguage } = useInterfaceLanguage();
  return (
    <div className="public-landing public-home" {...pageLanguage} id="home">
      <a className="public-skip" href="#public-main">{ui("Skip to main content")}</a>
      <PublicWebsiteHeader onSignIn={onSignIn} onRegister={onRegister} />
      <main id="public-main" tabIndex={-1}>
        <div className={styles.heroShell}>
          <section className={"public-main " + styles.hero} aria-labelledby="public-hero-title">
            <div className={styles.copy}>
              <p className={styles.eyebrow}><GraduationCap size={16} aria-hidden="true"/> {ui("Your Digital SAT workspace")}</p>
              <h1 id="public-hero-title">
                {ui("Plan your next")} <span>{ui("SAT study session.")}</span>
              </h1>
              <p>
                {ui("Try a timed exam or practice one skill. Review the questions you missed and add a follow-up task to your study plan.")}
              </p>
              <div className={styles.actions}>
                <button type="button" className="public-button public-button--primary public-button--large" onClick={onRegister}>
                  {ui("Create an account")} <ArrowRight size={18} aria-hidden="true" />
                </button>
                <a href="/digital-sat" className="public-button public-button--outline public-button--large">
                  {ui("Explore the Digital SAT")}
                </a>
              </div>
              <div className={styles.micro}><span><CheckCircle2 size={15} aria-hidden="true"/> {ui("Focused practice")}</span><span><LockKeyhole size={15} aria-hidden="true"/> {ui("Personal study records")}</span></div>
            </div>

            <StudyPreview />
          </section>
        </div>

        <div className="public-main">
          <section className={styles.section} id="digital-sat" aria-labelledby="public-digital-title">
            <div className={styles.statStrip} data-platinum-surface="card" aria-label={ui("Digital SAT full practice format")}>{[["98","Questions"],["4","Timed modules"],["134 min","Testing time"]].map(([value,label])=><div className={styles.stat} key={label}><strong>{ui(value)}</strong><span>{ui(label)}</span></div>)}</div>
            <div className={styles.lead}>
              <div>
                <span className={styles.eyebrow}>{ui("01 / Exam format")}</span><h2 id="public-digital-title">{ui("Practice the Digital SAT format")}</h2>
                <p>{ui("Use the question map to flag answers for review, then take a scheduled break before Math.")}</p>
              </div>
              <a className="public-text-link" href="/digital-sat">
                {ui("See the exam format")} <ArrowRight size={17} aria-hidden="true" />
              </a>
            </div>
            <ol className={styles.exam}>
              {formatModules.map(({ icon: Icon, title, questions, time, isBreak }, index) => (
                <li className={isBreak ? styles.breakModule : undefined} key={title}>
                  <div className={styles.examIndex}>
                    <Icon size={19} aria-hidden="true" />
                    <span>{isBreak ? ui("Break") : String(index < 2 ? index + 1 : index).padStart(2, "0")}</span>
                  </div>
                  <strong>{ui(time)}</strong>
                  <h3>{ui(title)}</h3>
                  <p>{ui(questions)}</p>
                </li>
              ))}
            </ol>
            <p className={styles.note}>
              {ui("SAT Studio reports practice accuracy. College Board issues official SAT scores.")}
            </p>
          </section>

          <section className={styles.section} id="students" aria-labelledby="public-student-title">
            <div className={styles.lead}>
              <div>
                <span className={styles.eyebrow}>{ui("02 / Study tools")}</span><h2 id="public-student-title">{ui("From practice to a plan")}</h2>
                <p>{ui("Choose your study days, preview the suggested tasks, then add them to your calendar.")}</p>
              </div>
              <a href="/students" className="public-text-link">
                {ui("Explore student tools")} <ArrowRight size={17} aria-hidden="true" />
              </a>
            </div>
            <p className={styles.note}>{ui("The examples below show how the tools work.")}</p>
            <div className={styles.bento}>
              {HOME_FEATURES.map((feature) => <div key={feature.title}><VisualFeatureCard {...feature}/></div>)}
            </div>
          </section>

          <section className={styles.section} aria-labelledby="public-audience-title">
            <div className={styles.lead}>
              <div><span className={styles.eyebrow}>{ui("03 / Connected learning")}</span><h2 id="public-audience-title">{ui("Study with support")}</h2><p>{ui("You control family access. Classwork stays separate from your own practice.")}</p></div>
            </div>
            <div className={styles.audience}>
              <div id="teachers">
                <VisualFeatureCard title={ui("For instructors")} body="Manage your classrooms, build assignments, and give students feedback." feature={{ category: "Instructor workspace", visual: PUBLIC_HEROES.teachers.visual, action: { label: "Explore instructor tools", href: "/teachers" } }} />
              </div>
              <div id="families">
                <VisualFeatureCard title={ui("For parents and learning centers")} body="Parents follow student-approved progress. Learning centers coordinate with instructors and manage approved classrooms." feature={{ category: "Connected learning", visual: PUBLIC_HEROES.families.visual, action: { label: "See how access works", href: "/families" } }} />
              </div>
            </div>
          </section>

          <section className={styles.end} data-platinum-surface="card" id="resources" aria-labelledby="public-resources-title">
            <div>
              <h2 id="public-resources-title">{ui("About SAT Studio")}</h2>
              <p>{ui("SAT Studio is an independent study workspace for Digital SAT practice, planning and classroom learning.")}</p>
            </div>
            <div className={styles.endLinks}>
              <a href="/about"><ArrowRight size={18} aria-hidden="true"/><span>{ui("How SAT Studio works")}</span><ArrowRight size={15} aria-hidden="true"/></a>
              <a href="/resources"><BookOpen size={18} aria-hidden="true"/><span>{ui("Browse study resources")}</span><ArrowRight size={15} aria-hidden="true"/></a>
              <a href="/help"><Layers size={18} aria-hidden="true"/><span>{ui("Search help guides")}</span><ArrowRight size={15} aria-hidden="true"/></a>
            </div>
          </section>
        </div>
      </main>
      <PublicWebsiteFooter />
    </div>
  );
}
