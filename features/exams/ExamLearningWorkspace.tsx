"use client";
import { useEffect,useState } from "react";
import { ArrowRight,BookOpen,BrainCircuit,ChartColumn,CheckCircle2,Clock3,ClipboardList,RefreshCcw } from "lucide-react";
import { ExtraExamPracticePanel } from "./ExtraExamPracticePanel";
import { ExamTrackPanel } from "./ExamTrackPanel";
import { ExamLessonsPanel } from "./ExamLessonsPanel";
import { ExamAiTutorPanel,type ExamTutorFocus } from "./ExamAiTutorPanel";
import { EXTRA_LABELS,EXTRA_SECTIONS } from "@/lib/domain/extra-exam-metadata";
import type { ExtraExam,ExtraSection,ExtraReview } from "@/lib/domain/extra-exam-practice";
import type { ExtraExamProgress } from "@/lib/domain/extra-exam-insights";
import type { ExtraAttemptSummary } from "@/lib/domain/extra-exam-history";
import type { ExamTrackSummary,SavedTrackResult } from "@/lib/domain/exam-tracks";
import { initialExamStudy,suggestedExamSections,examLearningSectionInsights,type ExamStudySettings } from "@/lib/domain/exam-study";

type View="overview"|"lessons"|"tutor"|"practice"|"exam"|"review"|"analytics"|"plan";
const VIEWS:{id:View;label:string}[]=[
  {id:"overview",label:"Dashboard"},{id:"lessons",label:"Lessons"},{id:"tutor",label:"AI tutor"},{id:"practice",label:"Practice"},
  {id:"exam",label:"Timed exam"},{id:"review",label:"Mistakes & review"},
  {id:"analytics",label:"Analytics"},{id:"plan",label:"Study plan"},
];
const LABELS:{[K in ExtraExam]:string}={"est-i":"EST I",act:"Enhanced ACT"};
async function api<T>(url:string,payload?:unknown):Promise<T>{
  const response=await fetch(url,{
    method:payload===undefined?"GET":"POST",cache:"no-store",
    headers:{"X-SAT-Request":"1",...(payload===undefined?{}:{"Content-Type":"application/json"})},
    ...(payload===undefined?{}:{body:JSON.stringify(payload)}),
  });
  const data=await response.json() as T&{error?:string};
  if(!response.ok)throw Error(data.error??"Unable to load your exam workspace.");
  return data;
}
export function ExamLearningWorkspace({
  exam,mode,initialSection,
}:{exam:ExtraExam;mode:string;initialSection?:ExtraSection}) {
  const [view,setView]=useState<View>(initialSection?"practice":"overview");
  const [practiceSection,setPracticeSection]=useState<ExtraSection>(initialSection??EXTRA_SECTIONS[exam][0]);
  const [lessonFocus,setLessonFocus]=useState<{section:ExtraSection;skill?:string;version:number}|null>(null);
  const [tutorFocus,setTutorFocus]=useState<ExamTutorFocus|null>(null);
  const [reviewOrigin,setReviewOrigin]=useState<{source:"practice"|"timed";attemptId:string}|null>(null);
  const [progress,setProgress]=useState<ExtraExamProgress|null>(null);
  const [recent,setRecent]=useState<ExtraAttemptSummary[]>([]);
  const [tests,setTests]=useState<ExamTrackSummary[]>([]);
  const [hasActive,setHasActive]=useState(false);
  const [study,setStudy]=useState<ExamStudySettings>(initialExamStudy(exam));
  const [reviewQuestions,setReviewQuestions]=useState<ExtraReview[]|null>(null);
  const [reviewLabel,setReviewLabel]=useState("");
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [revision,setRevision]=useState(0);

  useEffect(()=>{
    if(mode!=="cloud"){setLoading(false);return;}
    if(view==="practice"||view==="exam")return;
    let live=true;
    setLoading(true);setError("");
    const section=EXTRA_SECTIONS[exam][0];
    void Promise.all([
      api<{progress:ExtraExamProgress|null;recentAttempts:ExtraAttemptSummary[]}>(
        "/api/extra-exams?exam="+exam+"&section="+section),
      api<{active:unknown;history:ExamTrackSummary[]}>("/api/exam-tracks?exam="+exam),
      api<{study:ExamStudySettings}>("/api/exam-study?exam="+exam),
    ]).then(([drills,examData,studyData])=>{
      if(!live)return;
      setProgress(drills.progress??null);
      setRecent(drills.recentAttempts??[]);
      setTests(examData.history??[]);
      setHasActive(Boolean(examData.active));
      setStudy(studyData.study);
    }).catch(err=>{if(live)setError((err as Error).message);})
      .finally(()=>{if(live)setLoading(false);});
    return()=>{live=false;};
  },[exam,mode,view,revision]);
  const sections=examLearningSectionInsights(exam,progress,tests);
  const suggestions=suggestedExamSections(exam,progress,tests);
  const totalSessions=progress?.sessions??0;
  const overallCorrect=sections.reduce((sum,x)=>sum+x.correct,0);
  const overallQuestions=sections.reduce((sum,x)=>sum+x.total,0);
  const accuracy=overallQuestions?Math.round(100*overallCorrect/overallQuestions):null;
  async function changeStudy(action:"goal"|"complete"|"reset"|"lesson-complete"|"lesson-reset",details:Record<string,unknown>){
    setBusy(true);setError("");
    try {
      const result=await api<{study:ExamStudySettings}>("/api/exam-study",
        {exam,action,...details});
      setStudy(result.study);
    }catch(err){setError((err as Error).message);}
    finally{setBusy(false);}
  }
  async function loadReview(type:"practice"|"exam",id:string){
    const drill=type==="practice"?recent.find(item=>item.id===id&&item.reviewAvailable):undefined;
    const timed=type==="exam"?tests.find(item=>item.id===id):undefined;
    if(!drill&&!timed)return;
    setBusy(true);setError("");setReviewQuestions(null);setReviewOrigin(null);
    try {
      if(drill){
        const result=await api<{review:ExtraReview[]}>(
          "/api/extra-exams?attemptId="+encodeURIComponent(drill.id));
        setReviewQuestions(result.review);
        setReviewOrigin({source:"practice",attemptId:drill.id});
        setReviewLabel(EXTRA_LABELS[drill.section]+" section practice");
      }else if(timed){
        const result=await api<{result:SavedTrackResult}>(
          "/api/exam-tracks?exam="+exam+"&attemptId="+encodeURIComponent(timed.id));
        setReviewQuestions(result.result.reviews.flatMap(section=>section.items));
        setReviewOrigin({source:"timed",attemptId:timed.id});
        setReviewLabel("Timed exam ("+new Date(timed.completedAt).toLocaleDateString()+")");
      }
    }catch(err){setError((err as Error).message);}
    finally{setBusy(false);}
  }
  function openPractice(section:ExtraSection){
    setPracticeSection(section);setView("practice");
  }
  function openLessons(section?:ExtraSection,skill?:string){
    setLessonFocus(old=>section?{section,skill,version:(old?.version??0)+1}:null);
    setView("lessons");
  }
  function openTutorForMistake(question:ExtraReview){
    if(!reviewOrigin)return;
    setTutorFocus(old=>({
      ...reviewOrigin,questionId:question.id,section:question.section,
      skill:question.skill,version:(old?.version??0)+1,
    }));
    setView("tutor");
  }
  if(mode!=="cloud")return <section className="card">
    <h2>Sign in for your {LABELS[exam]} learning workspace</h2>
    <p className="muted">Independent progress, study plans and exam history require an account.</p>
  </section>;
  return <div style={{display:"grid",gap:18}}>
    <section className="card">
      <div className="card-title"><div>
        <span className="tag lime">INDEPENDENT LEARNING WORKSPACE</span>
        <h2 style={{marginTop:8}}>{LABELS[exam]} preparation</h2>
        <p className="muted">Your own dashboard, practice, timed exams, review, learning plan and analytics.</p>
      </div></div>
      <div className="practice-options" role="tablist" aria-label={LABELS[exam]+" learning sections"}>
        {VIEWS.map(tab=><button key={tab.id} type="button" role="tab"
          aria-selected={view===tab.id}
          className={"filter-btn "+(view===tab.id?"selected":"")}
          onClick={()=>{setView(tab.id);setError("");}}>
          {tab.label}</button>)}
      </div>
      <p className="muted" style={{fontSize:12}}>Original short questions only. Practice accuracy is not an official {LABELS[exam]} scaled score.</p>
    </section>
    {error&&<p className="notice" role="alert">{error}</p>}
    {(view==="overview"||view==="analytics"||view==="review"||view==="plan")&&loading
      ?<section className="card" role="status">Loading your private {LABELS[exam]} progress…</section>
      :null}
    {view==="overview"&&!loading&&<>
      <div className="grid" style={{gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))"}}>
        <section className="card stat"><div className="stat-icon"><BookOpen/></div>
          <div className="stat-label">Section practices</div>
          <div className="stat-number">{totalSessions}</div>
          <div className="stat-note">Saved {LABELS[exam]} drills only</div></section>
        <section className="card stat"><div className="stat-icon"><ChartColumn/></div>
          <div className="stat-label">Observed accuracy</div>
          <div className="stat-number">{accuracy===null?"—":accuracy+"%"}</div>
          <div className="stat-note">Drills + recent timed sections · not a predicted score</div></section>
        <section className="card stat"><div className="stat-icon"><Clock3/></div>
          <div className="stat-label">Recent timed exams</div>
          <div className="stat-number">{tests.length}</div>
          <div className="stat-note">{hasActive?"One session in progress":"No active exam"}</div></section>
      </div>
      <section className="card" style={{display:"grid",gap:14}}>
        <h3>Your next {LABELS[exam]} activities</h3>
        <p className="muted">{suggestions[0]?.total===0
          ?"Start with an unmeasured section to establish a baseline."
          :"Focus on a lower-accuracy section based on saved short drills and recent timed exams. Repeated questions can influence results."}</p>
        <div className="practice-options">
          <button className="btn primary" onClick={()=>openPractice(suggestions[0].section)}>
            <BookOpen size={16}/> Practice {EXTRA_LABELS[suggestions[0].section]}</button>
          <button className="btn ghost" onClick={()=>setView("exam")}>
            <Clock3 size={16}/> {hasActive?"Resume timed exam":"Start timed exam"}</button>
          <button className="btn ghost" onClick={()=>openLessons(suggestions[0].section)}>
            <BookOpen size={16}/> Learn {EXTRA_LABELS[suggestions[0].section]}</button>
          <button className="btn ghost" onClick={()=>{setTutorFocus(null);setView("tutor");}}>
            <BrainCircuit size={16}/> AI skill tutor</button>
          <button className="btn ghost" onClick={()=>setView("plan")}>
            <ClipboardList size={16}/> My study plan</button>
        </div>
      </section>
      <section className="card">
        <h3>Your exam-specific subjects</h3>
        <div className="practice-options" style={{marginTop:14}}>
          {EXTRA_SECTIONS[exam].map(section=><div key={section} className="practice-options">
            <button className="btn ghost" onClick={()=>openPractice(section)}>
              Practice {EXTRA_LABELS[section]} <ArrowRight size={14}/></button>
            <button className="btn ghost" onClick={()=>openLessons(section)}>
              Study {EXTRA_LABELS[section]}</button>
          </div>)}
        </div>
      </section>
    </>}
    {view==="lessons"&&<ExamLessonsPanel
      key={exam+":"+(lessonFocus?.version??"all")}
      exam={exam} study={study} busy={busy}
      initialSection={lessonFocus?.section} initialSkill={lessonFocus?.skill}
      onPractice={openPractice}
      onToggle={(action,lessonId)=>changeStudy(action,{lessonId})}/>}
    {view==="tutor"&&<ExamAiTutorPanel
      key={exam+":"+(tutorFocus?.version??"general")}
      exam={exam} focus={tutorFocus} onStudyLesson={openLessons}/>}
    {view==="practice"&&<ExtraExamPracticePanel
      key={exam+":"+practiceSection} mode={mode}
      initialExam={exam} initialSection={practiceSection} lockedExam/>}
    {view==="exam"&&<ExamTrackPanel key={exam} exam={exam} mode={mode} hideDrills/>}
    {view==="analytics"&&!loading&&<section className="card" style={{display:"grid",gap:14}}>
      <div className="card-title"><h3><ChartColumn size={18}/> {LABELS[exam]} section analytics</h3>
        <button className="btn ghost small" onClick={()=>setRevision(n=>n+1)}>
          <RefreshCcw size={15}/> Refresh</button></div>
      {sections.map(item=><div className="range-visual" key={item.section} style={{display:"grid",gap:10}}>
        <div className="academy-row">
          <div><strong>{EXTRA_LABELS[item.section]}</strong>
            <p className="muted">{item.drillSessions} drills · {item.timedSessions} recent timed sections</p></div>
          <strong>{item.accuracy===null?"Not measured":item.accuracy+"%"} overall</strong>
        </div>
        <div className="progress-track" role="progressbar"
          aria-label={EXTRA_LABELS[item.section]+" observed combined accuracy"}
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={item.accuracy??0}>
          <div style={{width:(item.accuracy??0)+"%"}}/></div>
        <p className="muted" style={{fontSize:12}}>
          Drills: {item.drillAccuracy===null?"Not measured":item.drillCorrect+"/"+item.drillTotal+" ("+item.drillAccuracy+"%)"}
          {" · "}Timed: {item.timedAccuracy===null?"Not measured":item.timedCorrect+"/"+item.timedTotal+" ("+item.timedAccuracy+"%)"}
        </p>
        <button className="btn ghost small" style={{justifySelf:"start"}}
          onClick={()=>openPractice(item.section)}>Practice {EXTRA_LABELS[item.section]}</button>
      </div>)}
      <p className="muted">These counts include saved mini-drills and at most 10 recent timed exams. Questions can repeat; observed accuracy is not verified mastery or an official scaled score.</p>
    </section>}
    {view==="plan"&&!loading&&<section className="card" style={{display:"grid",gap:17}}>
      <h3><ClipboardList size={18}/> {LABELS[exam]} study plan</h3>
      <p className="muted">Set a weekly target, then mark sections reviewed. Your plan is stored privately for this exam, separately from SAT and the other exam.</p>
      <label className="form-field" style={{maxWidth:300}}>
        <span className="muted">Weekly study time</span>
        <select value={study.weeklyMinutes} disabled={busy}
          onChange={event=>void changeStudy("goal",{weeklyMinutes:Number(event.target.value)})}>
          {[30,60,90,120,150,180,240,300,420,600].map(minutes=>
            <option key={minutes} value={minutes}>{minutes} minutes/week</option>)}
        </select>
      </label>
      {suggestions.map((item,index)=><div key={item.section} className="range-visual">
        <div className="academy-row">
          <div><span className="tag">{index===0?"START HERE":"STUDY SECTION"}</span>
            <h3 style={{marginTop:8}}>{EXTRA_LABELS[item.section]}</h3>
            <p className="muted">{item.total===0
              ?"No recorded answers yet. Start with a baseline."
              :item.drillSessions+" drills · "+item.timedSessions+" recent timed sections · "+(item.accuracy??"—")+"% observed accuracy"}</p>
          </div>
          {study.completed[item.section]
            ?<span className="tag lime"><CheckCircle2 size={14}/> Reviewed</span>:null}
        </div>
        <div className="practice-options" style={{marginTop:10}}>
          <button className="btn ghost small" onClick={()=>openPractice(item.section)}>
            <BookOpen size={14}/> Practice section</button>
          <button className="btn ghost small" onClick={()=>openLessons(item.section)}>
            Study section lessons</button>
          <button className="btn ghost small" disabled={busy}
            onClick={()=>void changeStudy(study.completed[item.section]?"reset":"complete",
              {section:item.section})}>
            {study.completed[item.section]?"Mark as not reviewed":"Mark reviewed"}
          </button>
        </div>
      </div>)}
    </section>}
    {view==="review"&&!loading&&<section className="card" style={{display:"grid",gap:14}}>
      <h3><BrainCircuit size={18}/> Review your mistakes</h3>
      <p className="muted">Read explanations from completed {LABELS[exam]} work. Correct answers are only available after submission.</p>
      <div className="grid" style={{gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,290px),1fr))"}}>
        <div style={{display:"grid",gap:10,alignContent:"start"}}>
          <h4>Completed section drills</h4>
          {!recent.length&&<p className="muted">No completed drills yet.</p>}
          {recent.map(item=><div key={item.id} className="range-visual">
            <div><strong>{EXTRA_LABELS[item.section]}</strong>
              <p className="muted">{new Date(item.date).toLocaleDateString()} · {item.correct}/{item.total} correct</p></div>
            <button className="btn ghost small" disabled={busy||!item.reviewAvailable}
              onClick={()=>void loadReview("practice",item.id)}>
              {item.reviewAvailable?"Review section":"Review unavailable"}</button>
          </div>)}
        </div>
        <div style={{display:"grid",gap:10,alignContent:"start"}}>
          <h4>Completed timed exams</h4>
          {!tests.length&&<p className="muted">No completed timed exams yet.</p>}
          {tests.map(item=><div key={item.id} className="range-visual">
            <div><strong>{new Date(item.completedAt).toLocaleDateString()}</strong>
              <p className="muted">{item.correct}/{item.total} correct · {item.sections.map(x=>EXTRA_LABELS[x.section]).join(" / ")}</p></div>
            <button className="btn ghost small" disabled={busy}
              onClick={()=>void loadReview("exam",item.id)}>Review timed exam</button>
          </div>)}
        </div>
      </div>
      {reviewQuestions&&<section aria-label={reviewLabel} style={{display:"grid",gap:10}}>
        <h4>{reviewLabel}: {reviewQuestions.filter(q=>!q.isCorrect).length} missed of {reviewQuestions.length}</h4>
        {reviewQuestions.filter(q=>!q.isCorrect).map((q,index)=>
          <details className="review-item" key={q.id}>
            <summary>Question {index+1} · {EXTRA_LABELS[q.section]} · {q.skill}</summary>
            {q.passage&&<p className="passage">{q.passage}</p>}
            <p>{q.prompt}</p>
            <p>Your answer: {q.selected<0?"Unanswered":q.options[q.selected]}</p>
            <p>Correct answer: {q.options[q.correct]}</p>
            <p className="explanation">{q.explanation}</p>
            <div className="practice-options">
              <button className="btn ghost small" onClick={()=>openLessons(q.section,q.skill)}>
                Study this skill</button>
              <button className="btn ghost small" onClick={()=>openTutorForMistake(q)}>
                Ask AI about this mistake</button>
              <button className="btn ghost small" onClick={()=>openPractice(q.section)}>
                Practice this section</button>
            </div>
          </details>)}
        {reviewQuestions.every(q=>q.isCorrect)&&<p className="muted">Every question in this attempt was correct.</p>}
      </section>}
      {!reviewQuestions&&!recent.length&&!tests.length&&
        <p className="muted">Finish a practice section or timed exam to create a review.</p>}
    </section>}
  </div>;
}
