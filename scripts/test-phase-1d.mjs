import { availableWorkspaceModes, dynamicWorkspaceEnabled } from "../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";
import {mkdtemp,mkdir,writeFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {randomUUID} from "node:crypto";


export async function testPhase1D({request,base,cookieJars,adminEmail,adminPassword,registerAccount,centerFixtures,waitForAccountMail,emailMessages}) {
  assert.equal(new URL(base).hostname,"127.0.0.1");
  const roles = {
    student:["managed-student","managed-student-password"],
    instructor:["managed-teacher","managed-teacher-password"],
    parent:["parent","parent-fixture-password"],
    center:["managed-center","managed-center-password"],
    admin:["admin",adminPassword],
  };
  const me=async user=>(await request("/api/auth/me",{user})).user;
  const identities={};
  const endpoint = role=>"/api/account/display?role="+role;
  const access = (role,user,body,status=200)=>request(endpoint(role),{
    user,status,expectedAccountId:identities[role].id,method:body?"PUT":"GET",body,
  });
  await request(endpoint("student"),{status:401});
  for(const [role,[user,password]] of Object.entries(roles)){
    const peer="phase-d-"+role;
    identities[role]=await me(user);
    assert.equal(identities[role].role,role);
    await request("/api/auth/login",{method:"POST",user:peer,ip:"192.0.2.211",
      body:{email:role==="admin"?adminEmail:user+"@example.test",password}});
    assert.notEqual(cookieJars.get(peer),cookieJars.get(user));
    assert.equal((await me(peer)).id,identities[role].id);
    const original=await access(role,user);
    assert.equal(original.theme,"light");
    const change={patch:{theme:"dark"},expected:{theme:"light"}};
    const saved=await access(role,user,change);
    assert.equal(saved.theme,"dark");
    assert.deepEqual(await access(role,peer),saved);
    assert.deepEqual(await access(role,peer,change),saved);
    await access(role,peer,{...change,patch:{theme:"system"}},409);
    await access(role,peer,{...change,patch:{theme:"invalid"}},400);
    await access(role,role==="admin"?"parent":"admin",change,409);
    await request(endpoint(role==="student"?"admin":"student"),{user,expectedAccountId:identities[role].id,status:409});
    if(role==="student")await access(role,user,{expected:{accent:"default"},patch:{accent:"rose"}},400);
    if(role!=="instructor")await access(role,user,{expected:{alerts:"all"},patch:{alerts:"none"}},400);
    assert.deepEqual(await access(role,user,{expected:change.patch,patch:change.expected}),original);
    console.log("PASS: Phase 1D independent sessions, merged display and stale revisions",role);
  }
  const identity="phase-d-author",email=identity+"@example.test";
  const user=(await registerAccount(identity,{name:"Draft author",email,password:"phase-d-test-password",role:"student",preferredExam:"sat"})).user;
  const context={user:identity,expectedAccountId:user.id};
  await request(endpoint("student"),{...context,method:"PUT",body:{patch:{theme:"dark"},expected:{theme:"light"}}});
  const roleChange=role=>request("/api/admin/users",{user:"admin",method:"POST",body:{email,role,reason:"Isolated role switch verification"}});
  await roleChange("instructor");
  assert.equal((await request(endpoint("instructor"),context)).theme,"light");
  await request(endpoint("student"),{...context,status:409});
  const create=(body,status=201)=>request("/api/classrooms",{...context,method:"POST",body,status});
  const body={action:"create",name:"Recovery exercises",operation:randomUUID()};
  const room=await create(body);
  assert.deepEqual(await create(body),room);
  await create({...body,name:"Different room"},409);
  const task={operation:randomUUID(),title:"Reading exercises",kind:"quiz",section:"rw",count:5,durationMinutes:20,
    difficulty:"all",materialsDeclaration:"original"};
  const publish=(body,status=201)=>request("/api/classrooms/"+room.id+"/assignments",{...context,method:"POST",body,status});
  const pair=await Promise.all([publish(task),publish(task)]);
  assert.deepEqual(pair[0],pair[1]);
  await publish({...task,title:"Changed title"},409);
  const loaded=(await request("/api/classrooms/"+room.id,context)).room;
  assert.equal(loaded.assignments.length,1);
  assert.ok(!("submissionFingerprint" in loaded.assignments[0]));
  for(const action of ["rubric","feedback"])
    await request("/api/classrooms/"+room.id+"/"+action,{user:identity,expectedAccountId:identities.parent.id,method:"POST",body:{},status:409});
  console.log("PASS: Phase 1D same-account role isolation and duplicate classroom and activity submissions");

  const ticket=randomUUID();
  async function act(user,body,status=200){
    const expectedAccountId=(await me(user)).id;
    const data=await request("/api/cases",{user,expectedAccountId,method:body?"POST":"GET",body,status});
    return data.cases?.find(row=>row.id===ticket);
  }
  const center=roles.center[0];
  const reportInput={id:ticket,action:"open",kind:"correction",summary:"Check the center activity report."};
  assert.equal((await act(center,reportInput)).status,"open");
  assert.equal((await act(center,reportInput)).revision,1);
  assert.equal(await act("parent"),undefined);
  const claim={id:ticket,action:"claim",revision:1,reason:"Check the source report"};
  await act("parent",claim,403);
  await act("admin",claim);
  await act("admin",{id:ticket,revision:2,action:"respond",response:"The report counts enrolled seats."});
  assert.equal((await act(center)).response,undefined);
  const approve={id:ticket,revision:3,action:"approve",reason:"Verified reporting rules"};
  await act("admin",approve,403);
  const closed=await act("invite-probe",approve);
  assert.ok(closed.history.every(h=>h.reason&&h.by&&h.action&&Date.parse(h.at)));
  const receipt=await act("phase-d-center");
  assert.equal(receipt.status,"closed");
  assert.equal(receipt.response,closed.response);
  assert.equal(receipt.history,undefined);
  console.log("PASS: Phase 1D correction ownership, independent resolution, audit and persistence");
  if(process.env.SAT_BROWSER_TESTS!=="1")return;
  const {chromium}=await import("playwright");
  const browser=await chromium.launch({headless:true});
  // Chromium stores page zoom in logarithmic steps. Use a disposable profile
  // so the browser recomputes its CSS viewport, breakpoints and pixel ratio.
  const profile=await mkdtemp(join(tmpdir(),"sat-zoom-"));
  await mkdir(join(profile,"Default"));
  await writeFile(join(profile,"Default","Preferences"),JSON.stringify({
    partition:{default_zoom_level:{"x":Math.log(2)/Math.log(1.2)}}
  }));
  const zoomContext=await chromium.launchPersistentContext(profile,{channel:"chromium",baseURL:base,
    viewport:{width:1360,height:850},locale:"ar-EG",reducedMotion:"reduce"});
  const zoomed=zoomContext.pages()[0];
  zoomed.setDefaultTimeout(15000);
  const errors=[];
  const bind=async(ctx,user)=>{
    const [name,value]=cookieJars.get(user).split("=");
    await ctx.addCookies([{name,value,url:base,httpOnly:true}]);
  };
  const viewport=width=>({width,height:850});
  const open=async(user,locale)=>{
    const ctx=await browser.newContext({baseURL:base,locale,reducedMotion:"reduce",viewport:viewport(1360)});
    await bind(ctx,user);
    const page=await ctx.newPage();
    page.on("pageerror",e=>errors.push(e.message));
    page.setDefaultTimeout(15000);
    await page.addInitScript(()=>localStorage.setItem("sat-studio.workspace-theme.v2","dark"));
    await page.goto("/?view=settings");
    return page;
  };
  const synced=p=>p.getByText("Display synced for this account and role.",{exact:true}).waitFor();
  const inspect=async(p,role,mode)=>{
    const layout=p.locator(".role-layout.role-"+role+'[data-workspace-variant="'+mode+'"]');
    await layout.waitFor();
    await layout.locator(mode==="dynamic"?".dynamic-topbar":"#workspace-navigation .nav-group").first().waitFor({state:"attached"});
    if(new URL(p.url()).searchParams.get("view")==="settings") await synced(p);
    return layout;
  };
  const switchMode=async(p,role,mode)=>{
    if(!dynamicWorkspaceEnabled){
      assert.equal(mode,"ai");
      await inspect(p,role,mode);
      assert.equal(await p.locator("#role-mode-choice, #workspace-experience-switch, #student-workspace-setting").count(),0);
      return;
    }
    if(role==="student"){
      await button(p,"Switch workspace").press("Enter");
      const dialog=p.getByRole("dialog",{name:"Switch workspace",exact:true});
      const radio=dialog.getByRole("radio",{name:mode==="ai"?"AI Workspace":"Dynamic Workspace",exact:true});
      await radio.press("Space");
      assert.equal(await radio.isChecked(),true);
      await dialog.getByRole("button",{name:"Apply workspace"}).press("Enter");
      await dialog.waitFor({state:"hidden"});
      await p.waitForFunction(()=>document.activeElement?.id==="workspace-experience-switch");
    }else{
      const pick=p.getByRole("combobox",{name:"Workspace layout",exact:true});
      if(await pick.inputValue()!==mode){
        await pick.focus();
        await pick.press(mode==="ai"?"Home":"End");
        await inspect(p,role,mode);
        await p.waitForFunction(()=>document.activeElement?.id==="role-mode-choice");
        return;
      }
    }
    await inspect(p,role,mode);
  };
  const button=(p,name)=>p.getByRole("button",{name,exact:true});
  const size=p=>p.getByRole("combobox",{name:"Text size",exact:true});
  const desk=p=>p.locator("details").filter({has:p.locator('textarea[name="summary"]')}).last();
  const report=async(p)=>{
    const box=desk(p);
    await box.locator("summary").first().press("Enter");
    const field=box.locator('textarea[name="summary"]');
    await field.waitFor();
    return field;
  };
  let count=0;
  try{
    const author=await open(identity,"en-US");
    await synced(author);
    const directory=async()=>{
      await author.goto("/?view=classrooms");
      await author.locator(".hybrid-classroom-directory").waitFor();
    };
    await directory();
    const newRoom=button(author,"Create classroom").first();
    await newRoom.click();
    const name=author.getByLabel("Classroom name",{exact:true});
    await name.fill("Recovered workshop draft");
    await author.reload();
    await newRoom.click();
    assert.equal(await name.inputValue(),"Recovered workshop draft");
    await button(author,"Manage classroom").first().click();
    const compose=async()=>{
      await author.getByRole("link",{name:"Assignments",exact:true}).click();
      await button(author,"Create assignment").click();
    };
    await compose();
    const title=author.getByLabel("Title",{exact:true}).first();
    await title.fill("Draft lesson");
    await switchMode(author,"instructor",availableWorkspaceModes.at(-1));
    assert.equal(await title.inputValue(),"Draft lesson");
    await author.reload();
    await button(author,"Manage classroom").first().click();
    await compose();
    assert.equal(await title.inputValue(),"Draft lesson");
    await roleChange("student");
    await author.evaluate(()=>window.dispatchEvent(new Event("focus")));
    await author.getByRole("heading",{name:"Your session expired"}).waitFor();
    await author.goto("/?view=settings");
    await synced(author);
    assert.equal(await author.locator(".role-layout").getAttribute("data-workspace-theme"),"dark");
    assert.ok(!(await author.locator("main").innerText()).includes("Draft lesson"));
    await author.context().close();
    console.log("PASS: Phase 1D classroom and activity draft recovery and role change");
    for(const [role,[user,password]] of Object.entries(roles)){
      await bind(zoomContext,user);
      const p=await open(user,"ar-EG");
      const peer=await open("phase-d-"+role,"en-US");
      await Promise.all([synced(p),synced(peer)]);
      assert.equal(await p.locator(".role-layout").getAttribute("data-workspace-theme"),"light");
      const initial=await p.locator(".role-layout").getAttribute("data-workspace-variant");
      const modes=initial==="ai"?availableWorkspaceModes.toReversed():availableWorkspaceModes;
      for(const mode of modes){
        await switchMode(p,role,mode);
        await p.reload();
        const root=await inspect(p,role,mode);
        for(const theme of ["light","dark"]){
          if(await root.getAttribute("data-workspace-theme")!==theme)
            await button(p,"Switch to "+theme+" mode").press("Enter");
          await p.locator('[data-workspace-theme="'+theme+'"]').waitFor();
          await synced(p);
          await peer.reload();
          const other=await inspect(peer,role,mode);
          assert.equal(await other.getAttribute("data-workspace-theme"),theme);
          await zoomed.goto("/?view=settings");
          const enlarged=await inspect(zoomed,role,mode);
          assert.equal(await enlarged.getAttribute("data-workspace-theme"),theme);
          for(const page of [p,peer,zoomed]){
            for(const [width,zoom] of page===zoomed?[[1360,2]]:[[1360,1],[360,1]]){
              await page.setViewportSize(viewport(width));
              const facts=await page.evaluate(async ()=>{
                await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
                return {lang:document.documentElement.lang,text:document.querySelector("main").innerText,
                  reduced:matchMedia("(prefers-reduced-motion: reduce)").matches,
                  zoom:devicePixelRatio, viewport:innerWidth,
                  overflow:document.documentElement.scrollWidth-innerWidth};
              });
              assert.equal(facts.lang,"en");
              assert.match(facts.text,/Text size/);
              assert.doesNotMatch(facts.text,/\p{Script=Arabic}/u);
              assert.equal(facts.reduced,true);
              assert.equal(facts.zoom,zoom);
              assert.equal(facts.viewport,width/zoom);
              assert.ok(facts.overflow<=2,JSON.stringify({role,mode,theme,width,zoom,...{overflow:facts.overflow}}));
            }

          }
          // Direction stress is confined to this disposable page. No
          // language selector or RTL locale is enabled in the application.
          assert.equal(await zoomed.evaluate(()=>{
            const doc=document.documentElement;
            doc.dir="rtl";
            const fits=doc.scrollWidth<=innerWidth+2 && doc.lang==="en";
            doc.dir="ltr";
            return fits;
          }),true);
          count++;
          console.log("PASS: Phase 1D Chromium",role,mode,theme);
        }
        // Concurrent edits to text size must stay visible until resolved.
        await size(peer).press("End");
        await peer.locator('[data-text-size="largest"]').waitFor();
        await synced(peer);
        await p.context().setOffline(true);
        await size(p).press("ArrowDown");
        await button(p,"Retry display sync").waitFor();
        await p.context().setOffline(false);
        await button(p,"Keep my changes").press("Enter");
        await synced(p);
        assert.equal((await access(role,user)).text,"large");
        await size(p).press("Home");
        await synced(p);
        await p.context().setOffline(true);
        await button(p,"Switch to light mode").press("Enter");
        await button(p,"Retry display sync").waitFor();
        await p.context().setOffline(false);
        await synced(p);
        assert.equal((await access(role,user)).theme,"light");
        // Invalidate the other session while its settings are visible.
        // A stale tab must not be able to save into this role or a new one.
        const peerName="phase-d-"+role;
        const id=identities[role].id;
        const stale=await peer.evaluate(async ({id,role})=>{
          const result=await fetch("/api/account/display?role="+role,{
            headers:{"x-sat-request":"1","x-sat-account":id,"x-sat-owner":id+":"+(role==="student"?"parent":"student")}
          });
          return result.status;
        },{id,role});
        assert.equal(stale,401);
        await request("/api/auth/logout",{method:"POST",user:peerName,expectedAccountId:id});
        await peer.evaluate(()=>window.dispatchEvent(new Event("focus")));
        await peer.getByRole("heading",{name:"Your session expired"}).waitFor();
        assert.equal(await peer.locator(".role-layout").count(),0);
        if(mode===modes[0]){
          await request("/api/auth/login",{method:"POST",user:peerName,ip:"192.0.2.212",
            body:{email:role==="admin"?adminEmail:user+"@example.test",password}});
          await bind(peer.context(),peerName);
        }
        await p.goto("/?view=help");
        const draft="Report draft "+role+" "+mode;
        // Opening the desk fetches older cases. A slow response must not
        // interrupt typing or replace the new draft with the previous one.
        let release;
        const held = new Promise(resolve => { release = resolve; });
        await p.route("**/api/cases", async route => {
          await held;
          await route.continue();
        }, { times: 1 });
        const field=await report(p);
        const updating=desk(p).getByText("Updating requests…", { exact: true });
        try {
          await updating.waitFor();
          assert.ok(await field.isEditable());
          assert.ok(await button(p,"Submit report").isDisabled());
          await field.fill(draft);
        } finally {
          release();
        }
        await updating.waitFor({state:"hidden"});
        assert.equal(await field.inputValue(),draft);
        if(role!=="student"){
          await p.locator("#workspace-mobile-toggle").press("Enter");
          await p.waitForFunction(()=>!!document.activeElement?.closest("#workspace-navigation"));
        }
        await switchMode(p,role,modes.find(m=>m!==mode)??mode);
        assert.equal(await field.inputValue(),draft);
        await switchMode(p,role,mode);
        await p.reload();
        assert.equal(await (await report(p)).inputValue(),draft);
        await bind(p.context(),role==="parent"?"managed-student":"parent");
        await p.evaluate(()=>window.dispatchEvent(new Event("focus")));
        await p.getByRole("heading",{name:"Your session expired"}).waitFor();
        assert.equal(await p.locator("textarea").count(),0);
        await p.reload();
        assert.equal(await (await report(p)).inputValue(),"");
        await bind(p.context(),user);
        await p.setViewportSize(viewport(1360));
        await p.goto("/?view=settings");
        await synced(p);
      }
      await p.context().close();await peer.context().close();
    }
    const checks=await import("./test-phase-1d-closure.mjs");
    const fixture={request,base,cookieJars,registerAccount,waitForAccountMail,emailMessages,centerFixtures,button,open,switchMode,inspect,synced,bind,zoomed,browser};
    await checks.practice(fixture);
    await checks.languages(fixture);
    await checks.teaching(fixture);
    await checks.center(fixture);
    assert.deepEqual(errors,[]);
    assert.equal(count,5*2*availableWorkspaceModes.length);
  }finally{
    await browser.close();
    await zoomContext.close();
    await rm(profile,{recursive:true,force:true});
  }
}
