"use client";

import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BrainCircuit,
  CalendarDays,
  ChartNoAxesCombined,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  FileCheck2,
  Flag,
  GraduationCap,
  Layers3,
  LayoutDashboard,
  LockKeyhole,
  Menu,
  School,
  ShieldCheck,
  Sparkles,
  Target,
  Users,
} from "lucide-react";
import { Brand } from "@/components/atoms/Brand";
import { ShowcaseMetric } from "@/components/molecules/ShowcaseMetric";
import {
  MEETING_WALKTHROUGH,
  SHOWCASE_QUESTIONS,
  SHOWCASE_SECTIONS,
  type ShowcaseSection,
} from "./showcaseContent";

const iconBySection = {
  overview: LayoutDashboard,
  student: GraduationCap,
  exam: FileCheck2,
  instructor: School,
  parent: Users,
  center: Layers3,
  admin: ShieldCheck,
} as const;

type TeacherPreviewTab = "classrooms" | "assignments" | "analytics";

function PreviewLabel({ planned = false }: { planned?: boolean }) {
  return (
    <span className={"showcase-preview-label" + (planned ? " is-planned" : "")}>
      {planned ? "PLANNED WORKFLOW · DESIGN PREVIEW" : "ILLUSTRATIVE UI PREVIEW · NO REAL ACCOUNT DATA"}
    </span>
  );
}

function Overview({ navigate }: { navigate: (section: ShowcaseSection) => void }) {
  return (
    <div className="showcase-page-content">
      <div className="showcase-hero">
        <span className="showcase-eyebrow"><Sparkles size={15} /> SAT STUDIO HYBRID V2</span>
        <h2>One connected place to prepare for the Digital SAT.</h2>
        <p>
          SAT Studio brings original practice, a dedicated exam experience, progress
          review and teacher support into a clearer learning journey. This meeting
          preview shows the approved product direction—not a live production system.
        </p>
        <div className="showcase-hero-actions">
          <button type="button" className="showcase-button showcase-button--primary" onClick={() => navigate("student")}>
            Explore student workspace <ArrowRight size={17} />
          </button>
          <button type="button" className="showcase-button showcase-button--outline" onClick={() => navigate("exam")}>
            View dedicated exam
          </button>
        </div>
      </div>
      <div className="showcase-metric-grid">
        <ShowcaseMetric icon={<BookOpen size={20} />} label="LEARN" value="Practice"
          description="Independent SAT-style questions organized by skill." />
        <ShowcaseMetric icon={<BrainCircuit size={20} />} label="UNDERSTAND" value="Mastery"
          description="Find why mistakes happen and choose targeted review." />
        <ShowcaseMetric icon={<CalendarDays size={20} />} label="ORGANIZE" value="Plan"
          description="Connect the next study task to evidence from previous work." />
        <ShowcaseMetric icon={<School size={20} />} label="COLLABORATE" value="Teach"
          description="Bring assignments, classrooms and feedback into one flow." />
      </div>
      <section className="showcase-panel">
        <div className="showcase-panel__heading">
          <div><span className="showcase-kicker">THE CONNECTED EXPERIENCE</span><h3>From a question to a useful next step</h3></div>
          <span className="showcase-tag">Workflow concept</span>
        </div>
        <div className="showcase-journey">
          {[
            ["01", "Answer", "Practice a targeted question"],
            ["02", "Understand", "Review the explanation"],
            ["03", "Improve", "Save a mistake and revisit"],
            ["04", "Measure", "Check a later attempt"],
          ].map(([number, title, detail]) => (
            <div className="showcase-journey__step" key={number}>
              <span>{number}</span><strong>{title}</strong><small>{detail}</small>
            </div>
          ))}
        </div>
      </section>
      <section className="showcase-panel">
        <div className="showcase-panel__heading">
          <div><span className="showcase-kicker">A SIMPLE FIVE-MINUTE PRESENTATION</span><h3>Meeting walkthrough</h3></div>
          <span className="showcase-tag">Presenter guide</span>
        </div>
        <div className="showcase-agenda">
          {MEETING_WALKTHROUGH.map((item) => (
            <article key={item.title}><span>{item.duration}</span><div><strong>{item.title}</strong><p>{item.detail}</p></div></article>
          ))}
        </div>
      </section>
    </div>
  );
}

