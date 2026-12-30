import { availableWorkspaceModes, dynamicWorkspaceEnabled } from "../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFile} from "node:fs/promises";
import {approveFixtureCenter} from "./test-center-review.mjs";

const modes=availableWorkspaceModes.toReversed();
const opposite=mode=>dynamicWorkspaceEnabled&&mode==="ai"?"dynamic":"ai";
const control=(p,role,name)=>p.getByRole(role,{name,exact:true});
const focused=locator=>locator.evaluate(node=>node===document.activeElement);
const roleChange=(request,email,role)=>request("/api/admin/users",{
  method:"POST",user:"admin",body:{email,role,reason:"Isolated teaching access change"}
});
const settings=async (p,role,mode,inspect)=>{
  await p.goto("/?view=settings");
  await inspect(p,role,mode);
};
const response=(p,path,method="POST")=>p.waitForResponse(r=>
  new URL(r.url()).pathname===path && r.request().method()===method);

export async function practice({request,registerAccount,bind,zoomed,button,switchMode,inspect,synced}) {
  const user="closure-practice",email=user+"@example.test";
  const account=await registerAccount(user,{name:"Practice learner",email,role:"student",password:"closure-practice-password",preferredExam:"sat"});
  const page=await zoomed.context().newPage();
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await bind(page.context(),user);
  // Observe real one-second intervals. Neither the clock nor callbacks are mocked.
  await page.addInitScript(()=>{
    const start=window.setInterval,stop=window.clearInterval;
    const ids=new Set();
    window.setInterval=function(callback,ms,...args){
      const id=start.call(window,callback,ms,...args);
      if(ms===1000)ids.add(id);
      return id;
    };
    window.clearInterval=function(id){ids.delete(id);return stop.call(window,id);};
    window.intervals=()=>[...ids];
  });
  await page.goto("/?view=settings");
  await synced(page);
  await switchMode(page,"student",modes[0]);
  await page.goto("/?view=practice");
  await inspect(page,"student",modes[0]);
  const builder=page.locator(".practice-builder");
  await button(builder,"Math").press("Enter");
  await button(builder,"5 questions").press("Enter");
  await button(builder,"15 min").press("Enter");
  const baseline=await page.evaluate(()=>window.intervals());
  const questions=response(page,"/api/questions","GET");
  const first=response(page,"/api/workspace","PUT");
  await button(page,"Start practice session").press("Enter");
  const {questions:items}=await (await questions).json();
  assert.equal((await first).status(),200);
  const cloud=async()=>(await request("/api/workspace",{user})).data.activePractice;
  const original=await cloud();
  assert.deepEqual(original.questionIds,items.map(q=>q.id));
  const id=items[1].id;
  const timer=control(page,"timer","Time remaining");
  const active=await page.evaluate(()=>window.intervals());
  assert.equal(active.length,baseline.length+1);
  let unblock;
  const held=new Promise(r=>{unblock=r;});
  await page.route("**/api/workspace",async route=>{
    if(route.request().method()==="PUT")await held;
    await route.continue();
  });
  const pending=page.waitForRequest(r=>new URL(r.url()).pathname==="/api/workspace" && r.method()==="PUT");
  await button(page,"Next").press("Enter");
  await page.locator(".practice-session .option").nth(2).press("Space");
  const calculator=page.locator(".practice-session summary").filter({hasText:"Calculator"});
  const equation=control(page,"textbox","Graph equation");
  const expression="2*x+17";
  await calculator.press("Enter");
  await equation.fill(expression);
  const guessed=page.getByRole("checkbox",{name:/I guessed/});
  await guessed.press("Space");
  await pending;
  const recoveryKey="sat-studio-cloud-recovery-v1:"+account.user.id;
  // The blocked request may belong to Next, before the separate answer
  // and guess effects have reached the recovery store.
  await page.waitForFunction(({key,id})=>
    JSON.parse(sessionStorage.getItem(key))?.data.activePractice?.guesses?.includes(id),
    {key:recoveryKey,id});
  const draft=()=>page.evaluate(key=>JSON.parse(sessionStorage.getItem(key))?.data.activePractice,recoveryKey);
  const state=async expected=>{
    assert.equal(await page.locator(".practice-map [aria-current=step]").getAttribute("aria-label"),"Question 2, answered");
    assert.equal((await page.locator("#practice-prompt").textContent()).trim(),items[1].prompt.trim());
    assert.equal(await page.locator(".practice-session .option").nth(2).getAttribute("aria-pressed"),"true");
    assert.equal(await guessed.isChecked(),true);
    assert.equal(await equation.inputValue(),expression);
    assert.equal(expected.id,original.id);
    assert.equal(expected.start,original.start);
    assert.equal(expected.index,1);
    assert.equal(expected.questionIds[expected.index],id);
    assert.equal(expected.answers[id],2);
    assert.deepEqual(expected.guesses,[id]);
    assert.equal(await timer.count(),1);
    const {time,now,zoom}=await timer.evaluate(el=>({time:el.innerText,now:Date.now(),zoom:devicePixelRatio}));
    assert.equal(zoom,2);
    const [,mm,ss]=time.match(/Remaining (\d+):(\d+)/);
    const elapsed=900-Number(mm)*60-Number(ss);
    assert.ok(Math.abs(elapsed-(now-original.start)/1000)<2.1,"Timer must follow the original wall clock");
    return {elapsed,now};
  };
  const start=await state(await draft());
  try{
    for(const mode of availableWorkspaceModes){
      const focusTarget=dynamicWorkspaceEnabled?button(page,"Switch workspace"):calculator;
      await focusTarget.focus();
      // Stay away from the bottom boundary where a shorter shell would
      // have to clamp the scroll offset to its maximum.
      const top=await page.evaluate(async()=>{
        window.scrollTo({top:160,behavior:"instant"});
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        return scrollY;
      });
      assert.ok(top>20 && top<await page.evaluate(()=>document.documentElement.scrollHeight-innerHeight-10));
      await switchMode(page,"student",mode);
      assert.ok(await focused(focusTarget));
      assert.equal(await page.evaluate(()=>scrollY),top,"Switching layouts moved the practice viewport");
      assert.deepEqual(await page.evaluate(()=>window.intervals()),active);
      assert.equal((await cloud()).answers[id],undefined);
      await state(await draft());
    }
    await page.waitForFunction(at=>Date.now()>=at+3100,start.now);
    const end=await state(await draft());
    assert.ok(end.elapsed>start.elapsed);
    assert.ok(Math.abs((end.elapsed-start.elapsed)-(end.now-start.now)/1000)<2);
  }finally{unblock();}
  await page.waitForFunction(key=>!sessionStorage.getItem(key),recoveryKey);
  await page.reload();
  await inspect(page,"student",modes[0]);
  await button(page,"Resume practice").press("Enter");
  await page.locator("#practice-prompt").waitFor();
  await calculator.press("Enter");
  await state(await cloud());
  assert.equal((await page.evaluate(()=>window.intervals())).length,baseline.length+1);
  await page.goto("/?view=settings");
  await synced(page);
  await button(page,"Switch to dark mode").press("Enter");
  await synced(page);
  await page.goto("/?view=practice");
  await button(page,"Resume practice").waitFor();
  const idle=await page.evaluate(()=>window.intervals());
  await button(page,"Resume practice").press("Enter");
  await page.locator("#practice-prompt").waitFor();
  const ticking=(await page.evaluate(()=>window.intervals())).filter(id=>!idle.includes(id));
  assert.equal(ticking.length,1);
  await roleChange(request,email,"instructor");
  await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await page.getByRole("heading",{name:"Your session expired"}).waitFor();
  assert.equal(await timer.count(),0);
  await page.waitForFunction(id=>!window.intervals().includes(id),ticking[0]);
  await page.goto("/?view=settings");
  await synced(page);
  await page.locator('.role-instructor[data-workspace-theme="light"]').waitFor();
  assert.ok(!(await page.locator("main").innerText()).includes(items[1].prompt));
  await bind(page.context(),"parent");
  await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await page.getByRole("heading",{name:"Your session expired"}).waitFor();
  await page.reload();
  await synced(page);
  assert.equal(await page.locator(".role-instructor, #practice-prompt, #workspace-experience-switch").count(),0);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log("PASS: S17 active practice in available layouts, held answers, question identity, focus, scroll, real timer and role isolation");
}

