import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

export async function verifyPreparation({
  request,
  registerAccount,
  student,
  adminId,revokeDuringRead,deliveryCount,corruptBackup,setFixtureTime,openUpdates,
}) {
  const peer = await registerAccount("peer", {
    email: "peer@example.test",
    name: "Test Peer",
    role: "student",
    password: "isolated-test-peer",
  });
  const admin = { user: "admin", expectedAccountId: adminId };
  const actor = { user: "student", expectedAccountId: student.user.id };
  const other = { user: "peer", expectedAccountId: peer.user.id };
  const issue = {
    method: "POST",
    body: { email: "pending-peer@example.test", role: "student" },
  };
  await request("/api/admin/invitations", { ...issue, ...actor, status: 403 });
  await request("/api/admin/invitations", {
    ...issue,
    ...admin,
    expectedAccountId: peer.user.id,
    status: 409,
  });
  const invite = await request("/api/admin/invitations", {
    ...issue,
    ...admin,
  });
  assert.match(invite.path, /^\/\?entry=register#invite=[a-f0-9]{64}$/);
  assert.ok(invite.expiresAt > Date.now());

  const questions = (
    await request("/api/questions?section=math&count=5", other)
  ).questions;
  const ids = questions.map((q) => q.id);
  const draft = {
    id: crypto.randomUUID(),
    section: "math",
    category: "all",
    difficulty: "all",
    freshOnly: false,
    questionIds: ids,
    index: 2,
    start: Date.now(),
    timerMinutes: 15,
    answers: { [ids[0]]: 1 },
    guesses: [ids[0]],
    reflections: { [ids[0]]: {hint: 1, hintAt: [3]} },
  };
  const initial = await request("/api/workspace", other);
  const save = {
    ...other,
    method: "PUT",
    body: {
      expectedRevision: initial.revision,
      data: { ...initial.data, activePractice: draft },
    },
  };
  await request("/api/workspace", save);
  const device = await request("/api/auth/login", {
    user: "peer-device",
    ip: "198.51.100.87",
    method: "POST",
    body: { email: "peer@example.test", password: "isolated-test-peer" },
  });
  assert.deepEqual(device.data.activePractice, draft);
  const path = "/api/questions?view=resume&id=" + draft.id;
  assert.deepEqual(
    (await request(path, { user: "peer-device" })).questions,
    questions,
  );
  const resumed=await request(path, {user:"peer-device"});
  assert.deepEqual(resumed.savedDraft,draft);
  await request(path, { ...actor, status: 409 });
  await request(path, {user:"peer-device",expectedAccountId:student.user.id,status:409});
  await request("/api/workspace", {
    ...save,
    status: 400,
    body: {
      ...save.body,
      data: { ...initial.data, activePractice: { ...draft, index: 999 } },
    },
  });
  const restored = await request("/api/workspace", {
    ...other,
    method: "PUT",
    body: { expectedRevision: device.revision, data: initial.data },
  });
  await request("/api/workspace", {
    ...save,
    status: 409,
    body: { ...save.body, expectedRevision: device.revision },
  });
  const rollback = await request("/api/workspace", {
    ...other,
    method: "PUT",
    body: { expectedRevision: restored.revision, data: device.data },
  });
  assert.deepEqual(
    (await request("/api/workspace", other)).data.activePractice,
    draft,
  );
  assert.equal(rollback.revision, device.revision);

  await request("/api/workspace", {
    ...save, status:409, body:{expectedRevision:rollback.revision,
      data:{...device.data,activePractice:{...draft,reflections:{}}}},
  });

  // Both devices finish the same draft. An in-flight conflict can be retried,
  // but cannot produce another receipt or silently replace a confirmed guess.
  const reflections = {
    [ids[0]]: {note: "My first approach", compare: [0, 2], hint: 2, hintAt: [3, 6], seconds: 9},
  };
  const gradeDraft = (user, status, guessed = true, notes = reflections) =>
    request("/api/practice/grade", { user, method:"POST", status,
      expectedAccountId: peer.user.id, body:{sessionId:draft.id,reflections:notes,
      answers:ids.map((id,i)=>({id,answer:i===0?1:-1,guessed:i===0&&guessed}))}});
  const simultaneous = await Promise.all(["peer","peer-device"].map(user=>gradeDraft(user,[200,409])));
  const confirmed = await gradeDraft("peer-device",200);
  assert.ok(simultaneous.some(r=>r.submittedAt === confirmed.submittedAt));
  assert.ok(simultaneous.every(r=>r.error || r.submittedAt === confirmed.submittedAt));
  assert.equal(confirmed.review[0].guessed,true);
  assert.equal(confirmed.review[0].assisted,true, "The grade derives assistance from the hint history");
  assert.deepEqual(confirmed.reflections,reflections);
  assert.deepEqual(await gradeDraft("peer",200,true,{
    [ids[0]]:{...reflections[ids[0]],note:"Newer retry",seconds:40},
  }),confirmed,"A retry must return the saved reasoning and timing");
  await gradeDraft("peer",409,false);
  await gradeDraft("peer-device",409,true,{});
  await gradeDraft("peer",400,true,{foreign:{hint:1}});
  const confirmedPractice={
    ...confirmed, id:draft.id, date:new Date(confirmed.submittedAt).toISOString(),
    section:draft.section, category:draft.category, questionIds:ids, answers:draft.answers, seconds:9,
  };
  const replaceConfirmation = row => request("/api/workspace", {
    ...other,method:"PUT",status:409,
    body:{expectedRevision:rollback.revision,data:{...device.data, practices:[row]}},
  });
  await replaceConfirmation({...confirmedPractice, reflections:{}});
  await replaceConfirmation({...confirmedPractice, answers:{[ids[0]]:0}});
  await replaceConfirmation({...confirmedPractice, questionIds:ids.slice().reverse()});

  const accounts = {};
  for(const [user,role] of [["guardian-1","parent"],["guardian-2","parent"],["sibling","student"],["instructor-applicant","student"]]){
    accounts[user]=await registerAccount(user,{email:user+"@example.test",role,name:user==="sibling"?"ليلى أحمد":"Fixture "+user,password:"isolated-another-session",
      ...(user==="instructor-applicant"?{requestedRole:"instructor"}:{})});
  }
  const child=accounts.sibling.user;
  const guardian=accounts["guardian-1"].user;
  const consent=(user,body)=>request("/api/consent-links",{user,method:"POST",body:{kind:"parent",...body}});
  const projection=async user=>(await request("/api/consent-links?kind=parent",{user})).links;
  for(const user of ["guardian-1","guardian-2"]){
    for(const target of ["peer","sibling"]){
      if(user==="guardian-2" && target==="peer")continue;
      await consent(user,{action:"request",email:target+"@example.test"});
      await consent(target,{action:"approve",requesterId:accounts[user].user.id,
        permissions:{scores:target==="peer",activity:target==="sibling"&&user==="guardian-2",attendance:false,calendar:false,assignments:false}});
    }
  }
  const family=await projection("guardian-1");
  assert.equal(family.length,2);
  assert.deepEqual(family.find(l=>l.id===child.id).progress,{});
  assert.equal((await projection("guardian-2")).length,1);
  const secondChild=(await projection("guardian-2"))[0];
  assert.equal(secondChild.name,"ليلى أحمد");
  assert.equal(secondChild.progress.practiceSessions,0);
  assert.equal(secondChild.progress.target,undefined);
  const shareAttendance=enabled=>consent("sibling",{action:"sharing",scope:"attendance",requesterId:guardian.id,enabled});
  const updates="/api/consent-links/updates";
  for(const [user,status,expectedAccountId] of [["guest",401],["peer",403,peer.user.id],
    ["guardian-1",409],["guardian-1",409,child.id]]) {
    await request(updates,{method:"POST",user,status,expectedAccountId});
  }
  await request(updates,{method:"POST",user:"guardian-1",status:403,expectedAccountId:guardian.id,requestOrigin:"https://different.example.test"});
  const parentTwo = accounts["guardian-2"].user.id;
  const monitor = await openUpdates("guardian-1",guardian.id);
  const secondMonitor = await openUpdates("guardian-1",guardian.id);
  const isolated = await openUpdates("guardian-2",parentTwo);
  try {
    await shareAttendance(true);
    assert.equal(await monitor.next(),"data: changed");
    assert.equal(await secondMonitor.next(),"data: changed");
    await shareAttendance(false);
    assert.equal(await monitor.next(),"data: changed");
    // A heartbeat on an unrelated guardian's stream must be its first event.
    assert.equal(await isolated.next(),"data: pulse");
  } finally {monitor.close();secondMonitor.close();isolated.close();}
  console.log("PASS: authenticated push reaches both guardian sessions without exposing learner data or notifying the other guardian.");
  await shareAttendance(true);
  const attendanceOnly=(await projection("guardian-1")).find(l=>l.id===child.id);
  assert.deepEqual(attendanceOnly.attendance,[]);
  assert.equal(acceptsAssignments(attendanceOnly),false);
  function acceptsAssignments(link){return link.shareAssignments||link.assignments!==undefined;}
  assert.deepEqual(attendanceOnly.progress,{});
  assert.equal((await projection("guardian-2"))[0].attendance,undefined);
  const recheck=user=>consent(user,{action:"recheck", links:[{
    id:child.id,requestedAt:attendanceOnly.requestedAt,updatedAt:attendanceOnly.updatedAt,
    permissions:attendanceOnly.permissions}]});
  assert.deepEqual(await recheck("guardian-1"),{current:true});
  assert.deepEqual(await recheck("guardian-2"),{current:false});
  await shareAttendance(false);
  assert.deepEqual(await recheck("guardian-1"),{current:false});
  assert.equal((await projection("guardian-1")).find(l=>l.id===child.id).attendance,undefined);
  assert.equal((await projection("guardian-2"))[0].progress.practiceSessions,0);
  const report=(user,status)=>request("/api/account/report",{user,expectedAccountId:accounts[user].user.id,
    method:"POST",status,body:{studentId:peer.user.id}});
  await report("guardian-2",403);
  await report("guardian-1",200);
  revokeDuringRead(peer.user.id,guardian.id);
  await report("guardian-1",403);
  assert.equal((await projection("guardian-1")).find(l=>l.id===peer.user.id)?.progress,undefined);
  await request("/api/agent",{user:"guardian-1",method:"POST",status:403,body:{goal:"Show my child's scores",studentId:peer.user.id}});
  await request("/api/workspace",{user:"sibling",expectedAccountId:peer.user.id,status:409});
  const applicant=accounts["instructor-applicant"].user;
  assert.equal((await request("/api/access-requests",{user:"instructor-applicant"})).request.status,"pending");
  await request("/api/student-chat",{user:"instructor-applicant",expectedAccountId:applicant.id,status:403});
  await request("/api/question-bank",{user:"instructor-applicant",status:403});
  const outgoingBefore=deliveryCount();
  const backups="/api/workspace/backups";
  const date=(await request(backups,other)).backups[0].date;
  const {backup}=await request(backups+"?date="+date,other);
  const saved=await request("/api/workspace",{...other,method:"PUT",body:{data:{...device.data,target:1510},expectedRevision:rollback.revision}});
  const restoreRequest={...other,method:"POST",body:{date,expectedRevision:saved.revision,expectedBackupRevision:backup.revision}};
  const repair=corruptBackup(peer.user.id,date);
  try {
    await request(backups,{...restoreRequest,status:404});
    assert.equal((await request("/api/workspace",other)).revision,saved.revision);
  } finally {repair();}
  const rolled=await request(backups,{...other,method:"POST",body:{date,expectedRevision:saved.revision,expectedBackupRevision:backup.revision}});
  assert.deepEqual(rolled.data.activePractice,draft);
  await report("guardian-1",403);
  assert.equal((await projection("guardian-2"))[0].progress.practiceSessions,0);
  const checksum=(await request(backups,other)).rollback;
  assert.match(checksum,/^[a-f0-9]{64}$/);
  const undo={method:"POST",body:{date:"undo",expectedRevision:rolled.revision,expectedBackupRevision:checksum}};
  await request(backups,{...undo,user:"sibling",status:409});
  const undone=await request(backups,{...other,...undo});
  assert.equal(undone.data.target,1510);
  assert.deepEqual(undone.data.activePractice,draft);
  await request(backups,{...other,...undo,status:409});
  await report("guardian-1",403);
  assert.equal(deliveryCount(),outgoingBefore,"Restore and undo may not trigger mail.");
  console.log("PASS: siblings, two guardians, pending instructor, revocation during export, account isolation, daily restore and version-bound undo.");

  // Move only fixture dates to exercise the full independent check without
  // sleeping for 48 hours or changing the application clock.
  const recoveryBank=JSON.parse(await readFile(new URL("../lib/content/mastery-skills.json",import.meta.url),"utf8"));
  const history=[];
  const saveSet=async(id,answers,daysAgo)=>{
    const graded=await request("/api/practice/grade",{...other,method:"POST",body:{sessionId:id,answers}});
    const date=new Date(graded.submittedAt-daysAgo*86400000).toISOString();
    if(daysAgo)setFixtureTime(peer.user.id,id,date);
    history.unshift({id,date,seconds:30,section:"math",category:"Problem Solving & Data Analysis",...graded,
      questionIds:answers.map(q=>q.id),answers:Object.fromEntries(answers.map(q=>[q.id,q.answer]))});
    const {data}=await request("/api/workspace",other);
    await request("/api/workspace",{...other,method:"PUT",body:{data:{...data,activePractice:undefined,practices:history}}});
  };
  await saveSet(crypto.randomUUID(),[{id:"studio-math-030",answer:-1}],4);
  const pathFor=id=>"/api/questions?section=math&category=Problem%20Solving%20%26%20Data%20Analysis&freshOnly=1&skill=ratios-rates&count=5&sessionId="+id;
  const solutions=set=>set.map(q=>({id:q.id,answer:recoveryBank.find(x=>x.id===q.id).correct}));
  const cycle=async()=>(await request("/api/account/learning-feature?feature=mastery.recovery",other)).cycles.find(c=>c.skill==="ratios-rates");
  const buildId=crypto.randomUUID();
  const build=(await request(pathFor(buildId),other)).questions;
  assert.equal(build.length,5);
  assert.ok(build.every(q=>q.skill==="ratios-rates"&&q.id.startsWith("mastery-")&&!("correct" in q)));
  await request("/api/practice/grade",{...actor,method:"POST",status:403,body:{sessionId:buildId,answers:solutions(build)}});
  await saveSet(buildId,solutions(build),1);
  assert.equal((await cycle()).status,"building");
  await request(pathFor(crypto.randomUUID()),{...other,status:409});
  history[0].date=new Date(Date.now()-49*3600000).toISOString();
  const beforeCheck=(await request("/api/workspace",other)).data;
  await request("/api/workspace",{...other,method:"PUT",status:409,body:{data:{...beforeCheck,practices:history}}});
  await request(pathFor(crypto.randomUUID()),{...other,status:409});
  setFixtureTime(peer.user.id,buildId,history[0].date);
  await request("/api/workspace",{...other,method:"PUT",body:{data:{...beforeCheck,practices:history}}});
  const independentId=crypto.randomUUID();
  const independent=(await request(pathFor(independentId),other)).questions;
  assert.equal(independent.length,1);
  assert.ok(!build.some(q=>q.id===independent[0].id));
  await saveSet(independentId,solutions(independent),0);
  assert.equal((await cycle()).status,"verified");
  console.log("PASS: exact skill grading, reserved questions, 24-hour rejection and independent 48-hour verification.");

  const ticket=crypto.randomUUID();
  const cases=(who,body,status=200)=>request("/api/cases",{...who,status,...(body?{method:"POST",body}:{})});
  const caseIssue={id:ticket,action:"open",kind:"correction",summary:"Check the units in the sample problem."};
  await Promise.all([cases(actor,caseIssue),cases(actor,caseIssue)]);
  assert.equal((await cases(actor)).cases.length,1);
  assert.equal((await cases(other)).cases.length,0);
  const claim={id:ticket,action:"claim",reason:"Review the reported issue",revision:1};
  await cases(other,claim,403);
  const assist=(who,body,status=200)=>request("/api/assistant",{...who,method:"POST",body,status});
  const summary={kind:"case",subject:ticket,requestId:crypto.randomUUID(),confirmed:true};
  await assist(actor,summary,403);
  await assist(admin,summary,403);
  await cases(admin,claim);
  await assist(admin,{...summary,confirmed:false},400);
  const draftResponse=await assist(admin,summary);
  assert.match(draftResponse.draft,/Review/);
  await assist(admin,summary,409);
  await cases(admin,claim,409);
  await cases(admin,{id:ticket,action:"respond",response:"Independent review required.",revision:2});
  await cases(admin,{id:ticket,action:"approve",revision:3},403);
  const pending=(await cases(actor)).cases[0];
  assert.equal(pending.status,"review");
  assert.ok(!("response" in pending || "history" in pending));
  const chat = (who, body, status = 200) =>
    request("/api/student-chat", {
      ...who,
      status,
      ...(body ? { method: "POST", body } : {}),
    });
  for (const user of ["parent", "teacher", "center"])
    await chat({ user }, undefined, 403);
  await chat({ ...actor, expectedAccountId: adminId }, undefined, 409);
  await chat(actor, { action: "send", text: "Before opening" }, 409);
  await chat(actor, { action: "resume" }, 403);
  await chat(admin, { action: "resume" });
  await chat(admin, { action: "send", text: "Staff posting" }, 403);
  await chat(actor, { action: "send", text: "email@example.test" }, 400);
  await chat(actor, { action: "send", text: "رقمي ٠١٢ ٣٤٥ ٦٧٨٩" }, 400);
  const message={action:"send",clientId:crypto.randomUUID(),text:"Can we review slope?"};
  await Promise.all([chat(actor,message),chat(actor,message)]);
  assert.equal((await chat(admin)).posts.length,1);
  assert.deepEqual((await chat(other)).posts, []);
  const first = (await chat(admin)).posts[0].id;
  await chat(other, { action: "approve", postId: first }, 403);
  await chat(admin, { action: "approve", postId: first });
  const shown = (await chat(other)).posts;
  assert.equal(shown.length, 1);
  assert.equal((await chat(other)).activity.unread,1);
  const prefs=await chat(other,{action:"preferences",muted:true,quietStart:22,quietEnd:6});
  assert.equal(prefs.activity.notify,false);
  await chat(other,{action:"read",ids:[first]});
  assert.equal((await chat(other)).activity.unread,0);
  assert.equal((await chat(other)).activity.quietEnd,6);
  assert.ok(!JSON.stringify(shown).includes(student.user.id));
  await chat(other, { action: "report", postId: first, reason: "spam" });
  assert.deepEqual((await chat(actor)).posts, []);
  assert.deepEqual((await chat(admin)).posts[0].reasons, ["spam"]);
  await chat(admin, { action: "remove", postId: first });
  await chat(actor, { action: "send", text: "كيف أحسب الميل؟" });
  const second = (await chat(admin)).posts[0].id;
  await chat(admin, { action: "approve", postId: second });
  assert.equal((await chat(other)).posts[0].text, "كيف أحسب الميل؟");
  await chat(other, { action: "block", postId: second });
  assert.deepEqual((await chat(other)).posts, []);
  await chat(admin,{action:"escalate",postId:second});
  assert.equal((await chat(admin)).posts[0].status,"escalated");
  await chat(admin,{action:"remove",postId:second});
  assert.deepEqual((await chat(admin)).posts,[]);
  await chat(actor,{action:"appeal",postId:first});
  await chat(other,{action:"appeal",postId:first},403);
  assert.equal((await chat(admin)).cases[0].id,first);
  await chat(admin,{action:"uphold",postId:first});
  const appealMessage=await chat(other,{action:"send",text:"How do I graph a line?"});
  assert.equal(appealMessage.audit,undefined);
  const caseId=(await chat(admin)).posts[0].id;
  await chat(admin,{action:"suspend",postId:caseId});
  await chat(other,{action:"send",text:"Hidden"},403);
  assert.equal((await chat(other)).suspended,true);
  await chat(other,{action:"appeal",postId:caseId});
  await chat(admin,{action:"grant",postId:caseId});
  assert.equal((await chat(other)).suspended,false);
  const log=(await chat(admin)).audit;
  for(const action of ["send","approve","block","report","escalate","suspend","appeal","uphold","grant"])
    assert.ok(log.some(entry=>entry.action===action));
  assert.ok(!JSON.stringify(log).includes("How do I graph"));
  await chat(admin, { action: "pause" });
  assert.deepEqual((await chat(actor)).posts, []);
  await chat(other, { action: "send", text: "After pause" }, 409);
  console.log(
    "PASS: private invitation issuance, practice on two sessions, rollback, student-only chat, moderation, reporting, blocking and pause.",
  );
}
