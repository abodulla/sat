import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

export async function testCenterIntegration({
  request,
  registerAccount,
  legacyRoomId,base,cookieJars,values,storagePrefix,
}) {
  const center = await registerAccount("managed-center", {
    name: "Managed Fixture Center",
    email: "managed-center@example.test",
    password: "managed-center-password",
    role: "center",
    preferredExam: "sat",
  });
  await (await import("./test-center-review.mjs")).approveFixtureCenter(request,"managed-center",center.user.id);
  await registerAccount("managed-teacher", {
    name: "Managed Fixture Instructor",
    email: "managed-teacher@example.test",
    password: "managed-teacher-password",
    role: "student",
    preferredExam: "sat",
  });
  await request("/api/admin/users", {
    method: "POST",
    user: "admin",
    body: { email: "managed-teacher@example.test", role: "instructor" },
  });
  const teacher = await request("/api/auth/me", { user: "managed-teacher" });
  const learner = await registerAccount("managed-student", {
    name: "Managed Fixture Learner",
    email: "managed-student@example.test",
    password: "managed-student-password",
    role: "student",
    preferredExam: "sat",
  });
  const centerUser = "managed-center",
    teacherUser = "managed-teacher",
    studentUser = "managed-student";
  const resource="/api/center/rooms";
  await request(resource,{user:teacherUser,status:403});
  await request(resource,{user:studentUser,status:403});
  const roomRecord={id:randomUUID(),action:"add",name:"Lab",location:"North",capacity:12,equipment:"screen",accessible:true};
  const book=(body,status=200)=>request(resource,{user:centerUser,method:"POST",body,status});
  await book(roomRecord);
  const start=Date.now()+3600000;
  const hold={action:"reserve",roomId:roomRecord.id,start,end:start+900000,seats:12};
  const reserve=async()=>{
    const response=await fetch(base+resource,{method:"POST",headers:{"content-type":"application/json","x-sat-request":"1",origin:base,cookie:cookieJars.get(centerUser)},body:JSON.stringify({...hold,id:randomUUID()})});
    return response.status;
  };
  assert.deepEqual((await Promise.all([reserve(),reserve()])).sort(),[200,409]);
  const calendar=await request(resource,{user:centerUser});
  assert.equal(calendar.bookings.length,1);
  await book({action:"cancel",id:calendar.bookings[0].id});
  await book({action:"remove",id:roomRecord.id});
  const proposal = {
    action: "propose",
    idempotencyKey: randomUUID(),
    instructorId: teacher.user.id,
    name: "Managed fixture classroom",
    description: "Consent and administrative scope fixture",
  };
  await request("/api/center/classrooms", { user: "guest", status: 401 });
  await request("/api/center/classrooms", { user: "student", status: 403 });
  await request("/api/center/instructor-proposals", {
    user: centerUser,
    status: 403,
  });
  await request("/api/center/classrooms", {
    method: "POST",
    user: centerUser,
    body: proposal,
    status: 403,
  });
  await request("/api/consent-links", {
    method: "POST",
    user: centerUser,
    body: {
      kind: "center",
      action: "request",
      email: "managed-teacher@example.test",
    },
  });
  await request("/api/center/classrooms", {
    method: "POST",
    user: centerUser,
    body: proposal,
    status: 403,
  });
  await request("/api/consent-links", {
    method: "POST",
    user: teacherUser,
    body: { kind: "center", action: "approve", requesterId: center.user.id },
  });
  await request(`/api/center/classrooms/${legacyRoomId}`, {
    user: centerUser,
    status: 403,
  });
  await request("/api/center/classrooms", {
    method: "POST",
    user: centerUser,
    requestOrigin: "https://attacker.example",
    body: proposal,
    status: 403,
  });
  const pending = await request("/api/center/classrooms", {
    method: "POST",
    user: centerUser,
    body: proposal,
    status: 201,
  });
  assert.equal(pending.proposal.status, "pending");
  await request("/api/center/classrooms", {
    method: "POST",
    user: centerUser,
    body: proposal,
    status: 201,
  });
  assert.equal(
    (await request("/api/center/classrooms", { user: centerUser })).proposals
      .length,
    1,
  );
  await request(`/api/center/classrooms/${pending.proposal.id}`, {
    user: centerUser,
    status: 403,
  });
  await request("/api/center/instructor-proposals", {
    method: "POST",
    user: "teacher",
    body: { action: "approve", proposalId: pending.proposal.id },
    status: 404,
  });
  await request("/api/center/instructor-proposals", {
    method: "POST",
    user: teacherUser,
    requestOrigin: "https://attacker.example",
    body: { action: "approve", proposalId: pending.proposal.id },
    status: 403,
  });
  await request("/api/center/instructor-proposals", {
    method: "POST",
    user: teacherUser,
    body: {
      action: "approve",
      proposalId: pending.proposal.id,
      scopes: ["enrollment", "attendance", "schedule", "reporting"],
    },
  });
  await request("/api/center/instructor-proposals", {
    method: "POST",
    user: teacherUser,
    body: { action: "approve", proposalId: pending.proposal.id },
  });
  const rooms = await request("/api/classrooms", { user: teacherUser });
  assert.equal(
    rooms.classrooms.length,
    1,
    "Retrying proposal approval creates exactly one class.",
  );
  const roomId = pending.proposal.id;
  let classroom = (
    await request(`/api/center/classrooms/${roomId}`, { user: centerUser })
  ).classroom;
  assert.deepEqual(classroom.members, []);
  await request(`/api/classrooms/${roomId}`, { user: centerUser, status: 403 });
  const preview = await request("/api/classrooms", {
    method: "POST",
    user: studentUser,
    body: { action: "join-preview", code: classroom.code },
  });
  assert.equal(preview.preview.center.id, center.user.id);
  assert.equal(preview.preview.center.disclosureVersion, 1);
  await request("/api/classrooms", {
    method: "POST",
    user: studentUser,
    status: 428,
    body: { action: "join", code: classroom.code },
  });
  assert.equal(
    (await request(`/api/center/classrooms/${roomId}`, { user: centerUser }))
      .classroom.pendingMembers.length,
    0,
  );
  await request("/api/classrooms", {
    method: "POST",
    user: studentUser,
    status: 428,
    body: {
      action: "join",
      code: classroom.code,
      centerConsent: { centerId: teacher.user.id, version: 1 },
    },
  });
  await request("/api/classrooms", {
    method: "POST",
    user: studentUser,
    body: {
      action: "join",
      code: classroom.code,
      centerConsent: { centerId: center.user.id, version: 1 },
    },
  });
  const oldRevision = classroom.revision;
  classroom = (
    await request(`/api/center/classrooms/${roomId}`, { user: centerUser })
  ).classroom;
  assert.equal(classroom.pendingMembers.length, 1);
  assert.equal(classroom.pendingMembers[0].id, learner.user.id);
  assert.ok(classroom.pendingMembers[0].acknowledgedAt);
  await request(`/api/center/classrooms/${roomId}`, {
    method: "POST",
    user: centerUser,
    body: {
      action: "enrollment",
      studentId: learner.user.id,
      decision: "approve",
    },
    status: 428,
  });
  await request(`/api/center/classrooms/${roomId}`, {
    method: "POST",
    user: centerUser,
    body: {
      action: "enrollment",
      studentId: learner.user.id,
      decision: "approve",
      expectedRevision: oldRevision,
    },
    status: 409,
  });
  await request(`/api/center/classrooms/${roomId}`, {
    method: "POST",
    user: centerUser,
    body: {
      action: "enrollment",
      studentId: randomUUID(),
      decision: "approve",
      expectedRevision: classroom.revision,
    },
    status: 409,
  });
  classroom = (
    await request(`/api/center/classrooms/${roomId}`, {
      method: "POST",
      user: centerUser,
      body: {
        action: "enrollment",
        studentId: learner.user.id,
        decision: "approve",
        expectedRevision: classroom.revision,
      },
    })
  ).classroom;
  assert.equal(classroom.members.length, 1);
  assert.equal(classroom.pendingMembers.length, 0);
  // Branches use separate center accounts. Knowing another branch's room,
  // enrollment and revision must never authorize roster access or a write.
  const otherBranch = await request("/api/center/classrooms", { user: "center" });
  assert.ok(!JSON.stringify(otherBranch).includes(roomId));
  assert.ok(!JSON.stringify(otherBranch).includes(learner.user.id));
  await request(`/api/center/classrooms/${roomId}`, { user: "center", status: 403 });
  const startsAt = new Date(Date.now() + 3600000).toISOString();
  const endsAt = new Date(Date.now() + 7200000).toISOString();
  const event = {
    action: "event",
    eventAction: "create",
    title: "Managed SAT workshop",
    description: "Center schedule fixture",
    kind: "lesson",
    startsAt,
    endsAt,
  };
  await request(`/api/center/classrooms/${roomId}`, {
    method: "POST", user: "center", status: 403,
    body: { ...event, expectedRevision: classroom.revision },
  });
  console.log("PASS: independent center branches cannot enumerate, read or modify each other's classrooms.");
  classroom = (
    await request(`/api/center/classrooms/${roomId}`, {
      method: "POST",
      user: centerUser,
      body: { ...event, expectedRevision: classroom.revision },
    })
  ).classroom;
  assert.equal(classroom.events.length, 1);
  const studentRoom = (
    await request(`/api/classrooms/${roomId}`, { user: studentUser })
  ).room;
  assert.ok(studentRoom.events.some((item) => item.title === event.title));
  const date = new Date().toISOString().slice(0, 10);
  await request(`/api/classrooms/${roomId}/attendance`, {
    method: "POST",
    user: teacherUser,
    body: {
      studentId: learner.user.id,
      date,
      status: "absent",
      note: "Private instructor attendance note",
    },
  });
  classroom = (
    await request(`/api/center/classrooms/${roomId}`, { user: centerUser })
  ).classroom;
  assert.doesNotMatch(
    JSON.stringify(classroom),
    /Private instructor attendance note/,
  );
  assert.equal("submissions" in classroom, false);
  assert.equal("messages" in classroom, false);
  assert.equal("assignments" in classroom, false);
  assert.equal("email" in classroom.members[0], false);
  await request(`/api/center/classrooms/${roomId}`, {
    method: "POST",
    user: centerUser,
    body: {
      action: "attendance",
      studentId: learner.user.id,
      date,
      status: "clear",
      expectedRevision: classroom.revision,
    },
    status: 409,
  });
  classroom = (
    await request(`/api/center/classrooms/${roomId}`, {
      method: "POST",
      user: centerUser,
      body: {
        action: "attendance",
        studentId: learner.user.id,
        date,
        status: "present", reason:"Confirmed attendance in register",
        expectedRevision: classroom.revision,
      },
    })
  ).classroom;
  assert.equal(classroom.attendance[0].status, "present");
  const teacherRoom = (
    await request(`/api/classrooms/${roomId}`, { user: teacherUser })
  ).room;
  assert.equal(
    teacherRoom.attendance[0].note,
    "Private instructor attendance note",
    "Center attendance edits preserve the instructor's private note.",
  );
  await (await import("./test-meeting-integration.mjs")).testMeetings({request,registerAccount,roomId,teacher,learner});
  await (await import("./test-institution.mjs")).testInstitution({base,cookieJars,values,storagePrefix,request,teacher,center,roomId,learner});
  await (await import("./test-venues.mjs")).testVenues({request,roomId,center,event});
  const summaries = async (user) =>
    (await request("/api/consent-links?kind=center", { user })).links
      .flatMap(link => link.classrooms ?? []);
  const exportReport = (status) => request("/api/account/report", {
    user: centerUser, expectedAccountId: center.user.id, method: "POST", body: {}, status,
  });
  const shared = await summaries(centerUser);
  assert.deepEqual(shared.map(item => item.id), [roomId]);
  for (const field of ["instructorId", "members", "grades", "code", "pendingMembers"])
    assert.ok(!(field in shared[0]), "Classroom summaries must exclude " + field);
  const { csv } = await exportReport(200);
  assert.ok(csv.includes(proposal.name));
  assert.ok(!csv.includes(learner.user.email) && !csv.includes(learner.user.name));

  // The same instructor can be connected to two centers without sharing classes between them.
  const otherCenter = (await request("/api/auth/me", { user: "center" })).user;
  const connect = (user, body) => request("/api/consent-links", {
    user, method: "POST", body: { kind: "center", ...body },
  });
  await connect("center", { action: "request", email: teacher.user.email });
  await connect(teacherUser, { action: "approve", requesterId: otherCenter.id });
  assert.deepEqual(await summaries("center"), []);
  await request("/api/account/report", {
    user: "center", expectedAccountId: otherCenter.id, method: "POST", body: {}, status: 403,
  });
  const withdrawn = await connect("center", { action: "withdraw", targetId: teacher.user.id });
  assert.equal(withdrawn.status, "withdrawn");
  await connect("center", { action: "request", email: "teacher2@example.test" });
  const declined = await connect("teacher2", { action: "decline", requesterId: otherCenter.id });
  assert.equal(declined.status, "declined");
  assert.deepEqual(await summaries("center"), []);
  assert.deepEqual(await summaries(centerUser), shared);
  const approvedProposal = (
    await request("/api/center/instructor-proposals", { user: teacherUser })
  ).proposals.find((item) => item.id === roomId);
  const revoked = await request("/api/center/instructor-proposals", {
    method: "POST",
    user: teacherUser,
    body: {
      action: "set-management",
      roomId,
      enabled: false,
      expectedRevision: approvedProposal.management.revision,
    },
  });
  assert.equal(revoked.status, "revoked");
  assert.deepEqual(await summaries(centerUser), []);
  await exportReport(403);
  console.log("PASS: only an authorized center can report on its approved class. Withdrawal, decline and revocation preserve classroom privacy.");
  await request(`/api/center/classrooms/${roomId}`, {
    user: centerUser,
    status: 403,
  });
  await request(`/api/center/classrooms/${roomId}`, {
    method: "POST",
    user: centerUser,
    body: { ...event, expectedRevision: classroom.revision },
    status: 403,
  });
  assert.equal(
    (await request(`/api/classrooms/${roomId}`, { user: teacherUser })).room
      .events.length,
    1,
  );
  assert.equal(
    (await request(`/api/classrooms/${roomId}`, { user: studentUser })).room
      .events.length,
    1,
  );
  await request("/api/center/instructor-proposals", {
    method: "POST",
    user: teacherUser,
    body: {
      action: "set-management",
      roomId,
      enabled: true,
      expectedRevision: approvedProposal.management.revision,
    },
    status: 409,
  });
  await request("/api/center/instructor-proposals", {
    method: "POST",
    user: teacherUser,
    body: {
      action: "set-management",
      roomId,
      enabled: true,
      expectedRevision: revoked.revision,
    },
  });
  assert.equal(
    (await request(`/api/center/classrooms/${roomId}`, { user: centerUser }))
      .classroom.members.length,
    1,
  );
  const seatUrl="/api/center/classrooms/"+roomId;
  const readRoom=async()=>(await request(seatUrl,{user:centerUser})).classroom;
  const decide=(body,status=200)=>request(seatUrl,{method:"POST",user:centerUser,body,status});
  await decide({action:"capacity",capacity:2,expectedRevision:(await readRoom()).revision});
  for(const label of ["first","second"]){
    const alias="last-seat-"+label;
    await registerAccount(alias,{name:"Queue "+label,email:alias+"@example.test",password:"disposable-seat-password",role:"student",preferredExam:"sat"});
    await request("/api/classrooms",{method:"POST",user:alias,body:{action:"join",code:classroom.code,centerConsent:{centerId:center.user.id,version:1}}});
  }
  const waiting=await readRoom();
  assert.equal(waiting.pendingMembers.length,2);
  const approvals=await Promise.all(waiting.pendingMembers.map(member=>decide({
    action:"enrollment",studentId:member.id,decision:"approve",expectedRevision:waiting.revision
  },[200,409])));
  assert.equal(approvals.filter(entry=>entry.classroom).length,1);
  const full=await readRoom();
  assert.equal(full.full,true);
  assert.equal(full.members.length,2);
  assert.equal(full.pendingMembers.length,1);
  await decide({action:"capacity",capacity:1,expectedRevision:full.revision},400);
  await decide({action:"enrollment",studentId:full.pendingMembers[0].id,decision:"approve",expectedRevision:full.revision},400);
  assert.equal((await readRoom()).pendingMembers.length,1);
  console.log("PASS: competing admissions cannot oversubscribe the final seat or drop the waiting request.");
  console.log(
    "PASS: instructor-approved center classrooms, disclosed enrollment, scoped roster/schedule/attendance, revision conflicts and reversible management revocation.",
  );
  return {
    center,
    teacher,
    learner,
    roomId,
    roomName: proposal.name,
    joinCode: classroom.code,
  };
}