// Traverse the actual tab sequence. In particular, never use locator.press,
// click, focus, fill or selectOption to jump to a control in the center flow.
async function reach(page,target,back=false) {
  await target.waitFor({state:"visible"});
  for (let n=0;n<120;n++){
    if(await focused(target)){
      const indicator=await target.evaluate(el=>{
        const css=getComputedStyle(el);
        const box=el.getBoundingClientRect();
        return el.matches(":focus-visible") && box.width>0 && box.height>0 &&
          (parseFloat(css.outlineWidth)>0 || css.boxShadow!=="none" || !!el.closest("label:focus-within"));
      });
      assert.ok(indicator,"Missing focus indicator on "+target);
      return;
    }
    await page.keyboard.press(back?"Shift+Tab":"Tab");
  }
  throw Error("Keyboard could not reach "+target);
}
async function key(page,target,press="Enter",back=false){
  await reach(page,target,back);
  await page.keyboard.press(press);
}
// Walking the full tab order can outlast the response timeout. Start the
// network clock only once keyboard focus has reached the triggering control.
async function keyResponse(page,target,path,method="POST",press="Enter"){
  await reach(page,target);
  const [reply]=await Promise.all([response(page,path,method),page.keyboard.press(press)]);
  return reply;
}
async function type(page,target,value){
  await reach(page,target);
  await page.keyboard.press("Control+a");
  await page.keyboard.type(value);
  assert.equal(await target.inputValue(),value);
}
async function rtl(page,selector) {
  // Isolated direction stress only. Production keeps the English policy.
  await page.evaluate(()=>{document.documentElement.dir="rtl";});
  assert.equal(await page.locator(selector).first().evaluate(el=>getComputedStyle(el).direction),"rtl");
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
}
export async function languages({open,synced,button}){
  for(const locale of ["en-US","ar-EG"]){
    const p=await open("managed-student",locale);
    await synced(p);
    await p.goto("/?view=add-test");
    const date=p.getByLabel("Test date",{exact:true});
    await date.waitFor();
    assert.equal(await p.evaluate(()=>navigator.language),locale);
    assert.equal(await p.locator("html").getAttribute("lang"),"en");
    assert.equal(await p.locator('option[value="ar"],[lang="ar"],.menu-language').count(),0);
    await rtl(p,"#workspace-navigation");
    await date.fill("2024-02-29");
    assert.equal(await date.inputValue(),"02/29/2024");
    await p.keyboard.press("Alt+ArrowDown");
    const dialog=control(p,"dialog","Choose a date");
    await dialog.waitFor();
    await rtl(p,"dialog[open]");
    await button(dialog,"Feb 29, 2024").waitFor();
    assert.deepEqual(await dialog.locator("small").allTextContents(),["Sun","Mon","Tue","Wed","Thu","Fri","Sat"]);
    assert.ok(await focused(button(dialog,"Previous month")));
    await p.keyboard.press("Tab");
    assert.ok(await focused(control(dialog,"combobox","Month")));
    await p.keyboard.press("Tab");
    assert.ok(await focused(control(dialog,"combobox","Year")));
    await p.keyboard.press("Shift+Tab");
    assert.ok(await focused(control(dialog,"combobox","Month")));
    await p.keyboard.press("Escape");
    await dialog.waitFor({state:"hidden"});
    assert.ok(await focused(date));
    assert.equal(await date.inputValue(),"02/29/2024");
    // Vary each input separately. Unsupported language requests must not
    // change the interface or the English-only explanation policy.
    for(const [uiLanguage,explanationLanguage] of [["en","ar"],["ar","en"]]){
      const result=await p.evaluate(async input=>{
        const res=await fetch("/api/tutor",{method:"POST",headers:{"x-sat-request":"1","content-type":"application/json"},
          body:JSON.stringify({...input,message:"Explain how to solve a linear equation.",context:"study"})});
        return {status:res.status,body:await res.json()};
      },{uiLanguage,explanationLanguage});
      assert.equal(result.status,200);
      assert.match(result.body.message,/[A-Za-z]{3,}/);
      assert.doesNotMatch(result.body.message,/\p{Script=Arabic}/u);
      assert.equal(await p.locator("html").getAttribute("lang"),"en");
      assert.doesNotMatch(await p.locator("main").innerText(),/\p{Script=Arabic}/u);
    }
    // Stress the actual conversation renderer with opposite scripts. Only
    // this disposable browser sees the synthetic replies and language tags.
    await p.goto("/?view=tutor");
    const prompt=control(p,"textbox","What would you like to understand?");
    await prompt.waitFor();
    const ui=locale==="ar-EG"?"ar":"en";
    const sample={en:"Subtract five from both sides.",ar:"اطرح خمسة من الطرفين."};
    const explanation=sample[ui==="en"?"ar":"en"];
    await p.evaluate(lang=>{
      document.documentElement.lang=lang;
      document.documentElement.dir=lang==="ar"?"rtl":"ltr";
    },ui);
    await p.route("**/api/tutor",route=>route.fulfill({json:{mode:"guided",message:explanation}}));
    for(const message of ["Explain the first step.","Show the next step."]){
      const sent=p.waitForRequest(r=>new URL(r.url()).pathname==="/api/tutor");
      await prompt.fill(message);
      await button(p,"Send message").press("Enter");
      const input=(await sent).postDataJSON();
      assert.equal(input.message,message);
      if(message.startsWith("Show"))assert.equal(input.history.at(-1).content,explanation);
      await prompt.waitFor();
      await p.locator(".tutor-composer textarea:enabled").waitFor();
      assert.equal(await p.locator(".tutor-message.assistant p").last().innerText(),explanation);
      assert.equal(await p.locator("html").getAttribute("lang"),ui);
      assert.equal(await prompt.evaluate(el=>getComputedStyle(el).direction),ui==="ar"?"rtl":"ltr");
      assert.ok(!(await p.locator("#workspace-navigation").innerText()).includes(explanation));
    }
    assert.equal(await p.locator(".tutor-message.assistant").count(),2);
    await p.reload();
    await prompt.waitFor();
    assert.equal(await p.locator("html").getAttribute("lang"),"en");
    assert.equal(await p.locator(".tutor-message.assistant").count(),0);
    await p.context().close();
    console.log("PASS: S17",locale,"Gregorian leap day, RTL calendar controls and focus, independent English policy checks");
  }
}

