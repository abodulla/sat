import { dynamicWorkspaceEnabled } from "../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";
export async function testInstitution({
  base, cookieJars, request, values, storagePrefix,
  teacher,
  center,
  roomId,
  learner,
}) {
  const owner = { user: "managed-center", expectedAccountId: center.user.id };
  const admin = {
    user: "admin",
    expectedAccountId: (await request("/api/auth/me", { user: "admin" })).user
      .id,
  };
  const staff = (await request("/api/auth/me", { user: "teacher2" })).user;
  const delegate = { user: "teacher2", expectedAccountId: staff.id };
  const roomUrl = "/api/center/classrooms/" + roomId;
  const latest = async () => (await request(roomUrl, owner)).classroom;
  const grant = async (scopes, status = 200, expiresAt) =>
    request(roomUrl, {
      ...owner,
      method: "POST",
      status,
      body: {
        action: "staff",
        scopes,
        staffId: staff.id,
        expiresAt,
        expectedRevision: (await latest()).revision,
      },
    });
  const duties = (data, status = 200) =>
    request("/api/center/staff", {
      ...delegate,
      method: data ? "POST" : "GET",
      body: data,
      status,
    });
  const consent = (user, body) =>
    request("/api/consent-links", {
      method: "POST",
      user,
      body: { kind: "center", ...body },
    });
  await grant(["schedule"], 403);
  await consent(owner.user, { action: "request", email: staff.email });
  await consent(delegate.user, {
    action: "approve",
    requesterId: center.user.id,
  });
  await grant(["schedule"], 400, Date.now() - 1);
  await grant(["schedule"], 200, Date.now() + 3600000);
  const duty = (await duties()).duties.find((r) => r.id === roomId);
  assert.equal(duty.classroom, undefined);
  const binding = { roomId, grantId: duty.grantId };
  await duties(
    {
      ...binding,
      action: "event",
      expectedRevision: (await latest()).revision,
    },
    403,
  );
  const view = (
    await duties({ ...binding, action: "accept-duty" })
  ).duties.find((d) => d.id === roomId).classroom;
  assert.equal(view.code, "");
  assert.deepEqual(
    [view.members, view.pendingMembers, view.attendance],
    [[], [], []],
  );
  assert.ok(view.events.length);
  assert.ok(!JSON.stringify(view).includes(learner.user.id));
  await duties(
    { ...binding, action: "attendance", expectedRevision: view.revision },
    403,
  );
  const event = {
    ...binding,
    action: "event",
    kind: "lesson",
    eventAction: "create",
    title: "Staff session",
    description: "Local",
    startsAt: new Date(Date.now() + 9000000).toISOString(),
    expectedRevision: view.revision,
  };
  const next = (await duties(event)).duties.find(
    (d) => d.id === roomId,
  ).classroom;
  const added = next.events.find((item) => item.title === event.title);
  assert.ok(added);
  await duties({
    ...event,
    eventAction: "delete",
    eventId: added.id,
    expectedRevision: next.revision,
  });
  await grant([]);
  await duties(event, 403);
  assert.equal((await duties()).duties.length, 0);
  await grant(["attendance"]);
  await consent(delegate.user, {
    action: "revoke",
    requesterId: center.user.id,
  });
  assert.equal((await duties()).duties.length, 0);
  await grant([]);
  const endpoint = "/api/center/seats",
    adminUrl = endpoint + "?center=" + center.user.id;
  const customer = (body, status = 200) =>
    request(endpoint, { ...owner, method: "POST", status, body });
  const provision = {
    action: "provision",reason:"Weekly program",
    expected: "initial",
    days: 7,
    count: 1,
    limits: { tutor: 60, agent: 60, coach: 60 },
  };
  await customer(provision, 403);
  await request(adminUrl, { ...delegate, status: 403 });
  const cap = await request(adminUrl, {
    ...admin,
    body: provision,
    method: "POST",
  });
  const allocate = {
    expected: cap.revision,
    action: "grant",reason:"Confirmed course enrollment",
    classroom: roomId,
    learner: learner.user.id,
  };
  await customer({ ...allocate, learner: teacher.user.id }, 403);
  const seats = await Promise.all([
    customer(allocate, [200, 409]),
    customer(allocate, [200, 409]),
  ]);
  assert.equal(seats.filter((r) => r.used === 1).length, 1);
  const paid = seats.find((r) => r.used === 1);
  assert.equal(paid.history.at(-1).reason,"Confirmed course enrollment");
  assert.equal(paid.history.at(-1).actor,"You");
  assert.equal(paid.history.at(-1).action,"grant");
  assert.ok(paid.history.at(-1).at>0);
  assert.ok(
    !JSON.stringify(await request(adminUrl, admin)).includes(learner.user.id),
  );
  const access = () =>
    request("/api/account/study-access", {
      user: "managed-student",
      expectedAccountId: learner.user.id,
    });
  assert.ok((await access()).planNames.some((s) => s.startsWith("Sponsored")));
  assert.ok((await access()).features.tutor >= 60);
  const ledgerKey = storagePrefix+"center-seats:v1:"+center.user.id;
  const ledger = JSON.parse(values.get(ledgerKey));
  const sponsorship = (await access()).coverage.find(c=>c.source==="sponsorship");
  assert.equal(sponsorship.endsAt,new Date(ledger.budget.until).toISOString());
  assert.deepEqual(sponsorship.allowances,provision.limits);
  const checkCoverage = async active=>{
    if(process.env.SAT_BROWSER_TESTS!=="1")return;
    assert.equal(new URL(base).hostname,"127.0.0.1");
    const {chromium}=await import("playwright");
    const {switchStudentWorkspace}=await import("./test-student-workspaces-browser.mjs");
    const browser=await chromium.launch({headless:true});
    try {
      const page=await browser.newPage({baseURL:base,locale:"ar-EG",reducedMotion:"reduce"});
      const [name,value]=cookieJars.get("managed-student").split("=");
      await page.context().addCookies([{name,value,url:base,httpOnly:true}]);
      await page.goto("/?view=billing");
      const limits=page.getByRole("region",{name:"Hourly AI limits"});
      await limits.locator("dl").waitFor();
      const initial=await page.locator(".role-layout").getAttribute("data-workspace-variant");
      for(const mode of dynamicWorkspaceEnabled ? [initial==="ai"?"dynamic":"ai",initial] : ["ai"]){
        await switchStudentWorkspace(page,mode);
        const text=await limits.innerText();
        assert.doesNotMatch(text,/\p{Script=Arabic}/u);
        if(active){
          const exact=limits.locator('time[datetime="'+sponsorship.endsAt+'"]');
          await exact.waitFor();
          assert.match(text,/Sponsored/);
          assert.match(text,/60\/hour/);
          assert.match(await exact.innerText(),/[A-Za-z]{3} \d+, \d{4}/);
        }else{
          assert.doesNotMatch(text,/Sponsored/);
          assert.match(text,/Family gift/);
          assert.match(text,/Personal/);
          assert.equal(await limits.locator("time").count(),2);
        }
      }
    } finally {await browser.close();}
    console.log("PASS: Phase 1D Chromium student coverage in available layouts",active?"with sponsorship":"after expiration");
  };
  await checkCoverage(true);
  // Only the in-memory billing fixture receives these two independent passes.
  const index = storagePrefix+"billing:v1:beneficiary:"+learner.user.id;
  const saved = values.get(index);
  const ids = ["a3","a4"].map(pair=>"sat_"+pair.repeat(20));
  const key = id=>storagePrefix+"billing:v1:order:"+id;
  const endsAt = new Date(Date.now()+3600000).toISOString();
  ids.forEach((id,i)=>values.set(key(id),JSON.stringify({
    version:1,id,mode:"live",status:"paid",buyerId:i?teacher.user.id:learner.user.id,
    beneficiaryId:learner.user.id,createdAt:new Date().toISOString(),
    plan:{name:"Pass "+i,entitlements:{tutor:9+i,agent:8-i,coach:6}},
    pass:{startsAt:new Date(Date.now()-60000).toISOString(),endsAt,state:"active"},
  })));
  values.set(index,JSON.stringify(ids));
  assert.equal((await access()).coverage.length,3);
  values.set(ledgerKey,JSON.stringify({...ledger,budget:{...ledger.budget,until:Date.now()-1}}));
  const remaining = await access();
  assert.deepEqual(remaining.coverage.map(c=>c.source).sort(),["family","personal"]);
  assert.ok(remaining.coverage.every(c=>c.endsAt===endsAt));
  assert.deepEqual(remaining.features,{tutor:10,agent:8,coach:6});
  await checkCoverage(false);
  values.set(ledgerKey,JSON.stringify(ledger));
  if(saved) values.set(index,saved); else values.delete(index);
  ids.forEach(id=>values.delete(key(id)));
  await customer({
    action: "release",reason:"End of attendance",
    expected: paid.revision,
    seat: paid.seats[0].id,
  });
  assert.ok(!(await access()).planNames.some((s) => s.startsWith("Sponsored")));
  console.log(
    "PASS: per-class duties, withheld roster, staff revocation, seat budget races and study sponsorship withdrawal.",
  );
}
