import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";

// Isolated Redis REST fixture. No production accounts or external services are used.
const values = new Map();
const expirations = new Map();
const fixture = createServer(async (req, res) => {
  try {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const [command, key, value, ...options] = JSON.parse(raw);
    if (expirations.has(key) && expirations.get(key) <= Date.now()) {
      values.delete(key);
      expirations.delete(key);
    }
    let result = null;
    switch (command) {
      case "GET":
        result = values.get(key) ?? null;
        break;
      case "SET":
        if (!options.includes("NX") || !values.has(key)) {
          values.set(key, value);
          expirations.delete(key);
          const ex = options.indexOf("EX");
          if (ex >= 0)
            expirations.set(key, Date.now() + Number(options[ex + 1]) * 1000);
          result = "OK";
        }
        break;
      case "DEL":
        result = values.delete(key) ? 1 : 0;
        expirations.delete(key);
        break;
      case "INCR":
        result = Number(values.get(key) ?? 0) + 1;
        values.set(key, String(result));
        break;
      case "EXPIRE":
        if (values.has(key)) {
          expirations.set(key, Date.now() + Number(value) * 1000);
          result = 1;
        } else result = 0;
        break;
      default:
        throw Error("Unsupported fixture command");
    }
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ result }));
  } catch {
    res.writeHead(400);
    res.end(JSON.stringify({ error: "Invalid fixture command" }));
  }
});
fixture.listen(0, "127.0.0.1");
await once(fixture, "listening");
const reservation = createServer();
reservation.listen(0, "127.0.0.1");
await once(reservation, "listening");
const port = reservation.address().port;
await new Promise((resolve) => reservation.close(resolve));
const base = `http://127.0.0.1:${port}`;
let output = "";
const app = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    String(port),
  ],
  {
    cwd: new URL("..", import.meta.url),
    env: {
      ...process.env,
      NEXT_TELEMETRY_DISABLED: "1",
      OPENAI_API_KEY: "",
      BLOB_READ_WRITE_TOKEN: "",
      BLOB_STORE_ID: "",
      VERCEL_OIDC_TOKEN: "",
      UPSTASH_REDIS_REST_URL: `http://127.0.0.1:${fixture.address().port}`,
      UPSTASH_REDIS_REST_TOKEN: "integration-fixture-only",
      INSTRUCTOR_INVITE_CODE: "integration-instructor-invitation",
    },
    stdio: ["ignore", "pipe", "pipe"],
  },
);
for (const stream of [app.stdout, app.stderr])
  stream.on("data", (chunk) => {
    output = (output + chunk).slice(-10000);
  });