async function student(f,user){
  const credentials={email:user+"@example.test",password:user+"-password"};
  const {user:who}=await f.registerAccount(user,{...credentials,name:"Studio "+user,role:"student",preferredExam:"sat"});
  return {...credentials,id:who.id};
}
async function instructor(f,user){
  const who=await student(f,user);
  await roleChange(f.request,who.email,"instructor");
  return who;
}
async function signIn(f,user,{email,password}){
  await f.request("/api/auth/login",{user,method:"POST",ip:"192.0.2.219",body:{email,password}});
}
async function changeWhileEditing(f,p,mode,check){
  await f.switchMode(p,"instructor",opposite(mode));
  await check();
  await f.switchMode(p,"instructor",mode);
  await check();
}
// Lose the acknowledgement, not the write. The same UI must be able to
// resubmit safely and receive the original record from the real route.
async function lostReceipt(p,path,submit){
  let saved;
  await p.route(url=>url.pathname===path,async route=>{
    const reply=await route.fetch();
    saved={status:reply.status(),result:await reply.json()};
    await route.abort("failed");
  },{times:1});
  const lost=p.waitForEvent("requestfailed",r=>new URL(r.url()).pathname===path);
  await submit.click();
  await lost;
  assert.equal(saved.status,201);
  const retried=response(p,path);
  await submit.click();
  const reply=await retried;
  assert.equal(reply.status(),201);
  assert.deepEqual(await reply.json(),saved.result);
  return saved.result;
}