function StudentPreview({ navigate }: { navigate: (section: ShowcaseSection) => void }) {
  const [taskDone, setTaskDone] = useState(false);
  return (
    <div className="showcase-page-content">
      <div className="showcase-section-heading"><PreviewLabel /><h2>Study with a clear next step.</h2>
        <p>Example student workspace: personal practice, reminders and meaningful review. No student account or score data is loaded here.</p></div>
      <div className="showcase-metric-grid showcase-metric-grid--three">
        <ShowcaseMetric icon={<Target size={20} />} label="YOUR DIRECTION" value="Set a goal"
          description="A real learner's target belongs to their own private profile." />
        <ShowcaseMetric icon={<BookOpen size={20} />} label="YOUR PRACTICE" value="Pick a skill"
          description="Choose Reading & Writing or Math, then narrow to a topic." />
        <ShowcaseMetric icon={<ChartNoAxesCombined size={20} />} label="YOUR PROGRESS" value="See your work"
          description="Only completed attempts contribute to real progress analytics." />
      </div>
      <div className="showcase-two-column">
        <section className="showcase-panel">
          <div className="showcase-panel__heading"><div><span className="showcase-kicker">TODAY'S PLAN</span><h3>Make the next session manageable</h3></div><span className="showcase-tag">Example task</span></div>
          <label className={"showcase-task"+(taskDone?" is-done":"")}>
            <input type="checkbox" checked={taskDone} onChange={e=>setTaskDone(e.target.checked)} />
            <span><strong>Review transitions</strong><small>Reading & Writing · Short targeted session</small></span>
          </label>
          <p className="showcase-note">{taskDone ? "Marked complete in this preview only. No student records were changed." : "Check the task to demonstrate a study-plan interaction."}</p>
          <button className="showcase-button showcase-button--outline" type="button" onClick={()=>navigate("exam")}>Try a question <ArrowRight size={16} /></button>
        </section>
        <section className="showcase-panel">
          <div className="showcase-panel__heading"><div><span className="showcase-kicker">MISTAKE-TO-MASTERY</span><h3>Understand, then retry</h3></div><BrainCircuit size={20} /></div>
          <div className="showcase-list">
            <div><span className="showcase-list__dot" /><div><strong>Identify the reason</strong><p>Concept, evidence choice, calculation or pacing.</p></div></div>
            <div><span className="showcase-list__dot" /><div><strong>Study the explanation</strong><p>Connect the missed question to the underlying skill.</p></div></div>
            <div><span className="showcase-list__dot" /><div><strong>Attempt a fresh question</strong><p>Return to the skill after review to check understanding.</p></div></div>
          </div>
        </section>
      </div>
      <section className="showcase-panel showcase-wide-panel">
        <div><span className="showcase-kicker">STUDENT TOOLS</span><h3>One study workspace, not six disconnected apps</h3>
          <p>Question Bank · Saved Questions · Vocabulary · Lessons · Study Calendar · AI Tutor · Analytics</p></div>
        <button type="button" className="showcase-button showcase-button--primary" onClick={()=>navigate("exam")}>Enter SAT exam <ArrowRight size={16} /></button>
      </section>
    </div>
  );
}

