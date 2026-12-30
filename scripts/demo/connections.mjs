import { randomUUID } from "node:crypto";
import { requireDemo } from "./runtime.mjs";

export async function connect({ api, users, learners }) {
  const links = "/api/consent-links";
  await api("parent", links, {
    action: "request",
    kind: "parent",
    email: users.student.email,
  });
  await api("student", links, {
    action: "approve",
    kind: "parent",
    requesterId: users.parent.id,
    permissions: {
      scores: true,
      activity: true,
      assignments: true,
      calendar: true,
      attendance: true,
    },
  });
  await api("center", links, {
    action: "request",
    kind: "center",
    email: users.instructor.email,
  });
  await api("instructor", links, {
    action: "approve",
    kind: "center",
    requesterId: users.center.id,
  });
  const { proposal } = await api("center", "/api/center/classrooms", {
    action: "propose",
    idempotencyKey: randomUUID(),
    instructorId: users.instructor.id,
    name: "SAT Workshop · Algebra & Evidence",
    description:
      "Solve linear models and support reading claims with evidence.",
  });
  await api("instructor", "/api/center/instructor-proposals", {
    action: "approve",
    proposalId: proposal.id,
    scopes: ["enrollment", "attendance", "schedule", "reporting"],
  });
  const path = "/api/center/classrooms/" + proposal.id;
  const { classroom } = await api("center", path);
  for (const learner of learners) {
    const code = classroom.code;
    const { preview } = await api(learner, "/api/classrooms", {
      action: "join-preview",
      code,
    });
    requireDemo(
      preview.center.id === users.center.id &&
        preview.center.disclosureVersion === 1,
      "Review the center enrollment disclosure before continuing.",
    );
    await api(learner, "/api/classrooms", {
      action: "join",
      code,
      centerConsent: {
        centerId: preview.center.id,
        version: preview.center.disclosureVersion,
      },
    });
    const latest = (await api("center", path)).classroom;
    await api("center", path, {
      action: "enrollment",
      studentId: users[learner].id,
      decision: "approve",
      expectedRevision: latest.revision,
    });
  }
  return (await api("instructor", "/api/classrooms/" + proposal.id)).room;
}