async function prepareRoom(f,p,mode,user,learner){
  const {request,button}=f;
  const name="Recovery classroom "+mode;
  const title="Working session "+mode;
  const classrooms="/api/classrooms";
  const directory=async()=>{
    await p.goto("/?view=classrooms");
    await f.inspect(p,"instructor",mode);
    await p.locator(".hybrid-classroom-directory").waitFor();
  };
  await directory();
  const create=()=>button(p,"Create classroom").first().click();
  await create();
  const roomName=p.getByLabel("Classroom name",{exact:true});
  const description=control(p,"textbox","Description (optional)");
  const checkRoom=async()=>{
    assert.equal(await roomName.inputValue(),name);
    assert.equal(await description.inputValue(),"Reading workshop");
  };
  await roomName.fill(name);
  await p.context().setOffline(true);
  await description.fill("Reading workshop");
  await checkRoom();
  await p.context().setOffline(false);
  await changeWhileEditing(f,p,mode,checkRoom);
  await p.reload();
  await create();
  await checkRoom();
  const room=await lostReceipt(p,classrooms,button(p,"Create class"));
  const list=(await request(classrooms,{user})).classrooms;
  assert.deepEqual(list.map(r=>r.id),[room.id]);
  const path=classrooms+"/"+room.id;
  const read=async()=>(await request(path,{user})).room;
  for(const child of ["closure-child","closure-pending"]){
    await request(classrooms,{user:child,method:"POST",body:{action:"join",code:room.code}});
  }
  await request(path+"/members",{user,method:"POST",body:{action:"approve",studentId:learner.id}});
  const compose=async()=>{
    await button(p,"Manage classroom").first().click();
    await control(p,"link","Assignments").click();
    await button(p,"Create assignment").click();
  };
  await directory();
  await compose();
  const activity=p.getByLabel("Title",{exact:true}).first();
  const instructions=control(p,"textbox","Instructions (optional)");
  const checkActivity=async()=>{
    assert.equal(await activity.inputValue(),title);
    assert.equal(await instructions.inputValue(),"Use complete reasoning.");
  };
  await activity.fill(title);
  await p.context().setOffline(true);
  await instructions.fill("Use complete reasoning.");
  await checkActivity();
  await p.context().setOffline(false);
  await changeWhileEditing(f,p,mode,checkActivity);
  await p.reload();
  await compose();
  await checkActivity();
  await p.getByRole("checkbox",{name:/I confirm these questions/}).check();
  const {id:assignmentId}=await lostReceipt(p,path+"/assignments",button(p,"Publish to class"));
  assert.deepEqual((await read()).assignments.map(a=>a.id),[assignmentId]);
  const attempt=(action,body={})=>request(path+"/attempt",{user:"closure-child",method:"POST",body:{assignmentId,action,...body}});
  const {questions}=await attempt("start");
  const answers=questions.map(q=>({id:q.id,answer:0}));
  const pair=await Promise.all([attempt("submit",{answers}),attempt("submit",{answers})]);
  assert.equal(pair[0].submission.id,pair[1].submission.id);
  const snapshot=await read();
  assert.equal(snapshot.submissions.length,1);
  assert.equal(snapshot.pendingMembers.length,1);
  console.log("PASS: I18",mode,"classroom and assignment draft recovery, lost acknowledgements and duplicate prevention");
  return {read,path,title};
}

async function alerts(f,p,peer,mode){
  const expected={
    enrollment:"1 pending enrollment request",
    feedback:"1 awaiting feedback",
    none:null,
    all:"1 enrollment request · 1 submission awaiting feedback",
  };
  const select=page=>control(page,"combobox","Teaching overview notifications");
  await peer.setViewportSize({width:390,height:844});
  for(const [value,status] of Object.entries(expected)){
    await settings(p,"instructor",mode,f.inspect);
    const saved=response(p,"/api/account/display","PUT");
    await select(p).selectOption(value);
    assert.equal((await saved).status(),200);
    await f.synced(p);
    await p.reload();
    await f.inspect(p,"instructor",mode);
    assert.equal(await select(p).inputValue(),value);
    await settings(peer,"instructor",mode,f.inspect);
    assert.equal(await select(peer).inputValue(),value);
    const reviews=response(peer,"/api/dashboard/instructor-review","GET");
    await peer.goto("/?view=dashboard");
    await f.inspect(peer,"instructor",mode);
    assert.equal((await (await reviews).json()).awaitingFeedback,1);
    await control(peer,"heading","Instructor overview").waitFor();
    // Check "off" after the real submission has rendered, including when
    // the overview loads after the review data.
    await peer.locator(".instructor-feedback-row").getByText("Recovery classroom "+mode,{exact:true}).waitFor();
    const banner=peer.locator(".teaching-banner [role=status]");
    if(status===null)assert.equal(await banner.count(),0);
    else await peer.locator(".teaching-banner").getByText(status,{exact:true}).waitFor();
    if(status)assert.equal(await banner.innerText(),status);
    console.log("PASS: I18",mode,"notification setting",value,"reload, separate mobile session and live dashboard");
  }
  await peer.setViewportSize({width:1360,height:850});
}