function ExamPreview() {
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [flagged, setFlagged] = useState<string[]>([]);
  const [showResults, setShowResults] = useState(false);
  const question = SHOWCASE_QUESTIONS[questionIndex];
  const correct = SHOWCASE_QUESTIONS.filter(q=>answers[q.id]===q.answerIndex).length;
  const toggleFlag=()=>setFlagged(current=>current.includes(question.id)?current.filter(id=>id!==question.id):[...current,question.id]);
  const reset=()=>{setQuestionIndex(0);setAnswers({});setFlagged([]);setShowResults(false);};
  return (
    <div className="showcase-page-content">
      <div className="showcase-section-heading"><PreviewLabel />
        <h2>A separate SAT examination experience.</h2>
        <p>This local, two-question interface demonstrates focus mode. The full application has a distinct server-backed exam engine with real timing and autosave.</p>
      </div>
      <section className="showcase-exam">
        <header className="showcase-exam__header">
          <div><span>INDEPENDENT SAT-STYLE PRACTICE</span><strong>{showResults?"Practice review":question.section}</strong></div>
          <div className="showcase-exam__timer"><Clock3 size={17} /><span>Untimed preview</span></div>
          <div className="showcase-exam__header-count">{showResults?"Review":`Question ${questionIndex+1} of ${SHOWCASE_QUESTIONS.length}`}</div>
        </header>
        {showResults ? (
          <div className="showcase-exam__results">
            <CheckCircle2 size={40} />
            <h3>Preview finished</h3>
            <p>You answered {correct} of {SHOWCASE_QUESTIONS.length} sample questions correctly. This is not an SAT score or a score prediction.</p>
            <div className="showcase-exam__review">
              {SHOWCASE_QUESTIONS.map((item,index)=>(
                <article key={item.id}>
                  <strong>{index+1}. {item.skill}</strong>
                  <p>{item.prompt}</p>
                  <small>Your answer: {answers[item.id]===undefined?"Unanswered":item.choices[answers[item.id]]}</small>
                  <small>Correct answer: {item.choices[item.answerIndex]}</small>
                  <p className="showcase-exam__explanation">{item.explanation}</p>
                </article>
              ))}
            </div>
            <button className="showcase-button showcase-button--primary" type="button" onClick={reset}>Try the preview again</button>
          </div>
        ):(
          <>
            <div className="showcase-exam__subhead">
              <span>{question.skill}</span>
              <button type="button" onClick={toggleFlag} aria-pressed={flagged.includes(question.id)}>
                <Flag size={16} /> {flagged.includes(question.id)?"Flagged for review":"Mark for review"}
              </button>
            </div>
            <div className="showcase-exam__body">
              <div className="showcase-exam__question">
                <span className="showcase-kicker">QUESTION {questionIndex+1}</span>
                <h3>{question.prompt}</h3>
                <div className="showcase-exam__options" role="group" aria-label="Answer choices">
                  {question.choices.map((choice,i)=>(
                    <button type="button" key={choice}
                      className={answers[question.id]===i?"is-selected":""}
                      aria-pressed={answers[question.id]===i}
                      onClick={()=>setAnswers(previous=>({...previous,[question.id]:i}))}>
                      <span>{String.fromCharCode(65+i)}</span>{choice}
                    </button>
                  ))}
                </div>
              </div>
              <aside className="showcase-exam__navigator">
                <span className="showcase-kicker">QUESTION MAP</span>
                <p>Choose a question to review your answer.</p>
                <div>{SHOWCASE_QUESTIONS.map((item,i)=>(
                  <button key={item.id} type="button"
                    className={(questionIndex===i?"is-current ":"")+(answers[item.id]!==undefined?"is-answered ":"")}
                    aria-label={`Go to question ${i+1}${answers[item.id]!==undefined?", answered":""}`}
                    aria-current={questionIndex===i?"step":undefined}
                    onClick={()=>setQuestionIndex(i)}>
                    {i+1}{flagged.includes(item.id)?" •":""}
                  </button>
                ))}</div>
                <p className="showcase-note">Real attempts include server-enforced timers, verified saves and additional review states. This preview does not save answers.</p>
              </aside>
            </div>
            <footer className="showcase-exam__footer">
              <button type="button" className="showcase-button showcase-button--outline"
                onClick={()=>setQuestionIndex(i=>Math.max(0,i-1))} disabled={questionIndex===0}>
                <ChevronLeft size={16} /> Previous
              </button>
              {questionIndex<SHOWCASE_QUESTIONS.length-1?(
                <button type="button" className="showcase-button showcase-button--primary" onClick={()=>setQuestionIndex(i=>i+1)}>
                  Next question <ChevronRight size={16} />
                </button>
              ):(
                <button type="button" className="showcase-button showcase-button--primary" onClick={()=>setShowResults(true)}>
                  Finish preview <CheckCircle2 size={16} />
                </button>
              )}
            </footer>
          </>
        )}
      </section>
    </div>
  );
}

