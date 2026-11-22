/** Reusable consent contract for parents and learning centers.
 * Only the target student/instructor can approve an incoming request.
 */
export type ConsentKind="parent"|"center";
export type ConsentStatus="pending"|"approved"|"declined"|"revoked"|"withdrawn";
export type ConsentRecord={
  actorId:string;status:ConsentStatus;requestedAt:string;updatedAt:string;
};
export type ConsentIndexEntry={
  targetId?:string;requestedEmail:string;requestedAt:string;
};
export const MAX_LINKS:Record<ConsentKind,number>={parent:8,center:40};
export function canRequestConsent(kind:ConsentKind,actorRole:string,targetRole:string){
  return kind==="parent"?actorRole==="parent"&&targetRole==="student"
    :actorRole==="center"&&targetRole==="instructor";
}
export function canApproveConsent(kind:ConsentKind,targetRole:string){
  return kind==="parent"?targetRole==="student":targetRole==="instructor";
}
export function canActOnConsent(status:ConsentStatus,action:string,fromTarget:boolean){
  if(fromTarget)return action==="approve"||action==="decline"
    ?status==="pending":action==="revoke"&&status==="approved";
  return action==="withdraw"&&(status==="pending"||status==="approved");
}
export function nextConsentStatus(
  record:ConsentRecord,action:"approve"|"decline"|"revoke"|"withdraw",now:string,
  fromTarget:boolean,
):ConsentRecord{
  if(!canActOnConsent(record.status,action,fromTarget))
    throw Error("This connection has changed. Refresh and try again.");
  const status:ConsentStatus=action==="approve"?"approved":
    action==="decline"?"declined":
    action==="revoke"?"revoked":"withdrawn";
  return {...record,status,updatedAt:now};
}
/** Only aggregate, student-approved progress may leave their private workspace. */
export function parentProgressSummary(data:{
  target:number;tests:readonly {date:string;rw:number;math:number}[];
  practices:readonly {correct:number;total:number;seconds:number;categoryStats:Record<string,{correct:number;total:number}>}[];
  tasks:readonly {done:boolean;scheduledFor?:string}[];
}){
  const scored=data.tests.filter(t=>Number.isFinite(t.rw)&&Number.isFinite(t.math))
    .sort((a,b)=>b.date.localeCompare(a.date));
  const recent=scored[0]??null;
  const attempted=data.practices.reduce((n,p)=>n+p.total,0);
  const correct=data.practices.reduce((n,p)=>n+p.correct,0);
  const spentSeconds=data.practices.reduce((n,p)=>n+p.seconds,0);
  const topics=new Map<string,{correct:number;attempted:number}>();
  for(const session of data.practices){
    for(const [category,stats] of Object.entries(session.categoryStats)){
      if(!Number.isFinite(stats.total)||stats.total<=0)continue;
      const tally=topics.get(category)??{correct:0,attempted:0};
      tally.correct+=stats.correct;tally.attempted+=stats.total;topics.set(category,tally);
    }
  }
  const topic=[...topics].filter(([,v])=>v.attempted>=3)
    .sort((a,b)=>a[1].correct/a[1].attempted-b[1].correct/b[1].attempted);
  const calendar=new Map<string,{day:string;scheduled:number;completed:number}>();
  for(const task of data.tasks){
    const day=task.scheduledFor;
    if(!day||!/^\\d{4}-\\d{2}-\\d{2}$/.test(day))continue;
    const item=calendar.get(day)??{day,scheduled:0,completed:0};
    item.scheduled++;
    if(task.done)item.completed++;
    calendar.set(day,item);
  }
  return {
    target:data.target,
    latestScore:recent?{score:recent.rw+recent.math,date:recent.date}:null,
    recordedTests:data.tests.length,
    practiceSessions:data.practices.length,
    questionsAttempted:attempted,
    practiceAccuracy:attempted?Math.round(correct/attempted*100):null,
    minutesPracticed:Math.round(spentSeconds/60),
    weakestTopic:topic.length?{category:topic[0][0],
      accuracy:Math.round(topic[0][1].correct/topic[0][1].attempted*100),
      attempted:topic[0][1].attempted}:null,
    tasksOpen:data.tasks.filter(t=>!t.done).length,
    tasksCompleted:data.tasks.filter(t=>t.done).length,
    calendar:[...calendar.values()].sort((a,b)=>a.day.localeCompare(b.day)).slice(-60),
  };
}