async function grade(f,p,peer,mode,{read,path,title},kind){
  const rubric=kind==="rubric";
  const editor=page=>page.locator(rubric?".classroom-rubric-item":'[aria-label="Instructor feedback"] .academy-question').filter({hasText:title});
  const text=page=>control(editor(page),"textbox",rubric?"Rubric comment (optional)":"Feedback to student");
  const points=page=>editor(page).locator(".classroom-rubric-fields select");
  const save=page=>f.button(editor(page),rubric?"Save rubric":"Save feedback and publish");
  const start=async page=>{
    await f.inspect(page,"instructor",mode);
    await f.button(editor(page),rubric?"Grade with rubric":"Write feedback").click();
    await text(page).waitFor();
  };
  const local="Unfinished "+mode+" "+kind;
  const other="Independent "+mode+" "+kind;
  const check=async()=>{
    assert.equal(await text(p).inputValue(),local);
    if(rubric)assert.deepEqual(await points(p).evaluateAll(nodes=>nodes.map(n=>n.value)),["4","2","1","3"]);
  };
  for(const page of [p,peer]){
    await page.goto("/?view=instructor-feedback");
    await start(page);
  }
  if(rubric)for(const [i,n] of ["4","2","1","3"].entries())await points(p).nth(i).selectOption(n);
  await p.context().setOffline(true);
  await text(p).fill(local);
  const failed=p.waitForEvent("requestfailed",r=>new URL(r.url()).pathname===path+"/"+kind);
  await save(p).click();
  await failed;
  await check();
  await p.context().setOffline(false);
  await changeWhileEditing(f,p,mode,check);
  await p.reload();
  await start(p);
  await check();
  assert.equal(await text(peer).inputValue(),"");
  if(rubric)await points(peer).first().selectOption("1");
  await text(peer).fill(other);
  const post=async(page,status)=>{
    const reply=response(page,path+"/"+kind);
    await save(page).click();
    assert.equal((await reply).status(),status);
  };
  await post(peer,200);
  await text(peer).waitFor({state:"hidden"});
  const committed=(await read()).submissions[0];
  const comment=sub=>rubric?sub.teacherRubric.comment:sub.teacherFeedback;
  assert.equal(comment(committed),other);
  await post(p,409);
  await editor(p).getByRole("alert").waitFor();
  await check();
  assert.equal(await save(p).isDisabled(),true);
  assert.deepEqual((await read()).submissions[0],committed);
  const reload=f.button(editor(p),"Discard draft and reload latest "+kind);
  p.once("dialog",d=>d.dismiss());
  await reload.click();
  await check();
  p.once("dialog",d=>d.accept());
  await reload.click();
  await p.waitForFunction(value=>[...document.querySelectorAll("textarea")].some(el=>el.value===value),other);
  assert.equal(await text(p).inputValue(),other);
  if(rubric)assert.equal(await points(p).first().inputValue(),"1");
  await text(p).fill(local+" reviewed");
  if(rubric)await points(p).first().selectOption("4");
  await post(p,200);
  await text(p).waitFor({state:"hidden"});
  const final=(await read()).submissions;
  assert.equal(final.length,1);
  assert.equal(comment(final[0]),local+" reviewed");
  assert.equal(final[0].correct,committed.correct);
  if(rubric)assert.equal(final[0].teacherRubric.scores.reasoning,4);
  console.log("PASS: I18",mode,kind,"offline save, draft recovery, concurrent editors, protected conflict, explicit resolution and retry");
}

export async function teaching(f){
  const {request,open,button,inspect,synced,switchMode,bind}=f;
  const learner=await student(f,"closure-child");
  await student(f,"closure-pending");
  for(const mode of modes){
    const user="closure-teacher-"+mode;
    const actor=await instructor(f,user);
    await signIn(f,user+"-peer",actor);
    assert.notEqual(f.cookieJars.get(user),f.cookieJars.get(user+"-peer"));
    const p=await open(user,"en-US"),peer=await open(user+"-peer","ar-EG");
    await Promise.all([synced(p),synced(peer)]);
    await switchMode(p,"instructor",opposite(mode));
    await switchMode(p,"instructor",mode);
    const work=await prepareRoom(f,p,mode,user,learner);
    await alerts(f,p,peer,mode);
    for(const kind of ["rubric","feedback"])await grade(f,p,peer,mode,work,kind);
    await settings(peer,"instructor",mode,inspect);
    const preference=control(peer,"combobox","Teaching overview notifications");
    await preference.selectOption("none");
    await synced(peer);
    await bind(peer.context(),"managed-teacher");
    await peer.reload();
    await synced(peer);
    assert.equal(await preference.inputValue(),"all");
    await peer.context().close();
    const before=(await work.read()).submissions;
    const feedback=p.locator('[aria-label="Instructor feedback"] .academy-question').filter({hasText:work.title});
    await button(feedback,"Edit feedback").click();
    await control(feedback,"textbox","Feedback to student").fill("Unsaved note during revocation");
    const endpoint=work.path+"/feedback";
    await p.route(url=>url.pathname===endpoint,async route=>{
      await roleChange(request,actor.email,"student");
      await route.continue();
    },{times:1});
    const denied=response(p,endpoint);
    await button(p,"Save feedback and publish").click();
    assert.ok([401,403].includes((await denied).status()));
    await p.getByRole("heading",{name:"Your session expired"}).waitFor();
    assert.equal(await p.locator("textarea").count(),0);
    await request(work.path,{user,status:403});
    await roleChange(request,actor.email,"instructor");
    assert.deepEqual((await work.read()).submissions,before);
    await p.context().close();
    console.log("PASS: I18",mode,"account isolation, in-flight authority revocation and unchanged grades");
  }
}