function InstructorPreview() {
  const [tab,setTab]=useState<TeacherPreviewTab>("classrooms");
  const tabs:readonly TeacherPreviewTab[]=["classrooms","assignments","analytics"];
  return (
    <div className="showcase-page-content">
      <div className="showcase-section-heading"><PreviewLabel /><h2>A teaching workspace built around student progress.</h2>
        <p>Instructor accounts are administrator-approved. The examples below illustrate classroom workflows without using real student records.</p></div>
      <div className="showcase-tabs" role="tablist" aria-label="Instructor preview sections">
        {tabs.map(item=><button type="button" role="tab" key={item}
          aria-selected={tab===item} onClick={()=>setTab(item)}>
          {item==="classrooms"?"Classrooms":item==="assignments"?"Assignments":"Analytics"}
        </button>)}
      </div>
      <section className="showcase-panel">
        {tab==="classrooms"&&<>
          <div className="showcase-panel__heading"><div><span className="showcase-kicker">CLASSROOM ORGANIZATION</span><h3>SAT Foundations · Example class</h3></div><span className="showcase-tag">Illustration</span></div>
          <div className="showcase-three-columns">
            <ShowcaseMetric icon={<School size={20}/>} label="SET UP" value="Create a class" description="Owner-scoped classroom with a clear name, class rules and enrollment process."/>
            <ShowcaseMetric icon={<Users size={20}/>} label="MEMBERSHIP" value="Approve requests" description="Students request access before they see assignments and teacher feedback."/>
            <ShowcaseMetric icon={<CalendarDays size={20}/>} label="COORDINATE" value="Class schedule" description="Keep lessons, deadlines and sessions organized in one place."/>
          </div>
        </>}
        {tab==="assignments"&&<>
          <div className="showcase-panel__heading"><div><span className="showcase-kicker">AUTHOR · ASSIGN · REVIEW</span><h3>From questions to feedback</h3></div><span className="showcase-tag">Illustration</span></div>
          <div className="showcase-agenda">
            <article><span>01</span><div><strong>Build a targeted question set</strong><p>Select original questions tagged by subject, skill and difficulty.</p></div></article>
            <article><span>02</span><div><strong>Set a class assignment</strong><p>Define attempt rules, due dates and the classroom audience.</p></div></article>
            <article><span>03</span><div><strong>Grade and give feedback</strong><p>Review valid submissions, rubric results and next-step guidance.</p></div></article>
          </div>
        </>}
        {tab==="analytics"&&<>
          <div className="showcase-panel__heading"><div><span className="showcase-kicker">MEANINGFUL TEACHING INSIGHT</span><h3>See gaps, not fictional metrics</h3></div><span className="showcase-tag">Concept view</span></div>
          <div className="showcase-list">
            <div><span className="showcase-list__dot"/><div><strong>Assignment completion</strong><p>Use confirmed submissions instead of treating pending attempts as complete.</p></div></div>
            <div><span className="showcase-list__dot"/><div><strong>Topic performance</strong><p>Review genuine question-level categories where the authorized class has enough data.</p></div></div>
            <div><span className="showcase-list__dot"/><div><strong>Actionable feedback</strong><p>Translate weak skills into appropriate practice and learning materials.</p></div></div>
          </div>
        </>}
      </section>
    </div>
  );
}

function ParentPreview() {
  const [approved,setApproved]=useState(false);
  return (
    <div className="showcase-page-content">
      <div className="showcase-section-heading"><PreviewLabel planned /><h2>Family involvement without unrestricted access.</h2>
        <p>The parent workspace is approved as a product concept but is not implemented as a production role. Here is the intended permission-first journey.</p></div>
      <div className="showcase-two-column">
        <section className="showcase-panel">
          <div className="showcase-panel__heading"><div><span className="showcase-kicker">EXAMPLE LINK INVITATION</span><h3>Student approval comes first</h3></div><LockKeyhole size={19}/></div>
          <div className="showcase-approval">
            <div className="showcase-approval__icon"><Users size={23}/></div>
            <div><strong>Parent progress request</strong><p>Sample student account · No personal information used</p></div>
            <span className={approved?"is-approved":"is-pending"}>{approved?"Preview approved":"Pending preview"}</span>
          </div>
          <p className="showcase-note">This button only changes the demonstration screen. It does not verify an identity, create an account or grant data access.</p>
          <button className="showcase-button showcase-button--primary" type="button" onClick={()=>setApproved(v=>!v)}>
            {approved?"Revoke preview approval":"Approve in preview"}
          </button>
        </section>
        <section className="showcase-panel">
          <div className="showcase-panel__heading"><div><span className="showcase-kicker">PLANNED PARENT VIEW</span><h3>A supportive overview</h3></div></div>
          <div className="showcase-list">
            <div><span className="showcase-list__dot"/><div><strong>High-level progress</strong><p>Permitted activity and skill development summaries.</p></div></div>
            <div><span className="showcase-list__dot"/><div><strong>Shared calendar</strong><p>Approved deadlines and important scheduled learning activities.</p></div></div>
            <div><span className="showcase-list__dot"/><div><strong>Revocable access</strong><p>Student permission can be reviewed and withdrawn through secure backend rules.</p></div></div>
          </div>
        </section>
      </div>
    </div>
  );
}

