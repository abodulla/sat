import { test } from "node:test";
import assert from "node:assert/strict";
import { classQuestions, classSources } from "../lib/domain/class-workshop.ts";
import { emptyChat } from "../lib/domain/student-chat.ts";

test("Only the room owner can open moderation and approval expires with coverage", () => {
  const owner = { role: "instructor", id: "owner" },
    learner = { role: "student", id: "secret", emailVerifiedAt: "yes" };
  const viewer = { ...learner, id: "viewer" };
  let state = emptyChat();
  const run = (
    actor: typeof owner,
    input?: Record<string, unknown>,
    time = 1000,
  ) => {
    const result = classQuestions(
      state,
      owner.id,
      actor,
      input,
      "question",
      time,
    );
    state = result.state;
    return result.view;
  };
  const open = { action: "resume" },
    ask = { action: "send", text: "How can I check my solution?" };
  assert.throws(() => run(learner, open));
  assert.throws(() => run({ ...owner, id: "outsider" }, open));
  assert.throws(() => run(learner, ask));
  run(owner, open);
  assert.throws(() => run(learner, { ...ask, text: "contact@example.test" }));
  run(learner, ask);
  assert.equal(run(viewer).posts.length, 0);
  const approve = { action: "approve", postId: "question" };
  assert.throws(() => run(learner, approve));
  assert.throws(() => run(owner, approve, 3601001));
  run(owner, open, 3601002);
  run(owner, approve, 3601003);
  const result = run(viewer, undefined, 3601004);
  assert.equal(result.posts[0].text, ask.text);
  assert.doesNotMatch(
    JSON.stringify(result),
    /secret|alias|author|Learner|owner/,
  );
});

test("Citations use only released, independent work from current members", () => {
  const assignment = {
    id: "a",
    title: "Algebra check",
    withholdSolutions: true,
  };
  const submission = {
    id: "work",
    assignmentId: "a",
    studentId: "private",
    submittedAt: new Date(1000).toISOString(),
    total: 1,
    correct: 1,
    review: [
      {
        skill: "linear-one",
        section: "math",
        category: "Algebra",
        selected: 0,
        options: ["x", "y"],
        isCorrect: true,
        prompt: "secret",
      },
    ],
  };
  const room = {
    assignments: [assignment],
    members: [{ id: "private", joinedAt: new Date(10).toISOString() }],
    submissions: [
      submission,
      { ...submission, id: "gone", studentId: "former" },
    ],
  } as unknown as Parameters<typeof classSources>[0];
  assert.deepEqual(classSources(room), []);
  assignment.withholdSolutions = false;
  const sources = classSources(room);
  assert.equal(sources[0].responses, 1);
  assert.deepEqual(sources[0].titles, ["Algebra check"]);
  assert.doesNotMatch(JSON.stringify(sources), /secret|private|former/);
  room.submissions[0].review[0].assisted = true;
  assert.deepEqual(classSources(room), []);
});