async function campus(f){
  const {request,registerAccount}=f;
  const user="closure-center",email=user+"@example.test";
  const who=(await registerAccount(user,{email,name:"Academy North",role:"center",password:"local-campus-password",preferredExam:"sat"})).user;
  await approveFixtureCenter(request,user,who.id);
  if(who.setup && who.setup.stage!=="complete")await request("/api/auth/setup",{method:"PUT",user,
    expectedAccountId:who.id,body:{stage:"complete",expectedRevision:who.setup.revision}});
  const operator="closure-provider";
  const teacher=await instructor(f,operator);
  const connect=async (name,address)=>{
    const link=(actor,body)=>request("/api/consent-links",{user:actor,method:"POST",body:{kind:"center",...body}});
    await link(user,{action:"request",email:address});
    await link(name,{action:"approve",requesterId:who.id});
  };
  await connect(operator,teacher.email);
  const rooms=[];
  for(const name of ["Spring seminar","Autumn seminar"]){
    const {proposal}=await request("/api/center/classrooms",{user,method:"POST",status:201,
      body:{action:"propose",idempotencyKey:randomUUID(),instructorId:teacher.id,name}});
    await request("/api/center/instructor-proposals",{user:operator,method:"POST",body:{
      action:"approve",proposalId:proposal.id,scopes:["reporting","schedule","attendance","enrollment"]}});
    rooms.push({id:proposal.id,name});
  }
  const stranger=f.centerFixtures.center.user.id;
  await request("/api/account/report",{user:"managed-center",expectedAccountId:stranger,method:"POST",
    body:{classroomId:rooms[0].id},status:403});
  await request("/api/account/report",{user,expectedAccountId:who.id,method:"POST",
    body:{classroomId:f.centerFixtures.roomId},status:403});
  await request("/api/center/classrooms/"+rooms[0].id,{user:"managed-center",status:403});
  const staff=await instructor(f,"closure-staff");
  await connect("closure-staff",staff.email);
  return {user,email,id:who.id,rooms,staff};
}

async function drawer(p,back=false){
  const toggle=p.locator("#workspace-mobile-toggle");
  await key(p,toggle,"Enter",back);
  await p.waitForFunction(()=>document.activeElement?.getAttribute("aria-label")==="Close menu");
  const nav=p.locator("#workspace-navigation");
  assert.equal(await nav.getAttribute("aria-modal"),"true");
  await p.keyboard.press("Escape");
  await p.waitForFunction(()=>document.activeElement?.id==="workspace-mobile-toggle");
  await p.keyboard.press("Space");
  await p.waitForFunction(()=>document.activeElement?.getAttribute("aria-label")==="Close menu");
  assert.ok(await focused(nav.getByRole("button",{name:"Close menu"})));
}
async function navigate(f,p,mode,view,mobile,back=false){
  const nav=p.locator("#workspace-navigation");
  if(mobile)await drawer(p,back);
  const help=view==="help";
  const name=help?"Help & guides":view==="settings"?"Settings":"Reports";
  if(mode==="dynamic" && !help){
    await reach(p,nav.getByRole("tab",{selected:true}),back&&!mobile);
    await p.keyboard.press("End");
    if(view!=="settings")await p.keyboard.press("ArrowLeft");
    assert.equal(await nav.getByRole("tab",{selected:true}).innerText(),view==="settings"?"Account":"Reports");
  }
  await key(p,f.button(nav,name),"Enter",back&&!mobile&&(mode==="ai"||help));
  await p.locator('[data-page="'+view+'"]').waitFor();
  await p.waitForFunction(()=>document.activeElement?.id==="workspace-main-content");
  assert.equal(await nav.getAttribute("aria-modal"),null);
}

async function reports(f,p,mode,who,{mobile,zoom=false,reverse=false}){
  if(reverse)await rtl(p,"#workspace-navigation");
  await navigate(f,p,mode,"center-reports",mobile,true);
  const table=control(p,"region","Classroom activity table");
  const filter=control(p,"combobox","Filter by classroom");
  await filter.locator("option").nth(2).waitFor({state:"attached"});
  assert.equal(await filter.locator("option").count(),3);
  assert.equal(await table.getByRole("columnheader").count(),6);
  const counts=()=>table.locator("tbody tr").evaluateAll(rows=>rows.map(row=>[row.cells[0].textContent,row.cells[1].textContent]).sort());
  assert.equal(await table.getByRole("rowheader").count(),2);
  assert.deepEqual(await counts(),[["Studio closure-provider","2"],["Studio closure-staff","0"]]);
  await key(p,filter,"ArrowDown");
  const selected=await filter.inputValue();
  assert.ok(who.rooms.some(r=>r.id===selected));
  assert.deepEqual(await counts(),[["Studio closure-provider","1"]]);
  const download=f.button(p,"Export CSV");
  await p.keyboard.press("Tab");
  assert.ok(await focused(download));
  await p.keyboard.press("Shift+Tab");
  assert.ok(await focused(filter));
  await p.keyboard.press("Tab");
  const file=p.waitForEvent("download");
  const pending=response(p,"/api/account/report");
  await p.keyboard.press("Enter");
  const reply=await pending;
  assert.equal(reply.status(),200);
  assert.equal(reply.request().postDataJSON().classroomId,selected);
  const receipt=await file;
  assert.equal(receipt.suggestedFilename(),"sat-studio-center-report.csv");
  const csv=await readFile(await receipt.path(),"utf8");
  for(const room of who.rooms)assert.equal(csv.includes(room.name),room.id===selected);
  assert.ok(!csv.includes(f.centerFixtures.roomName));
  await reach(p,table);
  if(reverse)await rtl(p,"table");
  const metrics=await table.evaluate(el=>({
    width:innerWidth,zoom:devicePixelRatio,scrollable:el.scrollWidth>el.clientWidth,
    reduced:matchMedia("(prefers-reduced-motion: reduce)").matches,
    overflow:document.documentElement.scrollWidth-innerWidth,
  }));
  assert.equal(metrics.reduced,true);
  assert.equal(metrics.zoom,zoom?2:1);
  assert.ok(metrics.overflow<=2,JSON.stringify(metrics));
  if(mobile&&!zoom)assert.ok(metrics.scrollable,JSON.stringify(metrics));
  if(metrics.scrollable){
    await p.keyboard.press(reverse?"ArrowLeft":"ArrowRight");
    await p.waitForFunction(reverse=>{
      const x=document.querySelector('[aria-label="Classroom activity table"]').scrollLeft;
      return reverse?x<0:x>0;
    },reverse);
  }
  await p.keyboard.press("Tab");
  assert.ok(!(await focused(table)));
  if(reverse)await p.evaluate(()=>{document.documentElement.dir="ltr";});
  console.log("PASS: C17",mode,zoom?"200% zoom":mobile?"mobile RTL":"desktop","keyboard navigation, reports, filter and authorized CSV");
}

