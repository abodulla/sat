import {NextRequest} from 'next/server';
import {questions} from '@/lib/questions';
import {fail,json,body,sameOrigin} from '@/lib/http';
import {loggedInAccount,rateLimited,hashToken} from '@/lib/cloud';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(req:NextRequest){if(!sameOrigin(req))return fail('Request verification failed.',403);try{
 const input=await body(req),id=String(input.questionId??''),query=String(input.message??'').trim().slice(0,600);
 if(query.length<2)return fail('Enter a question for the tutor.');
 const q=questions.find(x=>x.id===id);if(!q)return fail('Choose a practice question to discuss.');
 const user=await loggedInAccount();const key=hashToken(user?.id??req.headers.get('x-forwarded-for')??'anon');if(await rateLimited(`tutor:${key}`,30,3600))return fail('Tutor limit reached for now.',429);
 const userHasAttempted=input.attempted===true;
 if(process.env.OPENAI_API_KEY){
  const messages=[{role:'system',content:'You are a patient SAT tutor. Focus on teaching strategy and checking reasoning. Do not reveal correct choice unless student has attempted. Keep under 150 words. Never claim official SAT affiliation.'},{role:'user',content:`SAT question: ${q.passage} ${q.prompt}\nChoices: ${q.options.map((x,i)=>`${i+1}. ${x}`).join(' / ')}\nAttempted: ${userHasAttempted}. ${userHasAttempted?`Answer: ${q.correct+1}. Explanation: ${q.explanation}`:''}\nStudent: ${query}`}];
  const res=await fetch('https://api.openai.com/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${process.env.OPENAI_API_KEY}`},body:JSON.stringify({model:process.env.OPENAI_MODEL||'gpt-4.1-mini',temperature:0.4,max_tokens:250,messages}),signal:AbortSignal.timeout(20000)});
  if(res.ok){const data=await res.json() as {choices?:{message?:{content?:string}}[]};const message=data.choices?.[0]?.message?.content;if(message)return json({mode:'ai',message});}
 }
 // Deterministic guidance is visibly labeled; not misrepresented as AI.
 return json({mode:'guided',message:userHasAttempted?`Focus on ${q.category}. ${q.explanation} Try explaining in your own words why the other options are less accurate.`:`This tests ${q.category}. Identify exactly what the question asks, eliminate two unlikely answers, and justify the final choice using evidence. What have you tried?`});
 }catch{return fail('Tutor is temporarily unavailable.',503);}}