const cookieJars = new Map();
async function request(
  path,
  { method = "GET", body, user = "guest", status = 200 } = {},
) {
  const response = await fetch(base + path, {
    method,
    headers: {
      "content-type": "application/json",
      "x-sat-request": "1",
      origin: base,
      cookie: cookieJars.get(user) ?? "",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  for (const cookie of response.headers.getSetCookie())
    if (cookie.startsWith("sat_session_next="))
      cookieJars.set(user, cookie.split(";")[0]);
  const result = await response.json();
  assert.equal(
    response.status,
    status,
    `${method} ${path}: ${JSON.stringify(result)}`,
  );
  return result;
}
try {
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (app.exitCode !== null) throw Error("Application exited before startup");
    try {
      const response = await fetch(base + "/api/health");
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {}
    await delay(200);
  }
  assert.ok(ready, "Application startup timed out; run npm run build first.");
  const health = await request("/api/health");
  assert.equal(health.storageProvider, "redis");
  assert.equal(health.storageConnected, true);
  const student = await request("/api/auth/register", {
    method: "POST",
    user: "student",
    status: 201,
    body: {
      name: "Test Student",
      email: "student@example.test",
      password: "student-test-password",
      role: "student",
    },
  });
  assert.equal(student.user.role, "student");
  assert.ok(!("passwordHash" in student.user));
  await request("/api/auth/register", {
    method: "POST",
    user: "invalid-teacher",
    status: 403,
    body: {
      name: "Test Teacher",
      email: "invalid@example.test",
      password: "teacher-test-password",
      role: "instructor",
      instructorCode: "incorrect-invitation",
    },
  });
  await request("/api/auth/register", {
    method: "POST",
    user: "teacher",
    status: 201,
    body: {
      name: "Test Teacher",
      email: "teacher@example.test",
      password: "teacher-test-password",
      role: "instructor",
      instructorCode: "integration-instructor-invitation",
    },
  });
  const workspace = { ...student.data, name: "Saved Student", target: 1450 };
  await request("/api/workspace", {
    method: "PUT",
    user: "student",
    body: { data: workspace },
  });
  assert.deepEqual(
    (await request("/api/workspace", { user: "student" })).data,
    workspace,
  );
  await request("/api/classrooms", {
    method: "POST",
    user: "student",
    status: 403,
    body: { action: "create", name: "Forbidden classroom" },
  });
  const room = await request("/api/classrooms", {
    method: "POST",
    user: "teacher",
    status: 201,
    body: {
      action: "create",
      name: "Integration SAT Classroom",
      description: "Test fixture",
    },
  });
  await request("/api/classrooms", {
    method: "POST",
    user: "student",
    body: { action: "join", code: room.code },
  });
  await request(`/api/classrooms/${room.id}/assignments`, {
    method: "POST",
    user: "teacher",
    status: 201,
    body: {
      title: "Original practice quiz",
      description: "Integration check",
      kind: "quiz",
      section: "math",
      difficulty: "all",
      count: 3,
      durationMinutes: 25,
      materialsDeclaration: "original",
      customQuestions: [],
    },
  });
  const detail = (
    await request(`/api/classrooms/${room.id}`, { user: "student" })
  ).room;
  assert.equal(detail.code, null);
  assert.deepEqual(detail.members, []);
  assert.equal(detail.assignments.length, 1);
  const assignment = detail.assignments[0];
  assert.deepEqual(assignment.questions, []);
  const attempt = await request(`/api/classrooms/${room.id}/attempt`, {
    method: "POST",
    user: "student",
    body: { action: "start", assignmentId: assignment.id },
  });
  assert.equal(attempt.questions.length, 3);
  assert.ok(
    attempt.questions.every((q) => !("correct" in q) && !("explanation" in q)),
  );
  const submission = await request(`/api/classrooms/${room.id}/attempt`, {
    method: "POST",
    user: "student",
    body: {
      action: "submit",
      assignmentId: assignment.id,
      answers: attempt.questions.map((q) => ({ id: q.id, answer: 0 })),
      optInLeaderboard: false,
      alias: "Learner",
    },
  });
  assert.equal(submission.submission.total, 3);
  assert.ok(submission.submission.review.every((q) => q.explanation));
  await request(`/api/classrooms/${room.id}/attempt`, {
    method: "POST",
    user: "student",
    status: 400,
    body: {
      action: "submit",
      assignmentId: assignment.id,
      answers: attempt.questions.map((q) => ({ id: q.id, answer: 0 })),
    },
  });
  const tutor = await request("/api/tutor", {
    method: "POST",
    user: "student",
    body: {
      questionId: attempt.questions[0].id,
      message: "Explain the strategy",
      attempted: true,
    },
  });
  assert.equal(tutor.mode, "guided");
  await request("/api/auth/activate-instructor", {
    method: "POST",
    user: "student",
    body: { instructorCode: "integration-instructor-invitation" },
  });
  const upgraded = await request("/api/auth/me", { user: "student" });
  assert.equal(upgraded.user.role, "instructor");
  assert.deepEqual(upgraded.data, workspace);
  await request("/api/auth/logout", {
    method: "POST",
    user: "student",
    body: {},
  });
  assert.equal((await request("/api/auth/me", { user: "student" })).user, null);
  await request("/api/auth/login", {
    method: "POST",
    user: "student",
    body: { email: "student@example.test", password: "student-test-password" },
  });
  assert.deepEqual(
    (await request("/api/workspace", { user: "student" })).data,
    workspace,
  );
  console.log(
    "PASS: accounts, role restrictions, sessions, workspace persistence, classrooms, assignments, sanitized attempts, grading, duplicate rejection, guided tutor, instructor upgrade and re-login (isolated Redis fixture).",
  );
} catch (error) {
  console.error(output);
  throw error;
} finally {
  if (app.exitCode === null && app.signalCode === null) {
    const exited = once(app, "exit");
    app.kill("SIGTERM");
    await exited;
  }
  await new Promise((resolve) => fixture.close(resolve));
}