async function caseJourney(f,p,mode,who){
  const topic="Please verify "+mode+" classroom totals.";
  const answer="The recorded classroom total is correct for "+mode+".";
  const desk=page=>page.locator("details").filter({has:page.locator('textarea[name="summary"]')}).last();
  const show=async page=>{
    const box=desk(page);
    const loaded=await keyResponse(page,box.locator("summary").first(),"/api/cases","GET","Space");
    assert.equal(loaded.status(),200);
    await box.locator('textarea[name="summary"]:enabled').waitFor();
    return box;
  };
  const act=async(page,target)=>{
    const reply=await keyResponse(page,target,"/api/cases");
    assert.equal(reply.status(),200);
    return (await reply.json()).cases.find(c=>c.summary===topic);
  };
  const card=page=>desk(page).locator("article").filter({hasText:topic});
  await navigate(f,p,mode,"help",true,true);
  const box=await show(p);
  const category=box.locator('select[name="kind"]');
  await key(p,category,"ArrowDown");
  assert.equal(await category.inputValue(),"correction");
  await type(p,box.locator("textarea"),topic);
  const opened=await act(p,f.button(box,"Submit report"));
  assert.equal(opened.status,"open");
  assert.equal(opened.kind,"correction");
  await card(p).getByText(/correction .*open/).waitFor();
  const staff=async user=>{
    const page=await f.open(user,"en-US");
    await layout(f,page,"admin",mode);
    await page.goto("/?view=help");
    await page.locator(".role-admin").waitFor();
    await show(page);
    await card(page).waitFor();
    return page;
  };
  const owner=await staff("admin");
  const assigned=card(owner);
  await type(owner,assigned.getByRole("textbox"),"Confirm authorized enrollment records");
  const claim=await act(owner,f.button(assigned,"Assign to me"));
  assert.ok(claim.assignedToMe && claim.status==="assigned");
  await type(owner,assigned.locator('textarea[name="response"]'),answer);
  const review=await act(owner,f.button(assigned,"Request independent review"));
  assert.equal(review.status,"review");
  assert.equal(await f.button(assigned,"Approve response and close").count(),0);
  await owner.context().close();
  const ticket=async user=>{
    const id=(await f.request("/api/auth/me",{user})).user.id;
    return (await f.request("/api/cases",{user,expectedAccountId:id})).cases.find(c=>c.id===opened.id);
  };
  assert.equal((await ticket(who.user)).response,undefined);
  assert.equal(await ticket("managed-center"),undefined);
  const reviewer=await staff("invite-probe");
  const second=card(reviewer);
  await type(reviewer,second.getByRole("textbox"),"Cross-checked classroom enrollment");
  const closed=await act(reviewer,f.button(second,"Approve response and close"));
  assert.equal(closed.status,"closed");
  assert.equal(closed.response,answer);
  assert.deepEqual(closed.history.map(h=>h.action),["open","claim","respond","approve"]);
  assert.ok(closed.history.every(h=>h.reason && h.by && Number.isFinite(Date.parse(h.at))));
  assert.equal(closed.history[1].by,closed.history[2].by);
  assert.notEqual(closed.history[2].by,closed.history[3].by);
  await reviewer.reload();
  await show(reviewer);
  await key(reviewer,second.locator("summary").filter({hasText:"Case history"}));
  for(const entry of closed.history)await second.getByText(entry.reason,{exact:false}).last().waitFor();
  await reviewer.context().close();
  await p.reload();
  await show(p);
  await card(p).getByText(/correction .*closed/).waitFor();
  await card(p).getByText(answer,{exact:true}).waitFor();
  assert.equal(await card(p).getByText("Case history").count(),0);
  console.log("PASS: C17",mode,"keyboard correction, assignment, second administrator, protected history and persistent resolution");
}

async function layout(f,p,role,mode){
  const choice=p.locator("#role-mode-choice");
  await f.synced(p);
  if(!dynamicWorkspaceEnabled)assert.equal(await choice.count(),0);
  else if(await choice.inputValue()!==mode){
    await key(p,choice,mode==="dynamic"?"ArrowDown":"ArrowUp");
    await f.inspect(p,role,mode);
    await p.waitForFunction(()=>document.activeElement?.id==="role-mode-choice");
  }
  await p.reload();
  await f.inspect(p,role,mode);
}