function CenterPreview() {
  return (
    <div className="showcase-page-content">
      <div className="showcase-section-heading"><PreviewLabel planned /><h2>Coordinate teaching at a learning-center level.</h2>
        <p>Center administration is a planned role with organization-specific ownership, staff permissions and privacy boundaries. No center access is enabled by this preview.</p></div>
      <div className="showcase-metric-grid showcase-metric-grid--three">
        <ShowcaseMetric icon={<Layers3 size={20}/>} label="ORGANIZATION" value="Center workspace"
          description="A separate space to organize approved staff and SAT programs."/>
        <ShowcaseMetric icon={<School size={20}/>} label="OPERATIONS" value="Classroom oversight"
          description="Track center-owned classes without granting staff unlimited account access."/>
        <ShowcaseMetric icon={<ShieldCheck size={20}/>} label="DATA ACCESS" value="Scoped reporting"
          description="Relevant cohort trends only, protected by organization membership and permissions."/>
      </div>
      <section className="showcase-panel">
        <div className="showcase-panel__heading"><div><span className="showcase-kicker">CENTER WORKFLOW</span><h3>Designed to grow safely</h3></div><span className="showcase-tag">Planned</span></div>
        <div className="showcase-journey">
          {[
            ["01","Verify","Approve the organization"],
            ["02","Invite","Assign staff roles"],
            ["03","Organize","Create cohorts and classes"],
            ["04","Review","Use permitted reports"],
          ].map(([num,title,desc])=><div key={num} className="showcase-journey__step"><span>{num}</span><strong>{title}</strong><small>{desc}</small></div>)}
        </div>
      </section>
    </div>
  );
}

function AdminPreview() {
  const [review,setReview]=useState(false);
  return (
    <div className="showcase-page-content">
      <div className="showcase-section-heading"><PreviewLabel /><h2>Trust begins with strong account boundaries.</h2>
        <p>Platform administrators manage approvals and service health. The primary administrator retains special authority to approve additional administrators.</p></div>
      <div className="showcase-metric-grid showcase-metric-grid--three">
        <ShowcaseMetric icon={<ShieldCheck size={20}/>} label="ROLE CHECKS" value="Server verified"
          description="Student, instructor and admin permissions are not granted by a browser dropdown."/>
        <ShowcaseMetric icon={<LockKeyhole size={20}/>} label="ACCOUNT ACCESS" value="Primary approval"
          description="Administrator elevation remains restricted to the server-provisioned primary admin."/>
        <ShowcaseMetric icon={<CheckCircle2 size={20}/>} label="RELIABILITY" value="Release gates"
          description="Backups, privacy, exam recovery and tests need verification before launch."/>
      </div>
      <section className="showcase-panel">
        <div className="showcase-panel__heading"><div><span className="showcase-kicker">EXAMPLE INSTRUCTOR REQUEST</span><h3>Review before role changes</h3></div><span className="showcase-tag">Illustration</span></div>
        <div className="showcase-request-row">
          <div><strong>Instructor access request</strong><p>Sample identity · No actual application submitted</p></div>
          <button type="button" className="showcase-button showcase-button--outline" onClick={()=>setReview(v=>!v)}>{review?"Close review":"Review workflow"}</button>
        </div>
        {review&&<div className="showcase-review-details" role="region" aria-label="Example access review">
          <strong>Before authorizing an instructor</strong>
          <p>Verify identity, validate the account's requested access, check existing permissions and record the decision in an audit trail. This preview intentionally cannot approve an actual user.</p>
        </div>}
      </section>
    </div>
  );
}

