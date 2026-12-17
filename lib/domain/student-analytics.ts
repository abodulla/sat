import {analyzeSkillMastery} from "./mastery.ts";
import { completedLearningSessions } from "./learning-evidence.ts";
import { RW_CATEGORIES, MATH_CATEGORIES, type Data, type Section } from "./types.ts";

export type AnalyticsRange = "all" | "7" | "30";
export type AnalyticsSource = "all" | "practice" | "sat-exam";
export type Counts = { correct:number; total:number };
export type TopicMetric = Counts & { section:Section; category:string };
export type AnalyticsSession = Counts & {
  id:string; date:string; source:Exclude<AnalyticsSource,"all">; seconds:number;
  subjects:Record<Section,Counts>; topics:Record<string,Counts>;
};
const zero=():Counts=>({correct:0,total:0});
const valid=(value:Counts|undefined):value is Counts=>Boolean(value&&Number.isInteger(value.correct)&&Number.isInteger(value.total)&&value.total>0&&value.correct>=0&&value.correct<=value.total);
const add=(target:Counts,value:Counts)=>{target.correct+=value.correct;target.total+=value.total;};
const time=(seconds:number)=>Number.isFinite(seconds)?Math.max(0,seconds):0;
export const percent=(value:Counts)=>value.total>0?Math.round(value.correct*100/value.total):null;
const domains:TopicMetric[]=[...RW_CATEGORIES.map(category=>({section:"rw" as const,category,...zero()})),...MATH_CATEGORIES.map(category=>({section:"math" as const,category,...zero()}))];

/** Only completed results. Use one sitting once; preserve legacy aggregate totals
 * even when its detailed question snapshots are unavailable. No scaled score inference. */
export function studentAnalytics(data:Pick<Data,"practices"|"mockExams">,range:AnalyticsRange="all",source:AnalyticsSource="all",now=new Date()){
  const practices=new Map(data.practices.map(item=>[item.id,item]));
  const exams=new Map((data.mockExams??[]).map(item=>[item.id,item]));
  const evidence=completedLearningSessions(data);
  const practiceEvidenceIds=new Set(evidence.filter(item=>item.source==="practice").map(item=>item.id));
  const cutoff=new Date(now);
  if(range!=="all"){cutoff.setUTCHours(0,0,0,0);cutoff.setUTCDate(cutoff.getUTCDate()-Number(range)+1);}
  const sessions:AnalyticsSession[]=[];
  for(const item of evidence){
    // A legacy exam lacking snapshots may have an imported practice aggregate.
    if(item.source==="sat-exam"&&!item.review.length&&practiceEvidenceIds.has(item.id)&&valid(practices.get(item.id)))continue;
    if(source!=="all"&&item.source!==source)continue;
    if(Date.parse(item.date)>now.getTime()||(range!=="all"&&Date.parse(item.date)<cutoff.getTime()))continue;
    const raw=item.source==="practice"?practices.get(item.id):exams.get(item.id);
    if(!raw||!valid(raw))continue;
    const subjects={rw:zero(),math:zero()};
    const topics:Record<string,Counts>=Object.create(null);
    for(const domain of domains){
      const stat=item.categoryStats[domain.category];
      if(valid(stat))topics[domain.category]={correct:stat.correct,total:stat.total};
    }
    if(item.source==="sat-exam"){
      for(const module of exams.get(item.id)?.modules??[]){
        if((module.section==="rw"||module.section==="math")&&valid(module))add(subjects[module.section],module);
      }
    }else{
      const section=practices.get(item.id)?.section;
      if(section==="rw"||section==="math")add(subjects[section],raw);
      else for(const domain of domains){
        if(topics[domain.category])add(subjects[domain.section],topics[domain.category]);
      }
    }
    // Malformed or overlapping category aggregates cannot be used to invent
    // subject totals. Keep the overall recorded aggregate independently.
    if(subjects.rw.total+subjects.math.total>raw.total||subjects.rw.correct+subjects.math.correct>raw.correct||
      (subjects.rw.total-subjects.rw.correct)+(subjects.math.total-subjects.math.correct)>raw.total-raw.correct){
      subjects.rw=zero();subjects.math=zero();
    }
    const topicTotal=Object.values(topics).reduce((acc,stat)=>(add(acc,stat),acc),zero());
    if(topicTotal.total>raw.total||topicTotal.correct>raw.correct||topicTotal.total-topicTotal.correct>raw.total-raw.correct){
      for(const category of Object.keys(topics))delete topics[category];
    }
    sessions.push({id:item.id,date:item.date,source:item.source,correct:raw.correct,total:raw.total,seconds:time(raw.seconds),subjects,topics});
  }
  sessions.sort((a,b)=>Date.parse(a.date)-Date.parse(b.date)||a.id.localeCompare(b.id));
  const overall=zero(),subjects={rw:zero(),math:zero()};
  const topics=domains.map(domain=>({...domain}));
  let seconds=0;
  for(const session of sessions){
    add(overall,session);seconds+=session.seconds;
    add(subjects.rw,session.subjects.rw);add(subjects.math,session.subjects.math);
    for(const topic of topics)if(session.topics[topic.category])add(topic,session.topics[topic.category]);
  }
  const priority=[...topics].filter(topic=>topic.total>=2&&topic.correct<topic.total)
    .sort((a,b)=>a.correct/a.total-b.correct/b.total||b.total-a.total||a.category.localeCompare(b.category)).slice(0,3);
  const selected=new Set(sessions.map(s=>s.source+":"+s.id));
  const skills=analyzeSkillMastery([
    ...data.practices.filter(p=>selected.has("practice:"+p.id)).flatMap(p=>p.review??[]),
    ...(data.mockExams??[]).filter(e=>selected.has("sat-exam:"+e.id)).flatMap(e=>e.modules.flatMap(m=>m.review??[]))
  ]).filter(s=>s.skill);
  return {sessions,overall,subjects,topics,skills,seconds,priority,
    unclassified:Math.max(0,overall.total-subjects.rw.total-subjects.math.total)};
}