async function revokeStaff(f,who,mode){
  const {request}=f;
  const name="closure-staff",room=who.rooms[0];
  const path="/api/center/classrooms/"+room.id;
  const grant=async scopes=>{
    const {classroom}=await request(path,{user:who.user});
    await request(path,{user:who.user,expectedAccountId:who.id,method:"POST",body:{
      action:"staff",staffId:who.staff.id,scopes,expectedRevision:classroom.revision,
    }});
  };
  await grant(["schedule"]);
  const page=await f.open(name,"en-US");
  await layout(f,page,"instructor",mode);
  await page.goto("/?view=instructor-centers");
  const duty=page.locator("details").filter({hasText:room.name}).last();
  await key(page,duty.locator("summary").first());
  page.once("dialog",dialog=>dialog.accept());
  const decision=await keyResponse(page,f.button(duty,"Accept duties"),"/api/center/staff");
  const accepted=(await decision.json()).duties.find(d=>d.id===room.id);
  assert.ok(accepted.classroom);
  assert.deepEqual(accepted.classroom.members,[]);
  assert.ok(!(await page.locator("main").innerText()).includes(who.rooms[1].name));
  await grant([]);
  const denied=await page.evaluate(async input=>(await fetch("/api/center/staff",{
    method:"POST",headers:{"content-type":"application/json","x-sat-request":"1","x-sat-account":input.id},
    body:JSON.stringify(input.change),
  })).status,{id:who.staff.id,change:{
    roomId:room.id,grantId:accepted.grantId,action:"event",kind:"lesson",eventAction:"create",
    title:"Denied event",startsAt:new Date(Date.now()+3600000).toISOString(),
    expectedRevision:accepted.classroom.revision,
  }});
  assert.equal(denied,403);
  await key(page,f.button(page,"Reload duties"),"Enter",true);
  await page.getByText("No duties assigned.",{exact:true}).waitFor();
  assert.equal(await duty.count(),0);
  const {classroom}=await request(path,{user:who.user});
  assert.deepEqual(classroom.events,[]);
  await page.context().close();
  console.log("PASS: C17",mode,"revoked staff write blocked, stale access removed, unshared classrooms isolated");
}

async function recoverCenter(f,p,mode,who){
  const {emailMessages,waitForAccountMail,cookieJars,request,button}=f;
  const ctx=await f.browser.newContext({baseURL:f.base,locale:"ar-EG",reducedMotion:"reduce",viewport:{width:390,height:844}});
  const login=await ctx.newPage();
  await login.goto("/?entry=login");
  await key(login,button(login,"Forgot password?"));
  const email=login.getByLabel("Email address",{exact:true});
  const password="Reset-campus-"+mode+"-578";
  await type(login,email,who.email);
  const from=emailMessages.length;
  const [started]=await Promise.all([
    response(login,"/api/auth/reset-request"),
    key(login,button(login,"Send recovery link")),
  ]);
  assert.equal(started.status(),200);
  const message=await waitForAccountMail(who.email,from);
  const url=new URL(message.text.match(/https?:\/\/\S+/)[0]);
  assert.equal(url.origin,f.base);
  assert.equal(url.searchParams.get("entry"),"reset");
  await login.goto(url.href);
  await type(login,login.getByLabel("New password",{exact:true}),password);
  await type(login,login.getByLabel("Confirm new password",{exact:true}),password);
  const [reset]=await Promise.all([
    response(login,"/api/auth/reset-confirm"),
    key(login,button(login,"Set new password")),
  ]);
  assert.equal(reset.status(),200);
  await control(login,"heading","Password reset successful").waitFor();
  await request("/api/workspace",{user:who.user,status:401});
  await p.bringToFront();
  await p.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await control(p,"heading","Your session expired").waitFor();
  assert.equal(await p.locator(".role-layout, textarea").count(),0);
  await key(p,control(p,"link","Sign in again"));
  await control(p,"heading","Welcome back").waitFor();
  await login.bringToFront();
  await key(login,button(login,"Sign in with new password"));
  await type(login,email,who.email);
  await type(login,login.locator("#auth-password"),password);
  await key(login,button(login,"Sign in"));
  await f.inspect(login,"center",mode);
  await login.reload();
  await f.inspect(login,"center",mode);
  const previous=cookieJars.get(who.user);
  // URL filtering on an HTTP loopback URL can exclude a Secure cookie
  // which Chrome accepts for this trustworthy origin.
  const session=(await ctx.cookies()).find(c=>c.domain===new URL(f.base).hostname && c.name===previous.split("=")[0]);
  assert.ok(session?.secure && session.httpOnly && session.value,"Reauthentication must issue a new session");
  const token=session.name+"="+session.value;
  assert.notEqual(token,cookieJars.get(who.user));
  cookieJars.set(who.user,token);
  assert.equal((await request("/api/auth/me",{user:who.user})).user.id,who.id);
  await ctx.close();
  console.log("PASS: C17",mode,"keyboard password recovery, old session invalidation and restored workspace");
}

export async function center(f){
  const who=await campus(f);
  for(const [visit,mode] of modes.entries()){
    const p=await f.open(who.user,"en-US");
    await layout(f,p,"center",mode);
    await navigate(f,p,mode,"settings",false);
    const accent=control(p,"combobox","Accent theme");
    const motion=control(p,"combobox","Animation intensity");
    await key(p,accent,"ArrowDown");
    const color=visit===0?"indigo":"forest";
    assert.equal(await accent.inputValue(),color);
    await key(p,motion,visit===0?"End":"ArrowUp");
    const intensity=visit===0?"off":"subtle";
    assert.equal(await motion.inputValue(),intensity);
    await f.synced(p);
    await p.reload();
    await f.inspect(p,"center",mode);
    assert.equal(await accent.inputValue(),color);
    assert.equal(await motion.inputValue(),intensity);
    await reach(p,accent);
    await reports(f,p,mode,who,{mobile:false});
    await f.bind(f.zoomed.context(),who.user);
    await settings(f.zoomed,"center",mode,f.inspect);
    assert.equal(await control(f.zoomed,"combobox","Accent theme").inputValue(),color);
    await reports(f,f.zoomed,mode,who,{mobile:true,zoom:true});
    await p.setViewportSize({width:390,height:844});
    await settings(p,"center",mode,f.inspect);
    await rtl(p,".appearance-settings");
    await reports(f,p,mode,who,{mobile:true,reverse:true});
    await caseJourney(f,p,mode,who);
    await revokeStaff(f,who,mode);
    await recoverCenter(f,p,mode,who);
    await p.context().close();
  }
}