export function MeetingShowcase() {
  const [active,setActive]=useState<ShowcaseSection>("overview");
  const [mobileNavOpen,setMobileNavOpen]=useState(false);
  const index=SHOWCASE_SECTIONS.findIndex(item=>item.id===active);
  const current=SHOWCASE_SECTIONS[index];
  function navigate(section:ShowcaseSection) {
    setActive(section);
    setMobileNavOpen(false);
    if (typeof window !== "undefined") window.scrollTo({top:0,behavior:"smooth"});
  }
  return (
    <div className="showcase-shell">
      <a className="showcase-skip-link" href="#showcase-main">Skip to preview content</a>
      <aside className={"showcase-sidebar"+(mobileNavOpen?" is-open":"")} aria-label="Preview navigation">
        <a href="/" className="showcase-brand-link" aria-label="SAT Studio public homepage"><Brand /></a>
        <span className="showcase-sidebar__tag">HYBRID V2 · DESIGN PREVIEW</span>
        <nav aria-label="Meeting walkthrough">
          <span className="showcase-sidebar__heading">PRODUCT TOUR</span>
          {SHOWCASE_SECTIONS.map(item=>{
            const Icon=iconBySection[item.id];
            return <button key={item.id} type="button" className={"showcase-nav-item"+(active===item.id?" is-active":"")}
              aria-current={active===item.id?"page":undefined}
              onClick={()=>navigate(item.id)}>
              <Icon size={18} aria-hidden="true" />
              <span>{item.label}</span><small>{item.eyebrow}</small>
            </button>;
          })}
        </nav>
        <div className="showcase-sidebar__bottom">
          <div><ShieldCheck size={19}/><strong>Meeting-safe preview</strong></div>
          <p>Sample-only screens, no real accounts, AI requests, submissions or data changes.</p>
          <a href="/" className="showcase-sidebar__home"><ArrowLeft size={15}/> Back to website</a>
        </div>
      </aside>
      <div className="showcase-main">
        <header className="showcase-topbar">
          <div className="showcase-topbar__leading">
            <button type="button" className="showcase-mobile-menu" onClick={()=>setMobileNavOpen(o=>!o)}
              aria-expanded={mobileNavOpen} aria-controls="showcase-mobile-nav" aria-label="Toggle preview navigation">
              <Menu size={19}/>
            </button>
            <div><span>SAT STUDIO / MEETING WALKTHROUGH</span><strong>{current.label}</strong></div>
          </div>
          <div className="showcase-topbar__trailing">
            <span className="showcase-topbar__progress">{current.eyebrow} / 07</span>
            <a href="/" className="showcase-button showcase-button--outline">Public website <ArrowRight size={16}/></a>
          </div>
        </header>
        {mobileNavOpen&&<div id="showcase-mobile-nav" className="showcase-mobile-nav">
          {SHOWCASE_SECTIONS.map(item=><button key={item.id} type="button" onClick={()=>navigate(item.id)}
            aria-current={active===item.id?"page":undefined}>{item.label}</button>)}
        </div>}
        <main className="showcase-content" id="showcase-main" tabIndex={-1}>
          {active==="overview"&&<Overview navigate={navigate}/>}
          {active==="student"&&<StudentPreview navigate={navigate}/>}
          {active==="exam"&&<ExamPreview/>}
          {active==="instructor"&&<InstructorPreview/>}
          {active==="parent"&&<ParentPreview/>}
          {active==="center"&&<CenterPreview/>}
          {active==="admin"&&<AdminPreview/>}
          <div className="showcase-navigation-footer">
            <span>MEETING PREVIEW · {current.label} · NO LIVE USER DATA</span>
            <div>
              <button type="button" className="showcase-button showcase-button--outline" disabled={index===0}
                onClick={()=>navigate(SHOWCASE_SECTIONS[Math.max(0,index-1)].id)}>
                <ChevronLeft size={16}/> Previous
              </button>
              <button type="button" className="showcase-button showcase-button--primary"
                onClick={()=>navigate(SHOWCASE_SECTIONS[(index+1)%SHOWCASE_SECTIONS.length].id)}>
                {index===SHOWCASE_SECTIONS.length-1?"Back to overview":"Next screen"} <ChevronRight size={16}/>
              </button>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
