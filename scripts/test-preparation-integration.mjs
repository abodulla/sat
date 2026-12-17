import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

export async function verifyPreparation({
  request,
  registerAccount,
  student,
  adminId,revokeDuringRead,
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
  await request(path, { ...actor, status: 409 });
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
  const backups="/api/workspace/backups";
  const date=(await request(backups,other)).backups[0].date;
  const {backup}=await request(backups+"?date="+date,other);
  const saved=await request("/api/workspace",{...other,method:"PUT",body:{data:{...device.data,target:1510},expectedRevision:rollback.revision}});
  const rolled=await request(backups,{...other,method:"POST",body:{date,expectedRevision:saved.revision,expectedBackupRevision:backup.revision}});
  assert.deepEqual(rolled.data.activePractice,draft);
  const checksum=(await request(backups,other)).rollback;
  assert.match(checksum,/^[a-f0-9]{64}$/);
  const undo={method:"POST",body:{date:"undo",expectedRevision:rolled.revision,expectedBackupRevision:checksum}};
  await request(backups,{...undo,user:"sibling",status:409});
  const undone=await request(backups,{...other,...undo});
  assert.equal(undone.data.target,1510);
  assert.deepEqual(undone.data.activePractice,draft);
  await request(backups,{...other,...undo,status:409});
  await report("guardian-1",403);
  console.log("PASS: siblings, two guardians, pending instructor, revocation during export, account isolation, daily restore and version-bound undo.");

  // Move only fixture dates to exercise the full independent check without
  // sleeping for 48 hours or changing the application clock.
  const recoveryBank=JSON.parse(await readFile(new URL("../lib/content/mastery-skills.json",import.meta.url),"utf8"));
  const history=[];
  const saveSet=async(id,answers,daysAgo)=>{
    const graded=await request("/api/practice/grade",{...other,method:"POST",body:{sessionId:id,answers}});
    const date=new Date(Date.now()-daysAgo*86400000).toISOString();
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
  await request("/api/workspace",{...other,method:"PUT",body:{data:{...beforeCheck,practices:history}}});
  const independentId=crypto.randomUUID();
  const independent=(await request(pathFor(independentId),other)).questions;
  assert.equal(independent.length,1);
  assert.ok(!build.some(q=>q.id===independent[0].id));
  await saveSet(independentId,solutions(independent),0);
  assert.equal((await cycle()).status,"verified");
  console.log("PASS: exact skill grading, reserved questions, 24-hour rejection and independent 48-hour verification.");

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
  await chat(admin, { action: "pause" });
  assert.deepEqual((await chat(actor)).posts, []);
  await chat(other, { action: "send", text: "After pause" }, 409);
  console.log(
    "PASS: private invitation issuance, practice on two sessions, rollback, student-only chat, moderation, reporting, blocking and pause.",
  );
}
