export const RW_CATEGORIES = ['Craft & Structure', 'Information & Ideas', 'Standard English Conventions', 'Expression of Ideas'] as const;
export const MATH_CATEGORIES = ['Algebra', 'Advanced Math', 'Problem Solving & Data Analysis', 'Geometry & Trigonometry'] as const;
export type Section = 'rw' | 'math';
export type Category = typeof RW_CATEGORIES[number] | typeof MATH_CATEGORIES[number];
export interface Question { id:string; section:Section; category:Category; difficulty:string; passage:string; prompt:string; options:string[]; correct:number; explanation:string; }
export interface TestRecord { id:string; date:string; rw:number; math:number; mistakes:Record<string,number>; source:string; notes:string; }
export interface ReviewItem {id:string;section:Section;category:string;passage:string;prompt:string;options:string[];selected:number;correct:number;explanation:string;isCorrect:boolean;}
export interface PracticeRecord {review?:ReviewItem[]; id:string; date:string; section:Section; category:string; correct:number; total:number; seconds:number; categoryStats:Record<string,{correct:number,total:number}>; answers:Record<string,number>; questionIds:string[]; }
export interface StudyTask {id:string; title:string; category:string; done:boolean; createdAt:string;}
export interface Data {name:string; target:number; tests:TestRecord[]; practices:PracticeRecord[]; tasks:StudyTask[];}
export const emptyData = (): Data => ({name:'Student',target:1500,tests:[],practices:[],tasks:[]});
export function sumScore(t:TestRecord){return t.rw+t.math;}
export function validScore(n:number){return Number.isInteger(n)&&n>=200&&n<=800&&n%10===0;}
export function validTarget(n:number){return Number.isInteger(n)&&n>=400&&n<=1600&&n%10===0;}
export function latestTest(tests:TestRecord[]){return [...tests].sort((a,b)=>b.date.localeCompare(a.date))[0];}
export function progressTests(tests:TestRecord[]){return [...tests].sort((a,b)=>a.date.localeCompare(b.date));}
export function totalsByCategory(data:Data){
  const totals:Record<string,{wrong:number;seen:number;right:number}> = {};
  for(const c of [...RW_CATEGORIES,...MATH_CATEGORIES])totals[c]={wrong:0,seen:0,right:0};
  for(const t of data.tests)for(const c of RW_CATEGORIES)totals[c].wrong+=Math.max(0,Number(t.mistakes?.[c])||0);
  for(const p of data.practices)for(const [cat,stat] of Object.entries(p.categoryStats||{})){
    if(!totals[cat])totals[cat]={wrong:0,seen:0,right:0};
    totals[cat].seen+=stat.total; totals[cat].right+=stat.correct; totals[cat].wrong+=stat.total-stat.correct;
  }
  return totals;
}
export function weakestArea(data:Data):string | null{
  const totals=totalsByCategory(data);
  return Object.entries(totals).filter(([,t])=>t.wrong>0).sort((a,b)=>b[1].wrong-a[1].wrong || a[0].localeCompare(b[0]))[0]?.[0]||null;
}
export function accuracy(data:Data){const all=data.practices.reduce((a,p)=>({c:a.c+p.correct,t:a.t+p.total}),{c:0,t:0});return all.t?Math.round(100*all.c/all.t):null;}
export function nextRecommendation(data:Data){
  const weakest=weakestArea(data);
  if(weakest)return {title:`Focus on ${weakest}`,detail:`This topic has the most recorded mistakes. Practice 5–10 targeted questions, then review every explanation.`,category:weakest};
  if(!data.tests.length)return {title:'Set your baseline',detail:'Record your latest Bluebook SAT practice scores to unlock goal tracking and personalized insights.',category:'Full test'};
  return {title:'Keep building momentum',detail:'Complete a 10-question mixed practice set and record your mistakes to reveal your next focus area.',category:'Mixed practice'};
}
export function formatMinutes(seconds:number){const s=Math.max(0,Math.floor(seconds));return `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;}
export function demoData(today = new Date()):Data{
  const seed:[[number,number,number,number[]],[number,number,number,number[]],[number,number,number,number[]],[number,number,number,number[]]]=[
    [24,470,520,[6,3,4,2]],[17,510,560,[5,3,3,2]],[10,540,600,[4,2,3,1]],[3,580,640,[3,2,2,1]],
  ];
  return {name:'Demo Explorer',target:1500,tests:seed.map(([days,rw,math,mistakes],i)=>{
    const d=new Date(today);d.setDate(d.getDate()-days);return {id:`sample-${i}`,date:d.toISOString().slice(0,10),rw,math,mistakes:Object.fromEntries(RW_CATEGORIES.map((c,j)=>[c,mistakes[j]])),source:'Bluebook practice',notes:'Sample scores for demonstration'};
  }),practices:[],tasks:[{id:'demo-task-1',title:'Practice Craft & Structure for 20 minutes',category:'Craft & Structure',done:false,createdAt:today.toISOString()},{id:'demo-task-2',title:'Review comma and semicolon rules',category:'Standard English Conventions',done:false,createdAt:today.toISOString()},{id:'demo-task-3',title:'Complete a timed Math practice set',category:'Math',done:true,createdAt:today.toISOString()}]};
}
export function csvExport(tests:TestRecord[]){
  const quote=(v:unknown)=>'"'+String(v??'').replace(/^[=+@-]/,m=>"'"+m).replace(/"/g,'""')+'"';
  const cols=['date','reading_writing','math','total','source','notes',...RW_CATEGORIES];
  return [cols.map(quote).join(','),...tests.map(t=>[t.date,t.rw,t.math,sumScore(t),t.source,t.notes,...RW_CATEGORIES.map(c=>t.mistakes[c]??0)].map(quote).join(','))].join('\r\n');
}
export function parseImport(input:unknown):Data{
  if(typeof input!=='object'||!input)throw new Error('Invalid backup file.');
  const x=input as Partial<Data>;
  if(!Array.isArray(x.tests)||!Array.isArray(x.practices)||!Array.isArray(x.tasks))throw new Error('Backup is missing required data.');
  if(x.tests.length>2000||x.practices.length>5000||x.tasks.length>5000)throw new Error('Backup contains too many records.');
  const tests=x.tests.map(t=>{
    if(!validScore(t.rw)||!validScore(t.math)||!/^\d{4}-\d\d-\d\d$/.test(t.date))throw new Error('Invalid test scores in backup.');
    return {id:String(t.id).slice(0,100),date:t.date,rw:t.rw,math:t.math,source:String(t.source??'Imported').slice(0,80),notes:String(t.notes??'').slice(0,500),mistakes:Object.fromEntries(RW_CATEGORIES.map(c=>[c,Math.min(100,Math.max(0,Math.floor(Number(t.mistakes?.[c])||0)))]))};
  });
  const practices=x.practices.filter(p=>p&&['rw','math'].includes(p.section)&&Number.isInteger(p.correct)&&Number.isInteger(p.total)&&p.total>0&&p.total<=100&&p.correct>=0&&p.correct<=p.total).map(p=>({...p,id:String(p.id).slice(0,100),category:String(p.category).slice(0,100),date:String(p.date).slice(0,30),seconds:Math.max(0,Number(p.seconds)||0),categoryStats:p.categoryStats||{},answers:p.answers||{},questionIds:p.questionIds||[]}));
  const tasks=x.tasks.filter(t=>t&&typeof t.title==='string').map(t=>({id:String(t.id).slice(0,100),title:t.title.slice(0,140),category:String(t.category??'General').slice(0,80),done:!!t.done,createdAt:String(t.createdAt??new Date().toISOString())}));
  return {name:String(x.name||'Student').slice(0,60),target:validTarget(Number(x.target))?Number(x.target):1500,tests,practices,tasks};
}
