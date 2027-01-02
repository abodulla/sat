import { dynamicWorkspaceEnabled } from "../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { createHash, scryptSync } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { startPaymobFixture } from "./fixtures/paymob.mjs";
import { testCommercialIntegration } from "./test-commercial-integration.mjs";
import { testBillingIntegration } from "./test-billing-integration.mjs";
import { testCompletionIntegration } from "./test-completion-integration.mjs";
import { testCenterIntegration } from "./test-center-integration.mjs";
import { testProfileIntegration } from "./test-profile-integration.mjs";

// Mirror CI locally against the read-only production build. Each worker owns its own
// ports, Redis map, accounts, cookies, provider stubs and application server.
let interruptedAcademicWrite;
const suite = process.argv[2] ?? "--all";
assert.ok(["--all", "--core", "--overviews","--ai-pages", "--phase-2", "--phase-3", "--phase-4", "--phase-5", "--phase-6", "--phase-7", "--phase-8-ui"].includes(suite), "Unknown integration suite: " + suite);

if (suite === "--all") {
  // Wait for both workers even on failure so teardown and diagnostics finish.
  const results = await Promise.allSettled(["--core", "--phase-2"].map(
    worker => runIsolated(process.argv[1], worker),
  ));
  for (const result of results) if (result.status === "rejected") throw result.reason;
  console.log("PASS combined integration");
  process.exit(0);
}

// Isolated Redis REST fixture. No production accounts or external services are used.
const values = new Map();
// Preseed a trusted admin through server storage, never through public signup.
const adminId = "123e4567-e89b-42d3-a456-426614174000";
const adminEmail = "admin-fixture@example.test";
const adminPassword = "admin-only-test-password";
const adminSalt = "fixture-only-fixed-salt";
const storagePrefix = "sat-studio:next:v2:";
const emailDigest = createHash("sha256").update(adminEmail).digest("hex");
values.set(storagePrefix+"email:"+emailDigest,JSON.stringify(adminId));
values.set(storagePrefix+"user:"+adminId,JSON.stringify({
  id:adminId,email:adminEmail,name:"Fixture Admin",
  role:"instructor", // Persisted role must never grant teacher rights to admin.
  createdAt:"2026-11-01T00:00:00.000Z",
  passwordHash:adminSalt+":"+
    scryptSync(adminPassword,adminSalt,64).toString("hex"),
}));

const expirations = new Map();
const staleReads = new Map();
let onStorageRead;
let deliveryGate;
function holdFamilyDelivery(id, siblingId, storageKey){
  let release;
  const held=new Promise(resolve=>{release=resolve;});
  const key = siblingId ? "consent-links:v1:parent:"+siblingId : "commercial:v1:account:"+id;
  const gate={key:storagePrefix+(storageKey??key),reads:0,held,
    release(){deliveryGate=undefined;release();}};
  deliveryGate=gate;
  return gate;
}
let failNextWorkspaceWrite = false;
let failNextAccountWrite = false;
let failNextExamWrite = false;
let failNextExamHistoryWrite = false;
let failStorageHealth = false;
const subscribers = new Map();
let activeStore = { values, expirations };
const fixture = createServer(async (req, res) => {
  const { values, expirations } = activeStore;
  try {
    if (req.url.startsWith("/subscribe/")) {
      assert.equal(req.method, "POST");
      assert.equal(req.headers.authorization, "Bearer integration-fixture-only");
      assert.equal(req.headers.accept,"text/event-stream");
      const channel = req.url.slice("/subscribe/".length);
      assert.match(channel,/^sat-family-v1-[0-9a-f]{64}$/);
      const clients = subscribers.get(channel) ?? new Set();
      clients.add(res);
      subscribers.set(channel,clients);
      res.on("close",()=>{clients.delete(res); if(!clients.size) subscribers.delete(channel);});
      res.writeHead(200, {"Content-Type":"text/event-stream","Cache-Control":"no-store"});
      res.write("data: subscribe," + channel + ",1\n\n");
      return;
    }
    // A large workspace CAS request can split a UTF-8 character across chunks.
    req.setEncoding("utf8");
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const commandArgs = JSON.parse(raw);
    const [command, key, value, ...options] = commandArgs;
    // Pause at the second read, either the consuming export entitlement
    // or the sibling's final permission check, depending on the scenario.
    if(command==="GET" && deliveryGate && key===deliveryGate.key && ++deliveryGate.reads===2){
      deliveryGate.heldAt=Date.now();
      await deliveryGate.held;
    }
    if(command==="GET" && onStorageRead?.key===key){
      const callback=onStorageRead.run;
      onStorageRead=undefined;
      callback();
    }
    if (failStorageHealth && command === "GET" && key === storagePrefix + "health:auth") {
      res.writeHead(503);
      res.end('{"error":"internal health provider fixture detail"}');
      return;
    }
    const writeKey = command === "EVAL" ? commandArgs[3] : key;
    if (interruptedAcademicWrite && command === "EVAL" && writeKey === interruptedAcademicWrite) {
      interruptedAcademicWrite = undefined;
      res.writeHead(503);
      res.end(JSON.stringify({error:"Isolated interrupted academic write"}));
      return;
    }
    if (failNextExamHistoryWrite && (command === "SET" || command === "EVAL") &&
        typeof writeKey === "string" && writeKey.includes(":exam-history-result:")) {
      failNextExamHistoryWrite = false;
      res.writeHead(503);
      res.end(JSON.stringify({ error: "Simulated interrupted exam archive" }));
      return;
    }
    if (failNextExamWrite && command === "EVAL" &&
      typeof commandArgs[3] === "string" &&
      commandArgs[3].includes(":mock-exam:")) {
      failNextExamWrite=false;
      res.writeHead(503);
      res.end(JSON.stringify({error:"Simulated temporary exam storage failure"}));
      return;
    }
    if (failNextAccountWrite && command === "EVAL" &&
        typeof writeKey === "string" && writeKey.startsWith(storagePrefix + "user:")) {
      failNextAccountWrite = false;
      res.writeHead(503);
      res.end(JSON.stringify({ error: "Simulated interrupted account write" }));
      return;
    }
    if (failNextWorkspaceWrite && command === "EVAL" &&
      typeof commandArgs[3] === "string" &&
      commandArgs[3].includes(":workspace:")) {
      failNextWorkspaceWrite = false;
      res.writeHead(503);
      res.end(JSON.stringify({error:"Simulated temporary cloud storage failure"}));
      return;
    }
    if (expirations.has(key) && expirations.get(key) <= Date.now()) {
      values.delete(key);
      expirations.delete(key);
    }
    let result = null;
    switch (command) {
      case "EVAL": {
        if (commandArgs.length === 5 && String(commandArgs[1]).includes("redis.call('INCR'")) {
          const [, , numberOfKeys, atomicKey, windowSeconds] = commandArgs;
          assert.equal(numberOfKeys, 1);
          if (expirations.has(atomicKey) && expirations.get(atomicKey) <= Date.now()) {
            values.delete(atomicKey); expirations.delete(atomicKey);
          }
          const count = Number(values.get(atomicKey) ?? 0) + 1;
          values.set(atomicKey, String(count));
          if (count === 1 || !expirations.has(atomicKey))
            expirations.set(atomicKey, Date.now() + Number(windowSeconds) * 1000);
          result = count;
          break;
        }
        // Storage compare-and-set Lua contract: script,1,key,expected,next,ttl.
        const [, , numberOfKeys, atomicKey, expectedValue, nextValue, ttl] =
          commandArgs;
        assert.equal(numberOfKeys, 1);
        if (
          expirations.has(atomicKey) &&
          expirations.get(atomicKey) <= Date.now()
        ) {
          values.delete(atomicKey);
          expirations.delete(atomicKey);
        }
        if (values.get(atomicKey) === expectedValue) {
          values.set(atomicKey, nextValue);
          if (commandArgs[1].includes("redis.call('PUBLISH'")) {
            assert.ok(atomicKey.startsWith(storagePrefix + "consent-links:v1:parent:"));
            const channel=commandArgs[6];
            for(const client of subscribers.get(channel) ?? [])
              client.write("data: message," + channel + ",changed\n\n");
          }
          if (Number(ttl) > 0)
            expirations.set(atomicKey, Date.now() + Number(ttl) * 1000);
          else expirations.delete(atomicKey);
          result = 1;
        } else result = 0;
        break;
      }
      case "GET":
        result = staleReads.has(key)
          ? staleReads.get(key)
          : (values.get(key) ?? null);
        staleReads.delete(key);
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
// Local OpenAI-compatible model fixture. Exercises the authenticated Agent
// route end to end, without real provider secrets, credits, or student records.
const modelRequests = [];
const modelFixture = createServer(async (req,res)=>{
  try {
    assert.equal(req.url,"/v1/chat/completions");
    assert.equal(req.method,"POST");
    assert.equal(req.headers.authorization,"Bearer isolated-fixture-only");
    let raw="";
    for await(const chunk of req)raw+=chunk;
    // Only the isolated transcription request may contain a media attachment.
    assert.ok(raw.length < 2_900_000);
    const payload=JSON.parse(raw);
    assert.equal(payload.messages[0].role, "system");
    if (suite === "--phase-7" && Array.isArray(payload.messages[1]?.content)) {
      assert.equal(payload.model, "sat-fixture-tutor");
      assert.equal(payload.store, false);
      assert.match(payload.messages[0].content, /^Transcribe only the English question/);
      const [media] = payload.messages[1].content;
      if (media.type === "input_audio") {
        assert.ok(media.input_audio.data.length > 0);
      } else {
        assert.equal(media.type, "image_url");
        assert.match(media.image_url.url, /^data:image\/(png|jpeg);base64,/);
      }
      res.writeHead(200, {"content-type": "application/json"});
      res.end(JSON.stringify({choices: [{message: {content: "What is the value of x?"}}]}));
      return;
    }
    assert.ok(raw.length<35_000);
    assert.match(payload.messages[0].content, /Respond only in English/);
    if(payload.model==="sat-fixture-tutor"){
      if(payload.messages[0].content.startsWith("SAT Studio draft for human review.")){
        assert.doesNotMatch(raw,/example.test|sample problem|student-test-password|private student/i);
        if(deliveryGate){
          deliveryGate.modelAt=Date.now();
          deliveryGate.facts=JSON.parse(payload.messages[1].content);
          await deliveryGate.held;
        }
        res.writeHead(200,{"content-type":"application/json"});
        if(payload.messages[0].content.includes("usage drivers")){
          assert.ok(JSON.parse(payload.messages[1].content).providerUsage);
          assert.doesNotMatch(payload.messages[1].content,/estimatedUsd|priced|sat-fixture|@/i);
        }
        res.end(JSON.stringify({usage:{prompt_tokens:100,completion_tokens:20,prompt_tokens_details:{cached_tokens:40}},
          choices:[{message:{content:"Review the supplied facts before taking the next step."}}]}));
        return;
      }
      if (payload.messages.at(-1)?.content === "Reply in Arabic") {
        res.writeHead(200, {"content-type":"application/json"});
        res.end(JSON.stringify({choices:[{message:{content:"الجواب"}}]}));
        return;
      }
      const success=payload.messages.at(-1)?.content==="What does the distributive property do?";
      res.writeHead(success?200:503,{"content-type":"application/json"});
      res.end(JSON.stringify(success?{choices:[{message:{content:"Multiply each term inside the parentheses by the outside factor."}}]}:{}));
      return;
    }
    assert.equal(payload.model,"sat-fixture-agent");
    // The SAT AI coach uses a scoped lesson/feedback prompt without agent tools.
    // Reject old EST/ACT prompt shapes so the SAT-only product cannot regress.
    if(!Array.isArray(payload.tools)){
      const systemPrompt=payload.messages?.[0]?.content??"";
      const userPrompt=payload.messages?.[1]?.content??"";
      assert.match(systemPrompt,/SAT Studio's teaching assistant/);
      assert.match(userPrompt,/SAT-style practice topic|A student has JUST submitted/);
      assert.doesNotMatch(systemPrompt+"\n"+userPrompt,/\b(?:est-i|act)\b/i);
      assert.ok(!raw.includes("student-test-password"));
      assert.ok(!raw.includes("integration-instructor-invitation"));
      assert.ok(!raw.includes("forged-browser-answer-key"));
      modelRequests.push({toolChoice:"coach-narration",prompt:userPrompt.slice(0,1200)});
      res.writeHead(200,{"content-type":"application/json"});
      res.end(JSON.stringify({choices:[{message:{content:
        "This SAT skill uses a clear rule and a worked example. Check the relationship first, then apply the same strategy to a new question."}}]}));
      return;
    }
    assert.ok(payload.tools.length>=5);
    assert.ok(!raw.includes("student-test-password"),
      "Model requests must never contain login credentials.");
    assert.ok(!raw.includes("integration-instructor-invitation"),
      "Model requests must never contain the instructor secret.");
    const toolMessages=payload.messages.filter(message=>message.role==="tool");
    modelRequests.push({
      toolChoice:payload.tool_choice,
      tools:toolMessages.length,
      progressSnapshot:toolMessages.find(message=>
        message.content?.includes("targetScore"))?.content??null,
      courseworkSnapshot:toolMessages.find(message=>message.tool_call_id==="read_coursework")?.content??null,
      studyPlanSnapshot:toolMessages.find(message=>message.tool_call_id==="read_study_plan")?.content??null,
    });
    const message=payload.tool_choice==="required" ?
      {content:null,tool_calls:[{type:"function",id:"read_saved_sat",
        function:{name:"get_progress_snapshot",arguments:"{}"}},
        {type:"function",id:"read_study_plan",function:{name:"inspect_study_plan",arguments:"{}"}},
        {type:"function",id:"read_coursework",function:{name:"get_classroom_commitments",arguments:"{}"}}]}:
      payload.tool_choice==="auto" ?
      {content:null,tool_calls:[{type:"function",id:"propose_safe_plan",
        function:{name:"propose_study_plan",arguments:JSON.stringify({tasks:[{
          title:"Practice original SAT reading evidence",
          category:"Craft & Structure",estimatedMinutes:20,
        }]})}}]}:
      {content:"I read your saved SAT progress. Approve the drafted task to add it to your plan."};
    res.writeHead(200,{"content-type":"application/json"});
    res.end(JSON.stringify({choices:[{message}]}));
  }catch{
    res.writeHead(400,{"content-type":"application/json"});
    res.end(JSON.stringify({error:"Invalid isolated model fixture request"}));
  }
});
modelFixture.listen(0,"127.0.0.1");
await once(modelFixture,"listening");

const emailMessages = [];
const testInbox = "delivery-fixture@example.test";
const supportEmail = "support-fixture@example.test";
let rejectDeliveryTest = false;
const emailFixture = createServer(async(req,res)=>{
  try {
    assert.equal(req.url,"/emails");
    assert.equal(req.method,"POST");
    assert.equal(req.headers.authorization,"Bearer isolated-email-fixture-only");
    let raw="";
    for await(const chunk of req)raw+=chunk;
    const message=JSON.parse(raw);
    assert.ok(Array.isArray(message.to)&&message.to.length===1);
    assert.equal(typeof message.text,"string");
    if (message.subject === "SAT Studio email delivery test") {
      assert.deepEqual(message.to, [testInbox]);
      assert.doesNotMatch(message.text, /https?:\/\//);
      if (rejectDeliveryTest) {
        res.writeHead(503, {"content-type":"application/json"});
        res.end(JSON.stringify({ name: "application_error" }));
        return;
      }
    } else if (message.subject === "Confirm your SAT Studio email change") {
      assert.match(message.text, /code is [0-9a-f]{16}\./);
      assert.doesNotMatch(message.text, /https?:\/\//);
    } else {
      assert.ok(["/?entry=verify", "/?entry=login", "/?entry=reset"]
        .some(entry => message.text.includes(entry)));
    }
    assert.ok(!raw.includes("student-test-password"));
    emailMessages.push(message);
    res.writeHead(200,{"content-type":"application/json"});
    res.end(JSON.stringify({id:"email-fixture-"+emailMessages.length}));
  } catch {
    res.writeHead(400,{"content-type":"application/json"});
    res.end(JSON.stringify({error:"Invalid isolated email fixture request"}));
  }
});
emailFixture.listen(0,"127.0.0.1");
await once(emailFixture,"listening");
const paymobFixture = await startPaymobFixture();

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
      // The fixture server inherits only the system settings it needs.
      PATH: process.env.PATH ?? "/usr/bin:/bin",
      ...(process.env.HOME ? { HOME: process.env.HOME } : {}),
      ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
      LANG: "C.UTF-8",
      TZ: "UTC",
      NEXT_TELEMETRY_DISABLED: "1",
      NEXT_PUBLIC_ENABLE_DYNAMIC_WORKSPACE: String(dynamicWorkspaceEnabled),
      OPENAI_API_KEY: "",
      SAT_ENABLE_ROLE_DRAFTS:["--overviews","--ai-pages"].includes(suite) ? "" : "1",
      SAT_REQUIRE_CENTER_REVIEW:"1",
      SAT_AI_USD_PER_MILLION:JSON.stringify({"sat-fixture-tutor":{input:2,cached:1,output:5}}),
      SAT_TUTOR_TEST_MODE:["--overviews","--ai-pages"].includes(suite) ? "" : "isolated-http-fixture",
      SAT_ACADEMIC_COPY:"isolated-http-fixture",
      SAT_AGENT_TEST_MODE: "isolated-http-fixture",
      SAT_AGENT_FIXTURE_URL:
        "http://127.0.0.1:"+modelFixture.address().port+"/v1/chat/completions",
      RESEND_API_KEY: "isolated-email-fixture-only",
      SAT_RESET_EMAIL_FROM: "SAT Studio <no-reply@example.test>",
      SAT_PUBLIC_BASE_URL: base,
      SAT_EMAIL_TEST_MODE: "isolated-http-fixture",
      SAT_EMAIL_FIXTURE_URL: "http://127.0.0.1:"+emailFixture.address().port+"/emails",
      SAT_EMAIL_TEST_RECIPIENT: testInbox,
      SAT_SUPPORT_EMAIL: supportEmail,
      PAYMOB_ENABLED: "1",
      PAYMOB_MODE: "test",
      PAYMOB_INTEGRATION_IDS: "9001",
      PAYMOB_SECRET_KEY: "",
      PAYMOB_PUBLIC_KEY: "",
      PAYMOB_API_KEY: "",
      PAYMOB_HMAC_SECRET: "",
      SAT_PAYMOB_TEST_MODE: "isolated-http-fixture",
      SAT_PAYMOB_FIXTURE_URL: paymobFixture.origin,
      AI_GATEWAY_API_KEY: "",
      BLOB_READ_WRITE_TOKEN: "",
      BLOB_STORE_ID: "",
      VERCEL_OIDC_TOKEN: "",
      UPSTASH_REDIS_REST_URL: `http://127.0.0.1:${fixture.address().port}`,
      UPSTASH_REDIS_REST_TOKEN: "integration-fixture-only",
      SAT_TRUST_PROXY_HEADERS: "1",
      INSTRUCTOR_INVITE_CODE: "integration-instructor-invitation",
      SAT_ADMIN_ACCOUNT_IDS: adminId,
      SAT_STUDENT_CHAT_ENABLED: suite === "--phase-7" ? "0" : "1",
      SAT_CHAT_MODERATION_CONFIRMED:"1", SAT_CHAT_MODERATOR_IDS:adminId,
    },
    stdio: ["ignore", "pipe", "pipe"],
  },
);
for (const stream of [app.stdout, app.stderr])
  stream.on("data", (chunk) => {
    output = (output + chunk).slice(-10000);
  });
const cookieJars = new Map();
function fixtureSessionKey(user) {
  const token = cookieJars.get(user)?.split("=")[1];
  assert.ok(token, "The isolated fixture must have a session cookie.");
  return storagePrefix + "session:" + createHash("sha256").update(token).digest("hex");
}
function expireSession(user) {
  const key = fixtureSessionKey(user);
  assert.ok(expirations.get(key) > Date.now(), "Stored sessions need a TTL.");
  expirations.set(key, Date.now() - 1);
}
async function request(
  path,
  { method = "GET", body, user = "guest", status = 200, ip,
    requestOrigin = base, skipWorkspaceRevision = false, expectedAccountId, verifyRequest = true, fetchSite } = {},
) {
  // Existing fixtures previously used unversioned workspace writes. Mirror
  // the current production browser adapter by reading a fresh revision first,
  // except when explicitly testing a legacy/unsafe request.
  let payload = body;
  if (path === "/api/workspace" && method === "PUT" && body?.data &&
      !Object.hasOwn(body, "expectedRevision") && !skipWorkspaceRevision &&
      cookieJars.has(user)) {
    const current = await request("/api/workspace", {user});
    payload = {...body,expectedRevision:current.revision};
  }
  const response = await fetch(base + path, {
    method,
    headers: {
      "content-type": "application/json",
      ...(verifyRequest ? { "x-sat-request": "1" } : {}),
      ...(fetchSite ? { "sec-fetch-site": fetchSite } : {}),
      origin: requestOrigin,
      cookie: cookieJars.get(user) ?? "",
      ...(ip ? { "x-real-ip": ip } : {}),
      ...(expectedAccountId ? { "x-sat-account": expectedAccountId } : {}),
    },
    ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
  });
  for (const cookie of response.headers.getSetCookie()) {
    if (!cookie.startsWith("sat_session_next=")) continue;
    if (path === "/api/auth/login" && response.ok) {
      assert.ok(/; HttpOnly(?:;|$)/i.test(cookie), "Session cookie must be HttpOnly.");
      assert.ok(/; Secure(?:;|$)/i.test(cookie), "Production session cookie must be Secure.");
      assert.ok(/; SameSite=Lax(?:;|$)/i.test(cookie), "Session cookie must use SameSite=Lax.");
      assert.ok(/; Path=\/(?:;|$)/i.test(cookie), "Session cookie must cover SAT Studio.");
      assert.ok(/; Max-Age=604800(?:;|$)/i.test(cookie), "Session cookie must expire in seven days.");
    }
    cookieJars.set(user, cookie.split(";")[0]);
  }
  const result = await response.json();
  const expectedStatuses = Array.isArray(status) ? status : [status];
  assert.ok(expectedStatuses.includes(response.status),
    `${method} ${path} returned ${response.status}, expected ${expectedStatuses.join(" or ")}: ${JSON.stringify(result)}`);
  if (path.startsWith("/api/admin/")) {
    assert.match(
      response.headers.get("cache-control") ?? "",
      /no-store/i,
      `${method} ${path} must not cache privileged administrative data.`,
    );
  }
  if (path.startsWith("/api/consent-links")) {
    assert.match(
      response.headers.get("cache-control") ?? "",
      /no-store/i,
      "Parent and center consent responses must not be cached.",
    );
  }
  return result;
}
// Networked auth delivery runs after the generic HTTP acknowledgement.
async function waitForAccountMail(email, start) {
  const until = Date.now()+8000;
  while(Date.now()<until) {
    const message = emailMessages.slice(start).find(item=>item.to?.includes(email));
    if(message) return message;
    await delay(20);
  }
  assert.fail("Expected a new message in the isolated account mailbox.");
}
function fixtureInvitation(account, expiresAt=Date.now()+3600000) {
  const token = createHash("sha256").update(crypto.randomUUID()).digest("hex");
  values.set(storagePrefix+"registration-invite:"+createHash("sha256").update(token).digest("hex"),
    JSON.stringify({email:account.email.toLowerCase(), role:account.requestedRole??account.role??"student", expiresAt, issuedBy:"fixture"}));
  return token;
}
let registrationIpCounter=100;
async function registerAccount(user,account,{ip}={}) {
  const slot = registrationIpCounter++;
  const registrationIp = ip ?? (slot < 255 ? "198.51.100." + slot : "203.0.113." + (slot - 254));
  const start = emailMessages.length;
  const created=await request("/api/auth/register",{
    method:"POST",user,status:202,ip:registrationIp,body:account,
  });
  assert.equal(created.verificationRequired,true);
  assert.equal(created.email,account.email);
  assert.equal(created.emailDelivery,"resend");
  assert.equal(cookieJars.has(user),false,
    "Registration must not issue a session before email ownership is verified.");
  const message=await waitForAccountMail(account.email,start);
  assert.ok(message,"A verification email must be delivered through the configured provider.");
  const linkText=message.text.match(/https?:\/\/[^\s]+/)?.[0];
  assert.ok(linkText,"The verification email must contain a one-time link.");
  const token=new URLSearchParams(new URL(linkText).hash.replace(/^#/,"")).get("token");
  assert.ok(token,"The verification link must keep its token in the URL fragment.");
  await request("/api/auth/verify-email",{
    method:"POST",user,status:200,ip:registrationIp,body:{token},
  });
  await request("/api/auth/verify-email",{
    method:"POST",user,status:400,ip:registrationIp,body:{token},
  });
  return request("/api/auth/login",{
    method:"POST",user,status:200,ip:registrationIp,
    body:{email:account.email,password:account.password},
  });
}

async function fileRequest(
  path,
  { method = "GET", user = "guest", body, status = 200 } = {},
) {
  const response = await fetch(base + path, {
    method,
    headers: {
      "x-sat-request": "1",
      origin: base,
      cookie: cookieJars.get(user) ?? "",
    },
    ...(body ? { body } : {}),
  });
  assert.equal(
    response.status,
    status,
    `${method} ${path}: expected ${status}`,
  );
  return response;
}
async function verifyPromotion(user, email, password, workspaceBeforePromotion) {
  await request("/api/auth/activate-instructor", {
    method: "POST", user,status:403,
    body: { instructorCode: "integration-instructor-invitation" },
  });
  await request("/api/admin/users", {
    method:"POST",user:"admin",body:{email,role:"instructor"},
  });
  const upgraded = await request("/api/auth/me", { user });
  assert.equal(upgraded.user.role, "instructor");
  assert.deepEqual(upgraded.data, workspaceBeforePromotion);
  await request("/api/auth/logout", {
    method: "POST",
    user,
    body: {},
  });
  assert.equal((await request("/api/auth/me", { user })).user, null);
  await request("/api/auth/login", {
    method: "POST",
    user,
    body: { email, password },
  });
  assert.deepEqual(
    (await request("/api/workspace", { user })).data,
    workspaceBeforePromotion,
  );
}

async function runCore() {
  // Public marketing routes must render real, accessible content, not a
  // placeholder or a dashboard-only client shell.
  const publicPages = [
    ["/digital-sat", "Practice the Digital SAT format", "What you’ll practice"],
    ["/students", "Build an SAT study routine", "Plan your study time"],
    ["/teachers", "Teach SAT preparation in your own classroom", "Review enrollment"],
    ["/families", "Support learners with their permission", "Learning center classrooms"],
    ["/resources", "SAT study resources", "External resources"],
    ["/about", "About SAT Studio", "Privacy and score reporting"],
    ["/help", "Help &amp; guides", "Accounts and sign-in"],
  ];
  const icon = await fetch(base + "/favicon.svg");
  assert.equal(icon.status, 200);
  assert.match(icon.headers.get("content-type") ?? "", /image\/svg\+xml/);
  for (const [route, headline, section] of publicPages) {
    const response = await fetch(base + route);
    assert.equal(response.status, 200, "Public route unavailable: " + route);
    assert.match(response.headers.get("content-type") ?? "", /text\/html/);
    const html = await response.text();
    assert.match(html, /<link [^>]*rel="icon"[^>]*href="\/favicon\.svg"/, "Missing site icon on " + route);
    assert.ok(html.includes(headline), "Missing headline on " + route);
    assert.ok(html.includes(section), "Missing section on " + route);
    assert.ok(html.includes('href="/digital-sat"'), "Missing Digital SAT navigation on " + route);
    assert.ok(html.includes('href="/about"'), "Missing About navigation on " + route);
    assert.ok(html.includes('href="/help"'), "Missing Help navigation on " + route);
  }
  const health = await request("/api/health");
  assert.equal(health.storageProvider, "redis");
  failStorageHealth = true;
  try {
    const outage = await request("/api/health", { status: 503 });
    assert.equal(outage.status, "degraded");
    assert.equal(outage.storageConnected, false);
    assert.ok(!JSON.stringify(outage).includes("internal health provider fixture detail"));
  } finally {
    failStorageHealth = false;
  }
  assert.equal((await request("/api/health")).storageConnected, true);
  const storageWarning = '"event":"account-storage-unavailable"';
  for (let attempt = 0; !output.includes(storageWarning) && attempt < 20; attempt++)
    await delay(50);
  assert.ok(output.includes(storageWarning), "Storage outage should emit a monitoring event.");
  assert.ok(!output.includes("internal health provider fixture detail"));
  // Release headers must protect browser accounts, exam access and grading UI.
  const protectedResponse=await fetch(base+"/api/health");
  assert.equal(protectedResponse.headers.get("x-frame-options"),"DENY");
  assert.equal(protectedResponse.headers.get("x-content-type-options"),"nosniff");
  assert.equal(protectedResponse.headers.get("referrer-policy"),
    "strict-origin-when-cross-origin");
  assert.match(protectedResponse.headers.get("content-security-policy")??"",
    /frame-ancestors 'none'/);
  assert.match(protectedResponse.headers.get("permissions-policy")??"",
    /microphone=\(\)/);
  assert.deepEqual(await request("/api/auth/setup"), { ai: true, dynamic: dynamicWorkspaceEnabled });
  assert.equal(protectedResponse.headers.get("cache-control"),"no-store");
  assert.match(protectedResponse.headers.get("strict-transport-security")??"",
    /max-age=31536000/);
  assert.equal(health.storageConnected, true);
  const pendingEmail="pending-verification@example.test";
  const pendingPassword="pending-verification-password";
  const pendingIp="198.51.100.90";
  const probe = {name:"Invite Test",email:pendingEmail,role:"student",password:pendingPassword};
  const invitation = fixtureInvitation(probe);
  await request("/api/auth/register",{method:"POST",ip:"198.51.100.83",status:400,
    body:{...probe,requestedRole:"admin"}});
  for (const extra of [{invitation:"invalid"},{invitation:fixtureInvitation(probe,Date.now()-1)},
      {invitation,role:"parent"},{invitation,email:"another@example.test"}])
    await request("/api/auth/register",{method:"POST",ip:"198.51.100.83",status:403,body:{...probe,...extra}});
  if (!dynamicWorkspaceEnabled) {
    await request("/api/auth/register", {
      method: "POST", ip: pendingIp, status: 403,
      body: { ...probe, invitation, workspaceExperience: "dynamic" },
    });
    assert.equal(emailMessages.length, 0);
  }
  const pendingRegistration=await request("/api/auth/register",{
    method:"POST",user:"pending-email",status:202,ip:pendingIp,
    body:{invitation,name:"Pending Verification",email:pendingEmail,password:pendingPassword,
      role:"student",preferredExam:"sat",...(dynamicWorkspaceEnabled && {workspaceExperience:"dynamic"}),setup:{method:"practice"}},
  });
  await request("/api/auth/register",{method:"POST",ip:pendingIp,status:403,body:{...probe,invitation}});
  assert.equal(pendingRegistration.emailDelivery,"resend");
  const firstMessage = await waitForAccountMail(pendingEmail,0);
  const firstLink = firstMessage.text.match(/https?:\/\/[^\s]+/)?.[0];
  const firstToken = new URLSearchParams(new URL(firstLink).hash.slice(1)).get("token");
  const verificationKey = storagePrefix + "auth-verify:" +
    createHash("sha256").update(firstToken).digest("hex");
  assert.ok(expirations.get(verificationKey) > Date.now());
  expirations.set(verificationKey, Date.now() - 1);
  await request("/api/auth/verify-email", {
    method:"POST", user:"pending-email", ip:pendingIp, status:400, body:{token:firstToken},
  });
  assert.equal(cookieJars.has("pending-email"),false);
  await request("/api/auth/login",{
    method:"POST",user:"pending-email",status:403,ip:pendingIp,
    body:{email:pendingEmail,password:pendingPassword},
  });
  const resendStart=emailMessages.length;
  const resent=await request("/api/auth/resend-verification",{
    method:"POST",user:"pending-email",ip:"198.51.100.91",
    body:{email:pendingEmail},
  });
  assert.equal(resent.ok,true);
  const pendingMessage=await waitForAccountMail(pendingEmail,resendStart);
  const pendingLink=pendingMessage.text.match(/https?:\/\/[^\s]+/)?.[0];
  const pendingToken=new URLSearchParams(new URL(pendingLink).hash.replace(/^#/,"")).get("token");
  failNextAccountWrite = true;
  await request("/api/auth/verify-email", {
    method: "POST", user: "pending-email", status: 503, ip: pendingIp,
    body: { token: pendingToken },
  });
  await request("/api/auth/verify-email",{
    method:"POST",user:"pending-email",status:200,ip:pendingIp,body:{token:pendingToken},
  });
  const verifiedPending = await request("/api/auth/login",{
    method:"POST",user:"pending-email",status:200,ip:pendingIp,
    body:{email:pendingEmail,password:pendingPassword},
  });
  assert.equal(verifiedPending.user.workspaceExperience, dynamicWorkspaceEnabled ? "dynamic" : "ai");
  const setupRequest = {method:"PUT",user:"pending-email",expectedAccountId:verifiedPending.user.id,
    body:{stage:"personalize",expectedRevision:0}};
  assert.deepEqual(verifiedPending.user.setup,{role:"student",method:"practice",revision:0,stage:"welcome"});
  await request("/api/auth/setup",{...setupRequest,expectedAccountId:adminId,status:409});
  await request("/api/auth/setup",{...setupRequest,expectedAccountId:undefined,status:409});
  await request("/api/auth/setup",{...setupRequest,requestOrigin:"https://elsewhere.example.test",status:403});
  await request("/api/auth/setup",{...setupRequest,verifyRequest:false,status:403});
  await request("/api/auth/setup",{...setupRequest,body:{...setupRequest.body,role:"admin"},status:409});
  assert.equal((await request("/api/auth/setup",setupRequest)).setup.stage,"personalize");
  await request("/api/auth/setup",{...setupRequest,status:409});
  assert.equal((await request("/api/auth/me",{user:"pending-email"})).user.setup.revision,1);
  await request("/api/auth/google",{method:"POST",user:"pending-email",body:{intent:"login"},status:503});
  await request("/api/auth/register",{method:"POST",ip:pendingIp,status:403,body:{
    name:"Rejected",email:"invalid-admin@example.test",password:pendingPassword,role:"admin",
  }});
  const recoveryIp = "198.51.100.106";
  async function issueRecoveryLink() {
    const start=emailMessages.length;
    await request("/api/auth/reset-request", {
      method: "POST", ip: recoveryIp, body: { email: pendingEmail },
    });
    const mail = await waitForAccountMail(pendingEmail,start);
    assert.ok(mail.to.includes(pendingEmail));
    return new URLSearchParams(new URL(mail.text.match(/https?:\/\/\S+/)[0]).hash.slice(1)).get("token");
  }
  const expiredReset = await issueRecoveryLink();
  const expiredKey = storagePrefix + "auth-reset:" +
    createHash("sha256").update(expiredReset).digest("hex");
  assert.ok(expirations.get(expiredKey) > Date.now());
  expirations.set(expiredKey, Date.now() - 1);
  const recoveredPassword = "recovered-fixture-password";
  const confirmRecovery = (token, status) => request("/api/auth/reset-confirm", {
    method: "POST", ip: recoveryIp, status,
    body: { token, password: recoveredPassword },
  });
  await confirmRecovery(expiredReset, 400);
  await confirmRecovery("invalid", 400);
  const exhaustedResetIp = "198.51.100.239";
  const resetAttempt = (status) => request("/api/auth/reset-confirm", {
    method: "POST", ip: exhaustedResetIp, status,
    body: { token: "invalid", password: recoveredPassword },
  });
  for (let attempt = 0; attempt < 20; attempt++) await resetAttempt(400);
  await resetAttempt(429);
  const firstReset = await issueRecoveryLink();
  const secondReset = await issueRecoveryLink();
  failNextAccountWrite = true;
  await confirmRecovery(firstReset, 503);
  assert.ok((await request("/api/auth/me", { user: "pending-email" })).user);
  await Promise.all([
    confirmRecovery(firstReset, [200, 400]),
    confirmRecovery(firstReset, [200, 400]),
  ]).then(results => assert.equal(results.filter(result => result.ok).length, 1));
  await confirmRecovery(firstReset, 400);
  await confirmRecovery(secondReset, 400);
  assert.equal((await request("/api/auth/me", { user: "pending-email" })).user, null);
  await request("/api/workspace", { user: "pending-email", status: 401 });
  await request("/api/auth/login", {
    method: "POST", user: "pending-email", status: 401, ip: recoveryIp,
    body: { email: pendingEmail, password: pendingPassword },
  });
  await request("/api/auth/login", {
    method: "POST", user: "pending-email", status: 200, ip: recoveryIp,
    body: { email: pendingEmail, password: recoveredPassword },
  });
  assert.equal((await request("/api/auth/me",{user:"pending-email"})).user.setup.stage,"personalize","Password recovery preserves unfinished setup.");
  const sessionFixture = { method: "POST", ip: recoveryIp, body: { email: pendingEmail, password: recoveredPassword } };
  await request("/api/auth/login", { ...sessionFixture, user: "expiry-fixture" });
  expireSession("expiry-fixture");
  await request("/api/workspace", { user: "expiry-fixture", status: 401 });
  await request("/api/auth/login", { ...sessionFixture, user: "logout-fixture" });
  const loggedOutSession = fixtureSessionKey("logout-fixture");
  const oldCookie = cookieJars.get("logout-fixture");
  await request("/api/auth/logout", { method: "POST", user: "logout-fixture", expectedAccountId: verifiedPending.user.id });
  assert.ok(!values.has(loggedOutSession), "Logout must remove the stored session.");
  cookieJars.set("expired-logout-fixture", oldCookie);
  await request("/api/workspace", { user: "expired-logout-fixture", status: 401 });
  console.log("PASS: production cookie flags, expired sessions, logout, one-time reset, interrupted writes, and previous-session invalidation.");
  const student = await registerAccount("student",{
    name:"Test Student",email:"student@example.test",
    password:"student-test-password",role:"student",preferredExam:"sat",
  });
  assert.equal(student.user.role, "student");
  assert.equal(student.user.preferredExam, "sat");
  assert.equal(student.user.workspaceExperience, "ai");

  // A tab can keep its data and revision after another tab replaces its cookie.
  const firstAccountWorkspace = await request("/api/workspace", { user: "student" });
  const secondAccountWorkspace = await request("/api/workspace", { user: "pending-email" });
  assert.deepEqual(firstAccountWorkspace.data, secondAccountWorkspace.data);
  assert.notEqual(firstAccountWorkspace.revision, secondAccountWorkspace.revision);
  const otherAccount = { user: "pending-email", status: 409, expectedAccountId: student.user.id };
  const workspaceExperiencePath = "/api/account/workspace-experience";
  const studentContext = { user: "student", expectedAccountId: student.user.id };
  const switchExperience = { workspaceExperience: "dynamic", expectedWorkspaceExperience: "ai" };
  await request(workspaceExperiencePath, { status: 401 });
  await request(workspaceExperiencePath, { user: "student", status: 400 });
  await request(workspaceExperiencePath, otherAccount);
  await request(workspaceExperiencePath, {
    ...otherAccount,
    method: "PUT",
    body: { workspaceExperience: "ai", expectedWorkspaceExperience: "dynamic" },
  });
  await request(workspaceExperiencePath, {
    ...studentContext,
    method: "PUT",
    status: 403,
    requestOrigin: "https://other.example.test",
    body: switchExperience,
  });
  await request(workspaceExperiencePath, {
    ...studentContext,
    method: "PUT",
    status: 403,
    requestOrigin: base.replace("http:", "https:"),
    body: switchExperience,
  });
  assert.deepEqual(await request(workspaceExperiencePath, studentContext), { workspaceExperience: "ai" });
  if (dynamicWorkspaceEnabled) {
    assert.deepEqual(await request(workspaceExperiencePath, {
      ...studentContext,
      method: "PUT",
      body: switchExperience,
    }), { workspaceExperience: "dynamic" });
    assert.equal((await request("/api/auth/me", studentContext)).user.workspaceExperience, "dynamic");
    assert.deepEqual(await request("/api/workspace", studentContext), firstAccountWorkspace);
    const otherCurrent = await request("/api/auth/me", { user: "pending-email" });
    assert.equal(otherCurrent.user.workspaceExperience, "dynamic");
    assert.deepEqual(await request(workspaceExperiencePath, {
      ...studentContext,
      method: "PUT",
      body: { workspaceExperience: "ai", expectedWorkspaceExperience: "dynamic" },
    }), { workspaceExperience: "ai" });
  } else {
    await request(workspaceExperiencePath, {
      ...studentContext, method: "PUT", status: 403, body: switchExperience,
    });
    assert.deepEqual(await request("/api/workspace", studentContext), firstAccountWorkspace);
    assert.equal((await request("/api/auth/me", studentContext)).user.workspaceExperience, "ai");
    assert.equal((await request("/api/auth/me", { user: "pending-email" })).user.workspaceExperience, "ai");
  }
  console.log("PASS: student workspace selection survives verified signup and session reload, stays account-scoped, and leaves academic records untouched.");
  // A forged/stale account header must be rejected even with a valid
  // revision for the currently signed-in (different) account.
  await request("/api/workspace", {
    method: "PUT", user: "pending-email", status: 409,
    expectedAccountId: student.user.id,
    body: {
      data: { ...secondAccountWorkspace.data, target: 1470 },
      expectedRevision: secondAccountWorkspace.revision,
    },
  });
  assert.deepEqual(await request("/api/workspace", { user: "pending-email" }),
    secondAccountWorkspace, "Account switching must not overwrite the new account's records.");
  await request("/api/workspace", {
    method: "PUT", user: "pending-email", status: 409,
    body: { data: { ...firstAccountWorkspace.data, target: 1470 }, expectedRevision: firstAccountWorkspace.revision },
  });
  await request("/api/workspace", {
    method: "PUT", user: "pending-email", status: 409,
    body: { data: firstAccountWorkspace.data, expectedRevision: firstAccountWorkspace.revision },
  });
  await request("/api/workspace", {
    method: "PUT", user: "pending-email", status: 428,
    body: { data: secondAccountWorkspace.data, expectedRevision: secondAccountWorkspace.revision.split(".")[1] },
  });
  for (const path of ["/api/workspace", "/api/account/profile", "/api/access-requests", "/api/workspace/backups",
    "/api/exams/history", "/api/classrooms", "/api/student/notifications", "/api/consent-links?kind=parent"])
    await request(path, otherAccount);
  await request("/api/access-requests", { ...otherAccount, method: "POST", body: { role: "instructor" } });
  await request("/api/access-requests", { ...otherAccount, method: "DELETE" });
  assert.equal((await request("/api/access-requests", { user: "pending-email" })).request, null);
  await request("/api/workspace/backups", { ...otherAccount, method: "POST", body: {} });
  await request("/api/classrooms", {
    ...otherAccount, method: "POST", body: { action: "join-preview", code: "TESTCODE12" },
  });
  await request("/api/consent-links", {
    ...otherAccount, method: "POST", body: { action: "request", kind: "parent" },
  });
  await request("/api/student/notifications", {
    ...otherAccount, method: "PUT", body: { action: "mark-read", id: "active-exam-fixture" },
  });
  assert.deepEqual((await request("/api/student/notifications", { user: "pending-email" })).readIds, []);
  await request("/api/account/profile", {
    ...otherAccount, method: "PUT", body: { name: "Wrong account", expectedName: "Pending Verification" },
  });
  await request("/api/exams/history", { ...otherAccount, method: "POST", body: { records: [] } });
  await request("/api/auth/logout", { ...otherAccount, method: "POST", body: {} });
  assert.deepEqual(await request("/api/workspace", { user: "pending-email" }), secondAccountWorkspace);
  assert.equal((await request("/api/account/profile", { user: "pending-email" })).user.name, "Pending Verification");
  console.log("PASS: changing accounts in another tab cannot redirect stale workspace actions or sign-out.");

  // Student notification read state is durable, account-scoped, and role-gated.
  const emptyNotificationState = await request("/api/student/notifications", {
    user: "student",
  });
  assert.deepEqual(emptyNotificationState.readIds, []);
  await request("/api/student/notifications", { user: "guest", status: 401 });
  await request("/api/student/notifications", {
    method: "PUT", user: "guest", status: 401,
    body: { action: "mark-read", id: "active-exam-fixture" },
  });
  const markedNotification = await request("/api/student/notifications", {
    method: "PUT", user: "student",
    body: { action: "mark-read", id: "active-exam-fixture" },
  });
  assert.deepEqual(markedNotification.readIds, ["active-exam-fixture"]);
  await Promise.all([
    request("/api/student/notifications", {
      method: "PUT", user: "student",
      body: { action: "mark-read", id: "parallel-read-one" },
    }),
    request("/api/student/notifications", {
      method: "PUT", user: "student",
      body: { action: "mark-read", id: "parallel-read-two" },
    }),
  ]);
  const afterParallelReads = await request("/api/student/notifications", {
    user: "student",
  });
  assert.ok(afterParallelReads.readIds.includes("parallel-read-one"));
  assert.ok(afterParallelReads.readIds.includes("parallel-read-two"),
    "Concurrent read updates must not overwrite each other.");
  const allMarkedNotifications = await request("/api/student/notifications", {
    method: "PUT", user: "student",
    body: {
      action: "mark-all-read",
      ids: ["active-exam-fixture", "assignment-fixture"],
    },
  });
  assert.ok(allMarkedNotifications.readIds.includes("active-exam-fixture"));
  assert.ok(allMarkedNotifications.readIds.includes("assignment-fixture"));
  assert.ok(allMarkedNotifications.readIds.includes("parallel-read-one"));
  assert.ok(allMarkedNotifications.readIds.includes("parallel-read-two"));
  assert.deepEqual(
    (await request("/api/student/notifications", { user: "student" })).readIds,
    allMarkedNotifications.readIds,
    "Read state must survive a separate authenticated request.",
  );
  await request("/api/student/notifications", {
    method: "PUT", user: "student", status: 400,
    body: { action: "mark-read", id: "!" },
  });
  const initialStudentTodos=await request("/api/dashboard/student-todos",{user:"student"});
  assert.deepEqual(initialStudentTodos.todos,[]);
  const initialResults=await request("/api/dashboard/student-results",{user:"student"});
  assert.equal(initialResults.count,0);
  await request("/api/dashboard/student-results",{user:"guest",status:401});
  await request("/api/dashboard/student-results",{user:"teacher",status:401});
  await request("/api/dashboard/student-results",{user:"admin",status:401});
  assert.equal(initialStudentTodos.openCount,0);
  await request("/api/dashboard/student-todos",{user:"guest",status:401});
  await request("/api/auth/track",{
    user:"student",method:"POST",status:404,body:{preferredExam:"sat"},
  });
  await request("/api/auth/register",{
    method:"POST",user:"reject-est",status:400,
    body:{name:"Unsupported Exam",email:"no-est@example.test",
      password:"unsupported-exam-password",role:"student",preferredExam:"est-i"},
  });
  assert.ok(!("passwordHash" in student.user));

  // Distributed invalid guesses across distinct network addresses must be
  // blocked by an account-wide budget, not only by per-IP throttles.
  const distributedEmail="student@example.test";
  await Promise.all(Array.from({length:35},(_,i)=>
    request("/api/auth/login",{
      method:"POST",user:"distributed-guess-"+i,status:401,
      ip:"203.0.113."+String(i+1),
      body:{email:distributedEmail,password:"wrong-password-123"},
    }),
  ));
  const tooMany=await request("/api/auth/login",{
    method:"POST",user:"distributed-blocked",status:429,
    ip:"203.0.113.57",
    body:{email:distributedEmail,password:"wrong-password-123"},
  });
  assert.match(tooMany.error,/Too many failed sign-in attempts/);
  // Unlike a blanket account lockout, the correct credentials must still
  // work from a different IP after an attacker exhausts failed attempts.
  const protectedLogin=await request("/api/auth/login",{
    method:"POST",user:"legitimate-after-attack",status:200,
    ip:"203.0.113.99",
    body:{email:distributedEmail,password:"student-test-password"},
  });
  assert.equal(protectedLogin.user.id,student.user.id);
  assert.ok(![...values.keys()].some(key=>key.includes(distributedEmail)),
    "Throttle storage must never persist plaintext student email addresses.");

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
  // Shared instructor codes never confer roles, even when guessed correctly.
  await registerAccount("invite-probe",{
    name:"Invite Security Probe",email:"invite-probe@example.test",
    password:"security-probe-password",role:"student",preferredExam:"sat",
  });
  const blocked=await request("/api/auth/activate-instructor",{
    method:"POST",user:"invite-probe",status:403,
    body:{instructorCode:"integration-instructor-invitation"},
  });
  assert.match(blocked.error,/administrator/i);
  assert.equal((await request("/api/auth/me",{user:"invite-probe"})).user.role,"student");
  await request("/api/admin/users?email=teacher@example.test",{user:"student",status:403});
  await request("/api/admin/users",{
    method:"POST",user:"student",status:403,
    body:{email:"invite-probe@example.test",role:"admin"},
  });

  // Teachers register without authority; only a verified admin grants access.
  await request("/api/auth/login",{
    method:"POST",user:"admin",status:200,
    body:{email:adminEmail,password:adminPassword},
  });
  const {testAdminFactor}=await import("./test-admin-factor.mjs");
  await testAdminFactor({port:fixture.address().port,adminId,email:adminEmail,password:adminPassword,oldCookie:cookieJars.get("admin")});
  const teacherRegistration=await registerAccount("teacher",{
    name:"Test Teacher",email:"teacher@example.test",
    password:"teacher-test-password",role:"student",preferredExam:"sat",
    requestedRole:"instructor",
  });
  assert.equal(teacherRegistration.staffRequestSubmitted,true);
  assert.equal((await request("/api/auth/me",{user:"teacher"})).user.role,"student");
  const staffRequested=await request("/api/access-requests",{
    user:"teacher",method:"POST",body:{role:"instructor"},
  });
  assert.equal(staffRequested.request.status,"pending");
  assert.equal((await request("/api/auth/me",{user:"teacher"})).user.role,"student");
  assert.equal((await request("/api/access-requests",{user:"teacher"})).request.role,"instructor");
  await request("/api/access-requests",{user:"guest",status:401});
  await request("/api/access-requests",{
    user:"student",method:"POST",status:403,body:{role:"student"},
  });
  await request("/api/admin/access-requests",{user:"student",status:403});
  await request("/api/admin/access-requests",{user:"teacher",status:403});
  const adminSession=await request("/api/auth/login",{
    method:"POST",user:"admin",status:200,
    body:{email:adminEmail,password:adminPassword},
  });
  // Exercise every admin GET route with unauthenticated and ordinary student
  // sessions. The shared request helper also enforces Cache-Control: no-store.
  const adminGetRoutes = [
    "/api/admin/access-requests",
    "/api/admin/activity",
    "/api/admin/analytics",
    "/api/admin/backups",
    "/api/admin/centers",
    "/api/admin/classrooms",
    "/api/admin/content-governance",
    "/api/admin/glossary",
    "/api/admin/database",
    "/api/admin/directory",
    "/api/admin/integrations",
    "/api/admin/overview",
    "/api/admin/users",
  ];
  for (const route of adminGetRoutes) {
    await request(route, { user: "guest", status: 401 });
    await request(route, { user: "student", status: 403 });
  }
  // A logged-in administrator must not be able to mutate roles from a
  // cross-origin browser request, even when the caller supplies the marker header.
  await request("/api/admin/users",{
    method:"POST",user:"admin",status:403,
    requestOrigin:"https://attacker.example",
    body:{email:"teacher@example.test",role:"instructor"},
  });
  assert.equal((await request("/api/auth/me",{user:"teacher"})).user.role,"student",
    "Rejected cross-origin role changes must leave the account unchanged.");
  const adminInbox=await request("/api/admin/access-requests",{user:"admin"});
  const teacherPendingRequest=adminInbox.requests.find(req=>
    req.email==="teacher@example.test"&&req.requestedRole==="instructor");
  assert.ok(teacherPendingRequest,"Expected the teacher's pending instructor request.");
  await request("/api/admin/access-requests",{
    method:"POST",user:"admin",status:403,
    requestOrigin:"https://attacker.example",
    body:{
      action:"decline",id:teacherPendingRequest.id,
      expectedRole:teacherPendingRequest.requestedRole,
      expectedRequestedAt:teacherPendingRequest.requestedAt,
      expectedRequestId:teacherPendingRequest.requestId,
    },
  });
  const stillPending=await request("/api/admin/access-requests",{user:"admin"});
  assert.ok(stillPending.requests.some(req=>
    req.id===teacherPendingRequest.id&&req.requestId===teacherPendingRequest.requestId),
    "A cross-origin staff-request review must not change the pending request.");
  const teacherApproval={
    email:teacherPendingRequest.email,role:teacherPendingRequest.requestedRole,
    targetAccountId:teacherPendingRequest.id,
    staffReview:{expectedRole:teacherPendingRequest.requestedRole,
      expectedRequestedAt:teacherPendingRequest.requestedAt,
      expectedRequestId:teacherPendingRequest.requestId},
  };
  failNextAccountWrite=true;
  await request("/api/admin/users",{
    method:"POST",user:"admin",status:503,body:teacherApproval,
  });
  assert.equal((await request("/api/auth/me",{user:"teacher"})).user.role,"student");
  assert.equal((await request("/api/access-requests",{user:"teacher"})).request.status,"pending");
  const teacherRole=await request("/api/admin/users",{
    method:"POST",user:"admin",
    body:teacherApproval,
  });
  assert.equal(teacherRole.user.role,"instructor");
  assert.equal((await request("/api/auth/me",{user:"teacher"})).user.role,"instructor");
  await request("/api/student/notifications", { user: "teacher", status: 403 });
  await request("/api/student/notifications", { user: "admin", status: 403 });
  await request("/api/student/notifications", {
    method: "PUT", user: "teacher", status: 403,
    body: { action: "mark-read", id: "active-exam-fixture" },
  });
  await request("/api/dashboard/student-results",{user:"teacher",status:403});
  await request("/api/dashboard/student-results",{user:"admin",status:403});
  assert.equal((await request("/api/access-requests",{user:"teacher"})).request.status,"approved");
  assert.ok(!(await request("/api/admin/access-requests",{user:"admin"})).requests
    .some(req=>req.email==="teacher@example.test"));
  const auditLookup=await request("/api/admin/users?email=teacher@example.test",{user:"admin"});
  assert.equal(auditLookup.audit[0].beforeRole,"student");
  assert.equal(auditLookup.audit[0].afterRole,"instructor");
  assert.equal(auditLookup.audit[0].actorId,adminId);
  await request("/api/admin/activity",{user:"guest",status:401});
  await request("/api/admin/activity",{user:"student",status:403});
  await request("/api/admin/activity",{user:"teacher",status:403});
  const activityBeforeAdminPromotion=await request("/api/admin/activity",{user:"admin"});
  assert.ok(activityBeforeAdminPromotion.events.some(event=>
    event.targetName==="Test Teacher"&&event.afterRole==="instructor"));
  assert.ok(!("adminAudit" in auditLookup.user));
  assert.ok(!("passwordHash" in auditLookup.user));
  assert.ok(!("staffRequest" in auditLookup.user));
  assert.ok(!("adminAudit" in (await request("/api/auth/me",{user:"teacher"})).user));
  const listed=await request("/api/admin/directory?page=0",{user:"admin"});
  assert.ok(listed.totalIndexed>=3);
  assert.ok(listed.users.some(u=>u.email==="teacher@example.test"&&u.role==="instructor"));
  assert.ok(listed.users.every(u=>!("passwordHash" in u)&&!("adminAudit" in u)));
  assert.match(listed.note,/Older accounts/);
  // Directory pagination must accept valid numeric pages for every directory.
  await request("/api/admin/centers?page=0",{user:"admin"});
  await request("/api/admin/centers?page=1",{user:"admin"});
  await request("/api/admin/classrooms?page=0",{user:"admin"});
  await request("/api/admin/classrooms?page=1",{user:"admin"});
  await request("/api/admin/centers?page=-1",{user:"admin",status:400});
  await request("/api/admin/classrooms?page=-1",{user:"admin",status:400});
  await request("/api/admin/directory?page=0",{user:"teacher",status:403});
  await request("/api/admin/directory?page=0",{user:"student",status:403});
  await request("/api/admin/directory?page=0",{user:"guest",status:401});
  await request("/api/admin/directory?page=-1",{user:"admin",status:400});
  for (const [user, role] of [
    ["teacher2","instructor"],
    ["pending-student","student"],
  ]) {
    await registerAccount(user,{
      name: user === "teacher2" ? "Test Teacher" : `Test ${user}`, email:`${user}@example.test`,
      password:"another-test-password",role:"student",preferredExam:"sat",
    });
    if(role==="instructor")await request("/api/admin/users",{
      method:"POST",user:"admin",body:{email:`${user}@example.test`,role},
    });
  }
  // Admin authorization must apply on the server, not only in the sidebar.
  assert.equal(adminSession.user.role,"admin");
  assert.equal((await request("/api/auth/me",{user:"admin"})).user.role,"admin");
  const adminHealth=await request("/api/admin/overview",{user:"admin"});
  assert.equal(adminHealth.accountRole,"admin");
  assert.equal(adminHealth.canManageAdmins,true);
  assert.equal(typeof adminHealth.services.storageConnected,"boolean");
  const databaseStatus = await request("/api/admin/database", { user: "admin" });
  assert.equal(databaseStatus.reachable, true);
  assert.equal(databaseStatus.probe, undefined);
  const probeDatabase = (options = {}) =>
    request("/api/admin/database", { method: "POST", user: "admin", ...options });
  await probeDatabase({ requestOrigin: "https://outside.example", status: 403 });
  await probeDatabase({ expectedAccountId: student.user.id, status: 409 });
  await probeDatabase({ user: "student", status: 403 });
  await probeDatabase({ user: "guest", status: 401 });
  const databaseHealth = await probeDatabase({ expectedAccountId: adminId });
  assert.equal(databaseHealth.provider, "redis");
  assert.equal(databaseHealth.configured, true);
  assert.equal(databaseHealth.reachable, true);
  assert.equal(databaseHealth.probe.status, "passed");
  for (const check of [
    "initialWrite", "readBack", "compareAndSet", "staleWriteRejected",
    "finalValueVerified", "cleanupSucceeded",
  ]) assert.equal(databaseHealth.probe[check], true, "Database probe failed: " + check);
  assert.ok(!JSON.stringify(databaseHealth).includes("health:admin-cas:"));
  assert.ok(![...values.keys()].some(key => key.includes("health:admin-cas:")));
  for (let attempt = 0; attempt < 5; attempt++) await probeDatabase();
  await probeDatabase({ status: 429 });
  const databaseLimitKey = storagePrefix + "throttle:admin-database-probe";
  values.delete(databaseLimitKey);
  expirations.delete(databaseLimitKey);
  await request("/api/admin/database", { user: "teacher", status: 403 });
  await request("/api/admin/database", { user: "student", status: 403 });
  await request("/api/admin/database", { user: "guest", status: 401 });
  const lookedUp=await request("/api/admin/users?email=teacher@example.test",{user:"admin"});
  assert.equal(lookedUp.user.role,"instructor");
  assert.ok(!("passwordHash" in lookedUp.user));
  await request("/api/admin/users?email=teacher@example.test",{user:"teacher",status:403});
  const grant=await request("/api/admin/users",{
    method:"POST",user:"admin",
    body:{email:"invite-probe@example.test",role:"admin"},
  });
  assert.equal(grant.user.role,"admin");
  assert.equal((await request("/api/auth/me",{user:"invite-probe"})).user.role,"admin");
  assert.ok(!("adminGrantNonce" in grant.user),
    "Account grant generations must never appear in public account objects.");
  const promotedNonce=(await request("/api/admin/users?email=invite-probe@example.test",
    {user:"admin"}));
  assert.ok(!("adminGrantNonce" in promotedNonce.user));
  const probeId=promotedNonce.user.id;
  const rawPromoted=JSON.parse(values.get(storagePrefix+"user:"+probeId));
  assert.equal(typeof rawPromoted.adminGrantNonce,"string");
  const firstGrantKey=storagePrefix+"admin-grant:"+probeId+":"+rawPromoted.adminGrantNonce;
  const firstGrant=JSON.parse(values.get(firstGrantKey));
  assert.equal(firstGrant.grantNonce,rawPromoted.adminGrantNonce);
  // Concurrent or delayed grants are inert without a matching account CAS.
  values.set(storagePrefix+"admin-grant:"+probeId+":stale-promotion",JSON.stringify({
    ...firstGrant,grantNonce:"stale-promotion",
  }));
  assert.equal((await request("/api/auth/me",{user:"invite-probe"})).user.role,"admin");
  const adminCandidate=await request("/api/access-requests",{
    user:"pending-student",method:"POST",body:{role:"admin"},
  });
  assert.equal(adminCandidate.request.status,"pending");
  assert.equal((await request("/api/auth/me",{user:"pending-student"})).user.role,"student");
  assert.equal((await request("/api/admin/access-requests",{user:"invite-probe"})).requests
    .some(req=>req.email==="pending-student@example.test"),false);
  await request("/api/admin/access-requests",{
    user:"invite-probe",method:"POST",status:403,
    body:{id:(await request("/api/auth/me",{user:"pending-student"})).user.id,action:"decline"},
  });
  const primaryQueue=await request("/api/admin/access-requests",{user:"admin"});
  const reviewedAdminRequest=primaryQueue.requests.find(req=>req.email==="pending-student@example.test");
  assert.ok(reviewedAdminRequest);
  assert.equal(reviewedAdminRequest.requestedRole,"admin");
  assert.equal(typeof reviewedAdminRequest.requestId,"string");
  const reviewedAdminDecline={
    id:reviewedAdminRequest.id,action:"decline",reason:"Primary review rejected the application",
    expectedRole:reviewedAdminRequest.requestedRole,
    expectedRequestedAt:reviewedAdminRequest.requestedAt,
    expectedRequestId:reviewedAdminRequest.requestId,
  };
  await request("/api/admin/access-requests",{
    user:"admin",method:"POST",status:428,
    body:{id:reviewedAdminRequest.id,action:"decline"},
  });
  await request("/api/admin/access-requests",{
    user:"admin",method:"POST",body:reviewedAdminDecline,
  });
  assert.equal((await request("/api/access-requests",{user:"pending-student"})).request.status,"declined");
  const declinedApplication=e=>e.reason==="Primary review rejected the application"&&e.outcome==="Denied";
  assert.ok((await request("/api/admin/activity",{user:"admin"})).history.some(declinedApplication));
  assert.ok(!(await request("/api/admin/activity",{user:"invite-probe"})).history.some(declinedApplication));
  // The same student may create another access request after a decline.
  // An administrator's old queue row must not decline the replacement.
  const freshInstructor=await request("/api/access-requests",{
    user:"pending-student",method:"POST",body:{role:"instructor"},
  });
  assert.equal(freshInstructor.request.status,"pending");
  assert.notEqual(freshInstructor.request.requestId,reviewedAdminDecline.expectedRequestId);
  const staleDecline=await request("/api/admin/access-requests",{
    user:"admin",method:"POST",status:409,body:reviewedAdminDecline,
  });
  assert.match(staleDecline.error,/changed since review/i);
  assert.equal((await request("/api/access-requests",{user:"pending-student"})).request.status,"pending");
  const instructorQueue=await request("/api/admin/access-requests",{user:"invite-probe"});
  const reviewedInstructor=instructorQueue.requests.find(req=>req.email==="pending-student@example.test");
  assert.equal(reviewedInstructor?.requestedRole,"instructor");
  // Simulate the applicant cancelling that instructor request and asking for
  // admin instead before a promoted (non-primary) administrator clicks decline.
  const cancelInstructor={user:"pending-student",method:"DELETE",expectedAccountId:reviewedInstructor.id,body:{
    expectedRole:reviewedInstructor.requestedRole,
    expectedRequestId:reviewedInstructor.requestId,
    expectedRequestedAt:reviewedInstructor.requestedAt,
  }};
  await request("/api/access-requests",{...cancelInstructor,expectedAccountId:adminId,status:409});
  assert.equal((await request("/api/access-requests",cancelInstructor)).request.status,"cancelled");
  assert.ok((await request("/api/admin/activity",{user:"admin"})).history.some(e=>
    e.actor===reviewedInstructor.id.slice(0,12)&&e.action==="instructor application"&&e.outcome==="Withdrawn"));
  const replacementAdmin=await request("/api/access-requests",{
    user:"pending-student",method:"POST",body:{role:"admin"},
  });
  assert.equal(replacementAdmin.request.status,"pending");
  await request("/api/access-requests",{...cancelInstructor,status:409});
  assert.equal((await request("/api/access-requests",{user:"pending-student"})).request.requestId,replacementAdmin.request.requestId);
  const nonPrimaryDecline=await request("/api/admin/access-requests",{
    user:"invite-probe",method:"POST",status:403,
    body:{id:reviewedInstructor.id,action:"decline",
      expectedRole:reviewedInstructor.requestedRole,
      expectedRequestedAt:reviewedInstructor.requestedAt,
      expectedRequestId:reviewedInstructor.requestId},
  });
  assert.match(nonPrimaryDecline.error,/primary administrator/i);
  const staleApproval=await request("/api/admin/users",{
    user:"invite-probe",method:"POST",status:409,
    body:{email:reviewedInstructor.email,role:"instructor",targetAccountId:reviewedInstructor.id,
      staffReview:{expectedRole:"instructor",expectedRequestedAt:reviewedInstructor.requestedAt,
        expectedRequestId:reviewedInstructor.requestId}},
  });
  assert.match(staleApproval.error,/changed since review/i);
  assert.equal((await request("/api/auth/me",{user:"pending-student"})).user.role,"student");
  assert.equal((await request("/api/access-requests",{user:"pending-student"})).request.status,"pending");

  await request("/api/admin/users",{
    method:"POST",user:"invite-probe",status:403,
    body:{email:"invite-probe@example.test",role:"student"},
  });
  assert.equal((await request("/api/admin/overview",{user:"invite-probe"})).accountRole,"admin");
  assert.equal((await request("/api/admin/overview",{user:"invite-probe"})).canManageAdmins,false);
  const deniedAdminPromotion=await request("/api/admin/users",{
    method:"POST",user:"invite-probe",status:403,
    body:{email:"pending-student@example.test",role:"admin"},
  });
  assert.match(deniedAdminPromotion.error,/primary administrator/i);
  await request("/api/admin/users",{
    method:"POST",user:"invite-probe",status:403,
    body:{email:"admin-fixture@example.test",name:"Not permitted"},
  });
  await (await import("./test-admin-invitations.mjs")).checkInternalInvitations({request,registerAccount,issuerId:probeId});
  const raceApplicant=await registerAccount("staff-race",{
    email:"staff-race@example.test",name:"Concurrent Staff Review",password:"staff-review-test-password",
    role:"student",preferredExam:"sat",requestedRole:"instructor",
  },{ip:"198.51.100.229"});
  const raceRequest=(await request("/api/access-requests",{user:"staff-race"})).request;
  const raceReview={expectedRole:raceRequest.role,expectedRequestedAt:raceRequest.requestedAt,
    expectedRequestId:raceRequest.requestId};
  const [raceApproval,raceDecline]=await Promise.all([
    request("/api/admin/users",{user:"admin",method:"POST",status:[200,409],body:{
      email:raceApplicant.user.email,role:"instructor",targetAccountId:raceApplicant.user.id,staffReview:raceReview,
    }}),
    request("/api/admin/access-requests",{user:"admin",method:"POST",status:[200,409],body:{
      id:raceApplicant.user.id,action:"decline",...raceReview,
    }}),
  ]);
  assert.equal(Boolean(raceApproval.user),!raceDecline.request,"Exactly one staff decision must succeed.");
  const finalRace=(await request("/api/access-requests",{user:"staff-race"}));
  assert.equal(finalRace.request.status,raceApproval.user?"approved":"declined");
  assert.equal(finalRace.role,raceApproval.user?"instructor":"student");
  // Exercise both page boundaries with indexed records in the isolated store.
  const queueShard = storagePrefix + "staff-requests-index:v1:f";
  const originalShard = values.get(queueShard);
  const fixtureKeys = [];
  const queueRefs = Array.from({ length: 260 }, (_, i) => ({
    id: "fa000000-0000-4000-8000-" + String(i).padStart(12, "0"),
    createdAt: new Date(Date.UTC(2030, 0, 1) - i * 1000).toISOString(),
  }));
  const eligibleIds = new Set();
  try {
    values.set(queueShard, JSON.stringify([...JSON.parse(originalShard ?? "[]"), ...queueRefs]));
    for (const [i, ref] of queueRefs.entries()) {
      if (i >= 27 && i !== 259) continue;
      const userKey = storagePrefix + "user:" + ref.id;
      const requestKey = storagePrefix + "staff-request:" + ref.id;
      const role = i === 0 ? "admin" : "instructor";
      if (role === "instructor") eligibleIds.add(ref.id);
      fixtureKeys.push(userKey, requestKey);
      values.set(userKey, JSON.stringify({
        ...ref, email: `queue-${i}@example.test`, name: "Queue fixture", role: "student",
      }));
      values.set(requestKey, JSON.stringify({
        role, requestedAt: ref.createdAt, status: "pending",
      }));
    }
    await request("/api/admin/access-requests?offset=-1", { user: "admin", status: 400 });
    await request("/api/admin/access-requests?offset=25", { user: "student", status: 403 });
    const seen = [];
    let position = 0;
    for (let page = 0; position !== null && page < 10; page++) {
      const result = await request(`/api/admin/access-requests?offset=${position}`, { user: "invite-probe" });
      assert.ok(result.requests.length <= 25);
      assert.ok(result.requests.every(item => item.requestedRole === "instructor"));
      assert.equal(result.hasMore, result.nextOffset !== null);
      seen.push(...result.requests.filter(item => eligibleIds.has(item.id)).map(item => item.id));
      position = result.nextOffset;
    }
    assert.equal(position, null);
    assert.equal(seen.length, eligibleIds.size);
    assert.deepEqual(new Set(seen), eligibleIds);
    assert.ok(seen.includes(queueRefs.at(-1).id));
  } finally {
    for (const key of fixtureKeys) values.delete(key);
    if (originalShard === undefined) values.delete(queueShard);
    else values.set(queueShard, originalShard);
  }
  console.log("PASS: staff queue continuation finds older requests without exposing administrator requests to non-primary reviewers.");

  const revoked=await request("/api/admin/users",{
    method:"POST",user:"admin",
    body:{email:"invite-probe@example.test",role:"student"},
  });
  assert.equal(revoked.user.role,"student");
  assert.equal((await request("/api/auth/me",{user:"invite-probe"})).user.role,"student",
    "Revocation must remove authority from existing sessions.");
  await request("/api/admin/overview",{user:"invite-probe",status:403});
  // Even if an old grant reaches storage after the revoke, the fresh
  // account generation rejects it.
  values.set(firstGrantKey,JSON.stringify(firstGrant));
  assert.equal((await request("/api/auth/me",{user:"invite-probe"})).user.role,"student");
  const restored=await request("/api/admin/users",{
    method:"POST",user:"admin",
    body:{email:"invite-probe@example.test",role:"admin"},
  });
  assert.equal(restored.user.role,"admin");
  const newerProfile=JSON.parse(values.get(storagePrefix+"user:"+probeId));
  assert.notEqual(newerProfile.adminGrantNonce,rawPromoted.adminGrantNonce);
  assert.equal((await request("/api/auth/me",{user:"invite-probe"})).user.role,"admin",
    "A subsequent explicit primary-admin approval may issue a fresh grant.");
  await request("/api/question-bank",{user:"admin",status:403});
  await request("/api/agent",{user:"admin",status:403});
  await request("/api/agent",{
    method:"POST",user:"admin",status:403,
    body:{goal:"Analyze my SAT progress",history:[]},
  });
  await request("/api/classrooms",{
    method:"POST",user:"admin",status:403,
    body:{action:"create",name:"Should not create"},
  });
  await request("/api/classrooms",{
    method:"POST",user:"admin",status:403,
    body:{action:"join",code:"INVALID123"},
  });
  await request("/api/auth/activate-instructor",{
    method:"POST",user:"admin",status:403,
    body:{instructorCode:"integration-instructor-invitation"},
  });
  // Only the owner of a question bank can read or change its contents.
  await request("/api/question-bank", {user:"student",status:403});
  const bankCreated = await request("/api/question-bank", {
    method:"POST",user:"teacher",status:201,
    body:{action:"create",exam:"sat",section:"math",category:"Algebra",
      difficulty:"Medium",passage:"",prompt:"If 3x + 2 = 20, what is x?",
      options:["4","5","6","7"],correct:2,
      explanation:"Subtract two and divide by three to find x = 6.",
      tags:["linear equations"],status:"published",rights:"original"}
  });
  await request("/api/question-bank",{
    method:"POST",user:"teacher",status:400,
    body:{action:"create",exam:"act",section:"math",category:"Algebra",
      difficulty:"Medium",passage:"",prompt:"If 3x + 2 = 20, what is x?",
      options:["4","5","6","7"],correct:2,
      explanation:"Subtract two and divide by three to find x = 6.",
      tags:["linear equations"],status:"published",rights:"original"},
  });
  const bankId = bankCreated.question.id;
  assert.equal(bankCreated.question.version,1);
  await request("/api/question-bank",{method:"POST",user:"teacher",status:428,
    body:{action:"archive",id:bankId}});
  await request("/api/question-bank",{method:"POST",user:"teacher",status:409,
    body:{action:"archive",id:bankId,expectedVersion:99}});
  assert.equal((await request("/api/question-bank",{user:"teacher"})).questions.length,1);
  assert.deepEqual((await request("/api/question-bank",{user:"teacher2"})).questions,[]);
  await request("/api/question-bank",{method:"POST",user:"student",status:403,
    body:{action:"archive",id:bankId}});
  const teacherWorkspace = {
    ...student.data,
    name: "Teacher One Private",
    target: 1400,
  };
  const teacher2Workspace = {
    ...student.data,
    name: "Teacher Two Private",
    target: 1550,
  };
  await request("/api/workspace", {
    method: "PUT",
    user: "teacher",
    body: { data: teacherWorkspace, userId: "teacher2" },
  });
  await request("/api/workspace", {
    method: "PUT",
    user: "teacher2",
    body: { data: teacher2Workspace },
  });
  assert.deepEqual(
    (await request("/api/workspace", { user: "teacher" })).data,
    teacherWorkspace,
  );
  assert.deepEqual(
    (await request("/api/workspace", { user: "teacher2" })).data,
    teacher2Workspace,
  );
  const workspace = {
    ...student.data,
    name: "Saved Student",
    target: 1450,
    studyGoalMinutes: 45,
  };
  assert.equal(Object.hasOwn(workspace, "vocabulary"), false,
    "A workspace with no vocabulary activity retains the optional-field format used by existing records.");
  await request("/api/workspace", {
    method: "PUT",
    user: "student",
    body: { data: workspace },
  });
  assert.deepEqual(
    (await request("/api/workspace", { user: "student" })).data,
    workspace,
  );
  // Exercise the actual authenticated /api/agent route through the
  // isolated OpenAI-compatible HTTP provider. Nothing touches live AI services.
  const agentBefore=await request("/api/workspace",{user:"student"});
  await request("/api/agent",{
    method:"POST",status:401,body:{goal:"Analyze my SAT progress"},
  });
  await request("/api/agent",{
    method:"POST",user:"admin",status:403,
    body:{goal:"Analyze my SAT progress"},
  });
  const callsBeforeStaleTab = modelRequests.length;
  for (const method of ["GET", "POST"]) {
    await request("/api/agent", {
      method, user: "student", status: 409,
      expectedAccountId: adminId,
      ...(method === "POST" ? { body: { goal: "Analyze my SAT progress" } } : {}),
    });
  }
  assert.equal(modelRequests.length, callsBeforeStaleTab);
  const studentAgentCallsBefore=modelRequests.length;
  const studentAgent=await request("/api/agent",{
    method:"POST",user:"student",
    body:{
      goal:"Read my saved SAT scores and propose a short practice task",
      userId:"forged-admin-id",
      workspace:{target:1600,name:"Forged learner"},
    },
  });
  assert.deepEqual(studentAgent.steps.map(item=>item.tool),[
    "get_progress_snapshot","inspect_study_plan","get_classroom_commitments","propose_study_plan",
  ]);
  assert.equal(studentAgent.proposedTasks.length,1);
  assert.match(studentAgent.message,/Approve the drafted task/);
  assert.deepEqual(modelRequests.slice(studentAgentCallsBefore)
      .map(item=>item.toolChoice),["required","auto","none"]);
  const studentToolResult=JSON.parse(
    modelRequests[studentAgentCallsBefore+1].progressSnapshot);
  assert.equal(studentToolResult.targetScore,1450,
    "Agent tool reads the signed-in learner's saved target, not forged browser data.");
  const initialCoursework = JSON.parse(modelRequests[studentAgentCallsBefore+1].courseworkSnapshot);
  assert.equal(initialCoursework.available, true);
  assert.deepEqual(initialCoursework.commitments, []);
  assert.ok(!JSON.stringify(modelRequests.slice(studentAgentCallsBefore))
    .includes("Forged learner"));
  assert.deepEqual(await request("/api/workspace",{user:"student"}),agentBefore,
    "The agent's proposed plan must not write tasks or change cloud revision.");
  const teacherAgentCallsBefore=modelRequests.length;
  await request("/api/agent",{
    method:"POST",user:"teacher",body:{goal:"Check my SAT target"},
  });
  const teacherToolResult=JSON.parse(
    modelRequests[teacherAgentCallsBefore+1].progressSnapshot);
  assert.equal(teacherToolResult.targetScore,1400,
    "Separate accounts must expose only their own progress to the model.");
  assert.equal(JSON.parse(modelRequests[teacherAgentCallsBefore+1].courseworkSnapshot).available, false);
  assert.equal((await request("/api/workspace",{user:"teacher"})).data.name,
    "Teacher One Private");

  // Automatic private recovery snapshots: daily, bounded and strictly scoped.
  await request("/api/workspace/backups",{status:401});
  await request("/api/workspace/backups?date=../../other-account",{
    user:"student",status:400,
  });
  const studentBackups=await request("/api/workspace/backups",{user:"student"});
  assert.equal(studentBackups.backups.length,1);
  const backupDate=studentBackups.backups[0].date;
  const snapshot=await request(
    "/api/workspace/backups?date="+backupDate,{user:"student"},
  );
  assert.equal(snapshot.backup.data.name,"Saved Student");
  assert.equal(snapshot.backup.data.target,1450);
  assert.equal(snapshot.backup.data.activeExam,undefined,
    "Longer-term recovery copies must never preserve active exam access.");
  const privateBackupKey="sat-studio:next:v2:workspace-daily-backup:"+
    student.user.id+":"+backupDate;
  assert.ok(expirations.get(privateBackupKey)>Date.now(),
    "Daily private workspace backups must expire automatically.");
  const otherAccountBackup=await request(
    "/api/workspace/backups?date="+backupDate+"&userId="+student.user.id,
    {user:"teacher"},
  );
  assert.equal(otherAccountBackup.backup.data.name,"Teacher One Private",
    "A user ID query cannot access anyone else's recovery snapshots.");
  const versioned = await request("/api/workspace",{user:"student"});
  // Restore is authenticated and revision-scoped, never a cross-account write.
  await request("/api/workspace/backups",{
    method:"POST",user:"guest",status:401,
    body:{date:backupDate,expectedRevision:versioned.revision},
  });
  await request("/api/workspace/backups",{
    method:"POST",user:"admin",status:403,
    body:{date:backupDate,expectedRevision:versioned.revision},
  });
  await request("/api/workspace/backups",{
    method:"POST",user:"student",status:400,
    body:{date:backupDate,expectedRevision:"invalid"},
  });
  await request("/api/workspace/backups",{
    method:"POST",user:"student",status:428,
    body:{date:backupDate,expectedRevision:versioned.revision},
  });
  await request("/api/workspace/backups",{
    method:"POST",user:"student",status:400,
    body:{date:backupDate,expectedRevision:versioned.revision,
      expectedBackupRevision:"not-a-sha256"},
  });
  await request("/api/workspace/backups",{
    method:"POST",user:"student",status:400,
    body:{date:"../../secrets",expectedRevision:versioned.revision,
      expectedBackupRevision:"0".repeat(64)},
  });
  await request("/api/classrooms", {
    method: "POST",
    user: "student",
    status: 403,
    body: { action: "create", name: "Forbidden classroom" },
  });
  assert.equal(typeof versioned.revision,"string");
  const teacherWorkspaceBeforeForeignRestore = await request("/api/workspace", { user: "teacher" });
  await request("/api/workspace/backups", {
    method: "POST", user: "teacher", status: 409,
    body: { date: backupDate, expectedRevision: versioned.revision, expectedBackupRevision: otherAccountBackup.backup.revision },
  });
  assert.deepEqual(await request("/api/workspace", { user: "teacher" }), teacherWorkspaceBeforeForeignRestore);
  // Old browser tabs cannot silently replace confirmed SAT scores without
  // naming the exact cloud revision they edited. This closes a real
  // data-loss bypass in the compatibility endpoint.
  const legacyPayload={data:{...versioned.data,target:1000}};
  const unversioned=await request("/api/workspace",{
    method:"PUT",user:"student",status:428,
    skipWorkspaceRevision:true,body:legacyPayload,
  });
  assert.match(unversioned.error,/outdated|reload/i);
  await request("/api/workspace",{
    method:"PUT",user:"student",status:400,
    skipWorkspaceRevision:true,
    body:{...legacyPayload,expectedRevision:null},
  });
  await request("/api/workspace",{
    method:"PUT",user:"student",status:400,
    body:{...legacyPayload,expectedRevision:"malformed-revision"},
  });
  await request("/api/workspace",{
    method:"PUT",user:"guest",status:401,
    skipWorkspaceRevision:true,body:legacyPayload,
  });
  assert.deepEqual(await request("/api/workspace",{user:"student"}),versioned,
    "Rejected legacy writes must never change confirmed cloud data.");

  const later = {...versioned.data,target:1460};
  const savedVersion = await request("/api/workspace",{method:"PUT",user:"student",
    body:{data:later,expectedRevision:versioned.revision}});
  assert.notEqual(savedVersion.revision,versioned.revision);
  const dailyStillFirst=await request(
    "/api/workspace/backups?date="+backupDate,{user:"student"},
  );
  assert.equal(dailyStillFirst.backup.data.target,1450,
    "Later same-day saves must not erase the first archived checkpoint.");
  // An older daily snapshot can be restored only after explicitly providing
  // the exact current revision. Restore must remain idempotent and preserve
  // the original historical snapshot for later inspection.
  const currentBeforeRestore=await request("/api/workspace",{user:"student"});
  const recoveryRequest = {method:"POST",user:"student",body:{
    date:backupDate,expectedRevision:currentBeforeRestore.revision,
    expectedBackupRevision:snapshot.backup.revision}};
  assert.equal(snapshot.backup.version,1);
  // A checkpoint written before an interrupted CAS must not become an
  // undo option when an ordinary edit later reaches the same content.
  failNextWorkspaceWrite=true;
  await request("/api/workspace/backups",{...recoveryRequest,status:503});
  assert.deepEqual(await request("/api/workspace",{user:"student"}),currentBeforeRestore);
  const match=await request("/api/workspace",{method:"PUT",user:"student",
    body:{data:snapshot.backup.data,expectedRevision:currentBeforeRestore.revision}});
  assert.equal((await request("/api/workspace/backups",{user:"student"})).rollback,undefined);
  await request("/api/workspace/backups",{...recoveryRequest,status:409});
  await request("/api/workspace",{method:"PUT",user:"student",
    body:{data:later,expectedRevision:match.revision}});
  const restoredFromDaily=await request("/api/workspace/backups",{
    method:"POST",user:"student",
    body:{date:backupDate,expectedRevision:currentBeforeRestore.revision,
      expectedBackupRevision:snapshot.backup.revision},
  });
  assert.equal(restoredFromDaily.data.target,1450);
  assert.equal(restoredFromDaily.restoredDate,backupDate);
  assert.equal((await request("/api/workspace",{user:"student"})).data.target,1450);
  await request("/api/workspace/backups",{
    method:"POST",user:"student",status:409,
    body:{date:backupDate,expectedRevision:currentBeforeRestore.revision,
      expectedBackupRevision:snapshot.backup.revision},
  });
  // Return to a later target so the existing multi-device conflict assertions
  // still run against the same state and revisions.
  const afterRestore=await request("/api/workspace",{user:"student"});
  assert.ok(!("restoreNonce" in afterRestore.data));
  assert.notEqual(afterRestore.revision,match.revision);
  assert.ok((await request("/api/workspace/backups",{user:"student"})).rollback);
  const restoredForward=await request("/api/workspace",{
    method:"PUT",user:"student",
    body:{data:later,expectedRevision:afterRestore.revision},
  });
  assert.equal((await request("/api/workspace",{user:"student"})).revision,
    restoredForward.revision);
  // The learner reviewed the first snapshot, but a storage repair replaced
  // that date's record with different, still-integrity-verified progress.
  // Their explicit approval MUST NOT restore the unreviewed replacement.
  const archivedBeforeReplacement=values.get(privateBackupKey);
  assert.ok(archivedBeforeReplacement);
  const archivedRecord=JSON.parse(archivedBeforeReplacement);
  const replacementData={...archivedRecord.data,target:1490};
  // The revision is computed by the actual API after a signed-in workspace
  // save, so this fixture models a valid replacement, not mere corruption.
  const replacementSource=await request("/api/workspace",{
    method:"PUT",user:"student",
    body:{data:replacementData,expectedRevision:restoredForward.revision},
  });
  const afterReplacementWrite=await request("/api/workspace",{user:"student"});
  values.set(privateBackupKey,JSON.stringify({
    ...archivedRecord,data:replacementData,revision:replacementSource.revision.split(".")[1],
  }));
  const stalePreviewRestore=await request("/api/workspace/backups",{
    method:"POST",user:"student",status:412,
    body:{date:backupDate,expectedRevision:afterReplacementWrite.revision,
      expectedBackupRevision:snapshot.backup.revision},
  });
  assert.match(stalePreviewRestore.error,/changed since you previewed/i);
  assert.deepEqual(await request("/api/workspace",{user:"student"}),
    afterReplacementWrite,
    "A changed daily backup may never overwrite newer workspace progress.");
  values.set(privateBackupKey,archivedBeforeReplacement);
  // Restore the previous current workspace used by later sync checks.
  await request("/api/workspace",{
    method:"PUT",user:"student",
    body:{data:later,expectedRevision:afterReplacementWrite.revision},
  });
  // A partial or corrupted private backup must disappear from the
  // recovery index and never be downloaded as valid student progress.
  const originalDailyRecord=values.get(privateBackupKey);
  assert.ok(originalDailyRecord);
  const damagedBackup=JSON.parse(originalDailyRecord);
  values.set(privateBackupKey,JSON.stringify({
    ...damagedBackup,revision:"0".repeat(64),
  }));
  await request("/api/workspace/backups?date="+backupDate,{
    user:"student",status:404,
  });
  const afterCorruptBackup=await request("/api/workspace/backups",{user:"student"});
  assert.ok(!afterCorruptBackup.backups.some(item=>item.date===backupDate));
  values.set(privateBackupKey,originalDailyRecord);
  assert.equal((await request(
    "/api/workspace/backups?date="+backupDate,{user:"student"}
  )).backup.data.target,1450,
    "Restoring the intact snapshot record must restore its availability.");
  // A lost response or repeat tab action must not fail when data is already saved.
  const duplicate = await request("/api/workspace",{method:"PUT",user:"student",
    body:{data:later,expectedRevision:versioned.revision}});
  assert.equal(duplicate.revision,savedVersion.revision);
  await request("/api/workspace",{method:"PUT",user:"student",status:409,
    body:{data:workspace,expectedRevision:versioned.revision}});
  assert.equal((await request("/api/workspace",{user:"student"})).data.target,1460);
  // Two independent sessions for the SAME SAT student simulate two devices.
  // Stale device B must not overwrite new progress saved from device A.
  const secondDevice=await request("/api/auth/login",{
    method:"POST",user:"student-device-2",
    body:{email:"student@example.test",password:"student-test-password"},
  });
  assert.equal(secondDevice.user.id,student.user.id);
  const deviceA=await request("/api/workspace",{user:"student"});
  const deviceB=await request("/api/workspace",{user:"student-device-2"});
  assert.equal(deviceA.revision,deviceB.revision);
  const newerSatProgress={...deviceA.data,target:1490};
  const deviceASaved=await request("/api/workspace",{
    method:"PUT",user:"student",
    body:{data:newerSatProgress,expectedRevision:deviceA.revision},
  });
  assert.notEqual(deviceASaved.revision,deviceA.revision);
  // Device B downloaded an older recovery snapshot. It must not use a
  // stale revision to overwrite device A's more recent SAT scores.
  const obsoleteBackup=await request(
    "/api/workspace/backups?date="+backupDate,
    {user:"student-device-2"},
  );
  assert.equal(obsoleteBackup.backup.data.target,1450);
  const blockedRestore=await request("/api/workspace",{
    method:"PUT",user:"student-device-2",status:409,
    body:{data:obsoleteBackup.backup.data,expectedRevision:deviceB.revision},
  });
  assert.match(blockedRestore.error,/changed|newer|refresh|updated/i);
  assert.deepEqual(await request("/api/workspace",{user:"student"}),
    {data:newerSatProgress,revision:deviceASaved.revision},
    "A stale backup import must preserve the newer cloud record.");
  // A lagging legacy browser MUST be unable to bypass cross-device CAS.
  await request("/api/workspace",{
    method:"PUT",user:"student-device-2",status:428,
    skipWorkspaceRevision:true,
    body:{data:{...deviceB.data,target:1100}},
  });
  assert.deepEqual(
    await request("/api/workspace",{user:"student-device-2"}),
    {data:newerSatProgress,revision:deviceASaved.revision},
    "Unversioned stale tab must not overwrite newer SAT progress.",
  );
  await request("/api/workspace",{
    method:"PUT",user:"student-device-2",status:409,
    body:{data:{...deviceB.data,target:1250},expectedRevision:deviceB.revision},
  });
  const deviceBRefresh=await request("/api/workspace",{user:"student-device-2"});
  assert.equal(deviceBRefresh.data.target,1490);
  assert.equal(deviceBRefresh.revision,deviceASaved.revision);
  // Reconciled device B can resume edits using a fresh revision.
  const deviceBResolved=await request("/api/workspace",{
    method:"PUT",user:"student-device-2",
    body:{data:later,expectedRevision:deviceBRefresh.revision},
  });
  assert.equal((await request("/api/workspace",{user:"student"})).data.target,1460);
  assert.notEqual(deviceBResolved.revision,deviceASaved.revision);
  // Simulate a real failed cloud write. No unconfirmed SAT edit may
  // appear in the database; retrying with the same revision must work.
  const beforeFailure=await request("/api/workspace",{user:"student"});
  const attemptedEdit={...beforeFailure.data,studyGoalMinutes:55};
  failNextWorkspaceWrite=true;
  await request("/api/workspace",{
    method:"PUT",user:"student",status:503,
    body:{data:attemptedEdit,expectedRevision:beforeFailure.revision},
  });
  const afterFailure=await request("/api/workspace",{user:"student-device-2"});
  assert.equal(afterFailure.revision,beforeFailure.revision);
  assert.equal(afterFailure.data.studyGoalMinutes,beforeFailure.data.studyGoalMinutes);
  const confirmedRetry=await request("/api/workspace",{
    method:"PUT",user:"student",
    body:{data:attemptedEdit,expectedRevision:beforeFailure.revision},
  });
  assert.notEqual(confirmedRetry.revision,beforeFailure.revision);
  assert.equal((await request("/api/workspace",{user:"student-device-2"})).data.studyGoalMinutes,55);
  // Leave later integration tests on their original base workspace.
  await request("/api/workspace",{
    method:"PUT",user:"student",
    body:{data:later,expectedRevision:confirmedRetry.revision},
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
  // Parent + center accounts have independent sessions and private workspaces.
  // Neither role receives access merely by knowing a learner/teacher email.
  const parent=await registerAccount("parent",{
    name:"Test Parent",email:"parent@example.test",
    password:"parent-fixture-password",role:"parent",preferredExam:"sat",
  },{ip:"198.51.100.81"});
  const center=await registerAccount("center",{
    name:"Test Learning Center",email:"center@example.test",
    password:"center-fixture-password",role:"center",preferredExam:"sat",
  },{ip:"198.51.100.82"});
  await (await import("./test-center-review.mjs")).approveFixtureCenter(request,"center",center.user.id);
  assert.equal(parent.user.role,"parent");
  assert.equal(center.user.role,"center");
  assert.equal(parent.user.workspaceExperience, undefined);
  for (const actor of [parent.user, center.user]) {
    const accountContext = { user: actor.role, expectedAccountId: actor.id, status: 403 };
    await request(workspaceExperiencePath, accountContext);
    await request(workspaceExperiencePath, {
      ...accountContext,
      method: "PUT",
      body: switchExperience,
    });
  }
  assert.equal((await request("/api/auth/me",{user:"parent"})).user.role,"parent");
  assert.equal((await request("/api/auth/me",{user:"center"})).user.role,"center");
  // Cover every non-admin workspace role against the full admin GET surface.
  for (const user of ["teacher", "parent", "center"]) {
    for (const route of adminGetRoutes)
      await request(route, { user, status: 403 });
  }
  // Capture the target's role and audit history before attempting unauthorized
  // mutations. A 403 alone is insufficient if the handler changed data first.
  const teacherBeforeUnauthorizedMutations = await request(
    "/api/admin/users?email=teacher@example.test", { user: "admin" },
  );
  assert.equal(teacherBeforeUnauthorizedMutations.user.role, "instructor");
  // Mutating admin endpoints must reject every non-admin role before
  // validating payloads or changing account/staff-request state.
  const adminMutationRoutes = [
    ["/api/admin/access-requests", { action: "decline" }],
    ["/api/admin/integrations", {}],
    ["/api/admin/users", { email: "teacher@example.test", role: "student" }],
  ];
  for (const [route, body] of adminMutationRoutes) {
    await request(route, { method: "POST", user: "guest", status: 401, body });
    for (const user of ["student", "teacher", "parent", "center"])
      await request(route, { method: "POST", user, status: 403, body });
  }
  const teacherAfterUnauthorizedMutations = await request(
    "/api/admin/users?email=teacher@example.test", { user: "admin" },
  );
  assert.equal(teacherAfterUnauthorizedMutations.user.role, "instructor",
    "Non-admin role-change attempts must not change the target's role.");
  assert.deepEqual(teacherAfterUnauthorizedMutations.audit,
    teacherBeforeUnauthorizedMutations.audit,
    "Rejected role-change attempts must not append administrative audit entries.");
  const adminCenters=await request("/api/admin/centers?page=0",{user:"admin"});
  assert.ok(adminCenters.users.some(item=>
    item.email==="center@example.test"&&item.role==="center"));
  assert.ok(adminCenters.users.every(item=>item.role==="center"));
  assert.ok(adminCenters.users.every(item=>
    !("passwordHash" in item)&&!("adminAudit" in item)));
  await request("/api/admin/centers?page=0",{user:"center",status:403});
  await request("/api/admin/centers?page=0",{user:"student",status:403});
  await request("/api/admin/centers?page=0",{user:"guest",status:401});
  await request("/api/admin/centers?page=-1",{user:"admin",status:400});
  const adminClassrooms = await request("/api/admin/classrooms?page=0", { user: "admin" });
  const indexedRoom = adminClassrooms.classrooms.find(item => item.id === room.id);
  assert.ok(indexedRoom, "Newly created classrooms must appear in the admin directory.");
  assert.equal(indexedRoom.name, "Integration SAT Classroom");
  assert.equal(indexedRoom.instructorName, "Test Teacher");
  assert.equal(indexedRoom.approvedStudents, 0);
  assert.equal(indexedRoom.pendingEnrollments, 0);
  assert.equal(indexedRoom.activities, 0);
  assert.equal(indexedRoom.submissionCount, 0);
  for (const forbidden of ["code", "members", "pendingMembers", "submissions", "assignments", "files", "attendance"])
    assert.ok(!(forbidden in indexedRoom), "Admin classroom summary must not expose " + forbidden);
  assert.ok(!JSON.stringify(indexedRoom).includes(student.user.id),
    "Admin classroom directory must not expose learner identifiers.");
  await request("/api/admin/classrooms?page=0", { user: "teacher", status: 403 });
  await request("/api/admin/classrooms?page=0", { user: "student", status: 403 });
  await request("/api/admin/classrooms?page=0", { user: "center", status: 403 });
  await request("/api/admin/classrooms?page=0", { user: "guest", status: 401 });
  await request("/api/admin/classrooms?page=-1", { user: "admin", status: 400 });
  const governance = await request("/api/admin/content-governance", { user: "admin" });
  assert.equal(governance.source, "platform-sat-practice-bank");
  assert.deepEqual(governance.inventory.map(m=>m.target),[500,2,1,4,300,30,10,200,5,10]);
  assert.deepEqual(governance.inventory.filter(m=>!m.met),[]);
  assert.ok(governance.summary.totalQuestions > 0);
  assert.ok(governance.summary.sections.readingWriting > 0);
  assert.ok(governance.summary.sections.math > 0);
  assert.equal(typeof governance.summary.integrity.invalidAnswerKeys, "number");
  assert.equal(typeof governance.summary.rights.reviewRequired, "number");
  const governanceJson = JSON.stringify(governance);
  for (const forbidden of ["correct", "explanation", "prompt", "options", "passage"])
    assert.ok(!governanceJson.includes("\""+forbidden+"\""),
      "Governance report must not expose question-level field " + forbidden);
  await request("/api/admin/content-governance", { user: "teacher", status: 403 });
  await request("/api/admin/content-governance", { user: "student", status: 403 });
  await request("/api/admin/content-governance", { user: "center", status: 403 });
  await request("/api/admin/content-governance", { user: "guest", status: 401 });
  const backupStatus = await request("/api/admin/backups", { user: "admin" });
  assert.equal(backupStatus.storage.configured, true);
  assert.equal(backupStatus.storage.reachable, true);
  assert.equal(backupStatus.workspaceRecovery.enabled, true);
  assert.equal(backupStatus.workspaceRecovery.retentionDays, 14);
  assert.equal(backupStatus.workspaceRecovery.storageTtlDays, 15);
  assert.equal(backupStatus.workspaceRecovery.nativeExpiry, true);
  assert.equal(backupStatus.infrastructureRecovery.status, "not-verified");
  assert.ok(!JSON.stringify(backupStatus).includes("workspace-daily-backup:"));
  assert.ok(!JSON.stringify(backupStatus).includes(student.user.id));
  await request("/api/admin/backups", { user: "teacher", status: 403 });
  await request("/api/admin/backups", { user: "student", status: 403 });
  await request("/api/admin/backups", { user: "center", status: 403 });
  await request("/api/admin/backups", { user: "guest", status: 401 });
  const analytics = await request("/api/admin/analytics", { user: "admin" });
  assert.ok(analytics.accounts.indexedTotal > 0);
  assert.ok(analytics.classrooms.indexedTotal > 0);
  for (const role of ["student", "instructor", "parent", "center", "admin"])
    assert.equal(typeof analytics.accounts.byRole[role], "number");
  assert.equal(analytics.activity.status, "event-counts");
  assert.equal(analytics.activity.windowDays, 30);
  assert.ok(analytics.activity.totals.signIns > 0);
  assert.ok(analytics.activity.totals.workspaceSaves > 0);
  assert.equal(analytics.activity.daily.length, 30);
  assert.ok(analytics.activity.daily.every(day =>
    Number.isSafeInteger(day.events["sign-in"]) &&
    Number.isSafeInteger(day.events["workspace-save"]) &&
    Number.isSafeInteger(day.events["practice-grade"])));
  assert.match(analytics.activity.note, /not unique active users/);
  assert.ok(!JSON.stringify(analytics).includes(student.user.id));
  assert.ok(!JSON.stringify(analytics).includes(student.user.email));
  await request("/api/admin/analytics", { user: "teacher", status: 403 });
  await request("/api/admin/analytics", { user: "student", status: 403 });
  await request("/api/admin/analytics", { user: "center", status: 403 });
  await request("/api/admin/analytics", { user: "guest", status: 401 });
  const integrations = await request("/api/admin/integrations", { user: "admin" });
  assert.equal(integrations.services.accountStorage.configured, true);
  assert.equal(integrations.services.accountStorage.reachable, true);
  assert.equal(integrations.services.aiStudyAgent.configured, true);
  assert.deepEqual(integrations.services.aiTutor, {
    configured: true, runtimeAvailability: "not-probed",
  });
  assert.equal(integrations.services.passwordRecoveryEmail.configured, true);
  assert.equal(integrations.services.passwordRecoveryEmail.deliveryStatus, "not-probed");
  assert.equal(integrations.services.passwordRecoveryEmail.mode, "resend");
  assert.equal(integrations.services.passwordRecoveryEmail.canSendTest, true);
  assert.equal(integrations.services.customerSupport.configured, true);
  const integrationsJson = JSON.stringify(integrations);
  for (const secretName of ["RESEND_API_KEY", "UPSTASH_REDIS_REST_TOKEN", "BLOB_READ_WRITE_TOKEN"])
    assert.ok(!integrationsJson.includes(secretName));
  assert.ok(!integrationsJson.includes("integration-fixture-only"));
  assert.ok(!integrationsJson.includes("isolated-fixture-only"));
  assert.ok(!integrationsJson.includes(testInbox));
  await request("/api/admin/integrations", { user: "teacher", status: 403 });
  await request("/api/admin/integrations", { user: "student", status: 403 });
  await request("/api/admin/integrations", { user: "center", status: 403 });
  await request("/api/admin/integrations", { user: "guest", status: 401 });
  const supportPage=await fetch(base+"/help");
  assert.equal(supportPage.status,200);
  assert.ok((await supportPage.text()).includes(`href="mailto:${supportEmail}"`));
  const mailCountBeforeTest=emailMessages.length;
  await request("/api/admin/integrations",{method:"POST",user:"invite-probe",status:403});
  await request("/api/admin/integrations",{method:"POST",user:"admin",status:403,
    requestOrigin:"https://unrelated.example.test"});
  await request("/api/admin/integrations",{method:"POST",user:"admin",status:409,
    expectedAccountId:student.user.id});
  assert.equal(emailMessages.length,mailCountBeforeTest);
  assert.deepEqual(await request("/api/admin/integrations",{method:"POST",user:"admin",
    body:{to:"unrelated@example.test"}}),{accepted:true});
  assert.deepEqual(emailMessages.at(-1).to,[testInbox]);
  rejectDeliveryTest=true;
  await request("/api/admin/integrations",{method:"POST",user:"admin",status:503});
  rejectDeliveryTest=false;
  assert.equal(emailMessages.length,mailCountBeforeTest+1);
  await request("/api/consent-links?kind=parent",{user:"guest",status:401});
  await request("/api/consent-links?kind=parent",{user:"center",status:403});
  await request("/api/consent-links?kind=center",{user:"student",status:403});
  await request("/api/classrooms",{method:"POST",user:"parent",status:403,
    body:{action:"create",name:"Wrong role class",description:"Not allowed"}});
  await request("/api/classrooms",{method:"POST",user:"center",status:403,
    body:{action:"create",name:"Wrong role class",description:"Not allowed"}});
  await request("/api/consent-links",{
    method:"POST",user:"parent",requestOrigin:"https://attacker.example",status:403,
    body:{kind:"parent",action:"request",email:"student@example.test"},
  });
  assert.deepEqual((await request("/api/consent-links?kind=parent",{user:"parent"})).links,[],
    "Cross-origin parent requests must not create consent records.");
  const beforeParentInvite=emailMessages.length;
  const parentInviteResult=await request("/api/consent-links",{
    method:"POST",user:"parent",body:{kind:"parent",action:"request",email:"student@example.test"},
  });
  assert.deepEqual(Object.keys(parentInviteResult),["message"],
    "Consent API responses must not disclose whether an email address has an account.");
  assert.equal(emailMessages.length,beforeParentInvite+1);
  assert.deepEqual(emailMessages.at(-1).to,["student@example.test"]);
  assert.match(emailMessages.at(-1).subject,/parent requested SAT progress access/i);
  assert.match(emailMessages.at(-1).text,/No access is granted until you approve/);
  assert.match(emailMessages.at(-1).text,/Assignment details are shared only if you separately allow them/);
  let parentLinks=await request("/api/consent-links?kind=parent",{user:"parent"});
  assert.equal(parentLinks.links[0].status,"pending");
  assert.equal(parentLinks.links[0].progress,undefined);
  let incoming=await request("/api/consent-links?kind=parent",{user:"student"});
  assert.equal(incoming.links[0].status,"pending");
  assert.equal(incoming.links[0].id,parent.user.id);
  await request("/api/consent-links",{
    method:"POST",user:"parent",status:403,
    body:{kind:"parent",action:"approve",permissions:{scores:true,activity:true,calendar:true,attendance:false,assignments:false},requesterId:parent.user.id},
  });
  await request("/api/consent-links",{
    method:"POST",user:"student",requestOrigin:"https://attacker.example",status:403,
    body:{kind:"parent",action:"approve",permissions:{scores:true,activity:true,calendar:true,attendance:false,assignments:false},requesterId:parent.user.id},
  });
  assert.equal((await request("/api/consent-links?kind=parent",{user:"parent"})).links[0].status,"pending",
    "Cross-origin approval must leave the parent request pending.");
  await request("/api/consent-links",{
    method:"POST",user:"student",
    body:{kind:"parent",action:"approve",permissions:{scores:true,activity:true,calendar:true,attendance:false,assignments:false},requesterId:parent.user.id},
  });
  parentLinks=await request("/api/consent-links?kind=parent",{user:"parent"});
  assert.equal(parentLinks.links[0].status,"approved");
  assert.ok(parentLinks.links[0].progress);
  assert.equal(parentLinks.links[0].progress.target,
    (await request("/api/workspace",{user:"student"})).data.target);
  assert.ok(!("practices" in parentLinks.links[0].progress),
    "Parent receives summaries only; no individual answer records.");
  const toggleShare = (scope,enabled,user="student",status=200)=>request("/api/consent-links",{
    method:"POST",user,status,body:{kind:"parent",action:"sharing",scope,enabled,requesterId:parent.user.id},
  });
  await toggleShare("scores",true,"parent",403);
  await toggleShare("unknown",true,"student",400);
  for(const scope of ["scores","activity","calendar"]) await toggleShare(scope,false);
  const parentView=async()=> (await request("/api/consent-links?kind=parent",{user:"parent"})).links[0];
  for (const [scope,field] of [["scores","target"],["activity","practiceSessions"],["calendar","calendar"],["assignments"],["attendance"]]) {
    await toggleShare(scope,true);
    const item=await parentView();
    assert.equal(item.assignments!==undefined,scope==="assignments");
    assert.equal(item.attendance!==undefined,scope==="attendance");
    assert.equal(item.progress.practiceWeek!==undefined,scope==="activity");
    for (const key of ["target","practiceSessions","calendar"]) assert.equal(key in item.progress,key===field);
    await toggleShare(scope,false);
    assert.deepEqual((await parentView()).progress,{});
  }
  const sharedParentReport = {
    user: "parent", expectedAccountId: parent.user.id, method: "POST",
    body: { studentId: student.user.id },
  };
  const familyAssist=(status=200)=>request("/api/assistant",{...sharedParentReport,status,
    body:{kind:"family",subject:student.user.id,confirmed:true,requestId:crypto.randomUUID()}});
  await familyAssist(403);
  await request("/api/account/report",{...sharedParentReport,status:403});
  await toggleShare("activity",true);
  assert.match((await familyAssist()).draft,/Review/);
  assert.doesNotMatch((await request("/api/account/report",sharedParentReport)).csv,/score|accuracy/i);
  await toggleShare("scores",true);
  const { csv: familyReport } = await request("/api/account/report", sharedParentReport);
  assert.match(familyReport, /Practice sessions/);
  assert.doesNotMatch(familyReport, /test@example|passwordHash|correct answer/i);
  await request("/api/consent-links",{
    method:"POST",user:"student",requestOrigin:"https://attacker.example",status:403,
    body:{kind:"parent",action:"revoke",requesterId:parent.user.id},
  });
  assert.equal((await request("/api/consent-links?kind=parent",{user:"parent"})).links[0].status,"approved",
    "Cross-origin revocation must not change an approved parent link.");
  await request("/api/consent-links",{
    method:"POST",user:"student",
    body:{kind:"parent",action:"revoke",requesterId:parent.user.id},
  });
  parentLinks=await request("/api/consent-links?kind=parent",{user:"parent"});
  assert.equal(parentLinks.links[0].status,"revoked");
  assert.equal(parentLinks.links[0].progress,undefined);
  await familyAssist(403);
  await request("/api/account/report", { ...sharedParentReport, status: 403 });
  const teacherAssist={user:"teacher",expectedAccountId:teacherRegistration.user.id,method:"POST"};
  await request("/api/assistant",{...teacherAssist,status:403,body:{kind:"family",subject:student.user.id,confirmed:true,requestId:crypto.randomUUID()}});
  for(const kind of ["lesson","quiz","rubric","feedback","intervention"])
    assert.match((await request("/api/assistant",{...teacherAssist,body:{kind,topic:"Triangles",confirmed:true,requestId:crypto.randomUUID()}})).draft,/Review/);
  const facility={user:"center",expectedAccountId:center.user.id,method:"POST"};
  const adminDraft={user:"admin",method:"POST",expectedAccountId:adminId,body:{kind:"quality",confirmed:true,requestId:crypto.randomUUID()}};
  const priorDrafts=(await request("/api/admin/analytics",{user:"admin"})).providerUsage.services.drafts;
  assert.ok(priorDrafts.responses>0);
  assert.match((await request("/api/assistant",adminDraft)).draft,/Review/);
  await request("/api/assistant",{...adminDraft,status:409});
  await request("/api/assistant",{...adminDraft,user:"teacher",expectedAccountId:teacherAssist.expectedAccountId,status:403});
  const totals=(await request("/api/admin/analytics",{user:"admin"})).providerUsage;
  const pricedDrafts=totals.services.drafts;
  assert.equal(pricedDrafts.responses,priorDrafts.responses+1);
  assert.equal(pricedDrafts.priced,pricedDrafts.responses);
  assert.equal(pricedDrafts.input,pricedDrafts.responses*100);
  assert.equal(pricedDrafts.cached,pricedDrafts.responses*40);
  assert.ok(Math.abs(pricedDrafts.estimatedUsd-pricedDrafts.responses*0.00026)<1e-12);
  assert.doesNotMatch(JSON.stringify(totals),/sat-fixture|example.test|Review the supplied facts/);
  console.log("PASS: provider reports exclude identities and text, price cached inputs separately and ignore duplicate generations.");
  const roomSeed={action:"add",id:crypto.randomUUID(),name:"Local venue",location:"Campus",capacity:24,accessible:true,equipment:"Board"};
  await request("/api/center/rooms",{...teacherAssist,status:403,body:roomSeed});
  await request("/api/center/rooms",{...facility,body:roomSeed});
  const meeting={action:"reserve",roomId:roomSeed.id,start:Date.now()+3600000,end:Date.now()+5400000,seats:22};
  await Promise.all([1,2].map(()=>request("/api/center/rooms",{...facility,body:{...meeting,id:crypto.randomUUID()},status:[200,409]})));
  assert.equal((await request("/api/center/rooms",{user:"center",expectedAccountId:center.user.id})).bookings.length,1);
  assert.match((await request("/api/assistant",{...facility,body:{kind:"rooms",confirmed:true,requestId:crypto.randomUUID()}})).draft,/Review/);

  await request("/api/consent-links",{
    method:"POST",user:"center",requestOrigin:"https://attacker.example",status:403,
    body:{kind:"center",action:"request",email:"teacher@example.test"},
  });
  assert.deepEqual((await request("/api/consent-links?kind=center",{user:"center"})).links,[],
    "Cross-origin center invitations must not create consent records.");
  const beforeCenterInvite=emailMessages.length;
  const centerInviteResult=await request("/api/consent-links",{
    method:"POST",user:"center",body:{kind:"center",action:"request",email:"teacher@example.test"},
  });
  assert.deepEqual(Object.keys(centerInviteResult),["message"]);
  assert.equal(emailMessages.length,beforeCenterInvite+1);
  assert.deepEqual(emailMessages.at(-1).to,["teacher@example.test"]);
  assert.match(emailMessages.at(-1).subject,/learning center wants to connect/i);
  assert.match(emailMessages.at(-1).text,/No access is granted until you approve/);
  assert.match(emailMessages.at(-1).text,/Connecting shares no classroom data/);
  let centerLinks=await request("/api/consent-links?kind=center",{user:"center"});
  assert.equal(centerLinks.links[0].status,"pending");
  assert.equal(centerLinks.links[0].classrooms,undefined);
  // Advance only this invitation's reminder clock in the isolated store.
  const centerTarget = centerLinks.links[0].id;
  const reminder = { method:"POST", user:"center", body:{kind:"center",action:"resend",targetId:centerTarget} };
  await request("/api/consent-links", { ...reminder, status:429 });
  const inviteKey = storagePrefix + "consent-links:v1:center:" + centerTarget;
  const invitations = JSON.parse(values.get(inviteKey));
  invitations.find(item => item.actorId === center.user.id).lastEmailAttemptAt = new Date(Date.now()-61000).toISOString();
  values.set(inviteKey, JSON.stringify(invitations));
  assert.equal((await request("/api/consent-links", reminder)).emailSent, true);
  assert.match(emailMessages.at(-1).text, /Connecting shares no classroom data/);
  const reminded = (await request("/api/consent-links?kind=center",{user:"center"})).links[0];
  assert.equal(reminded.status, "pending");
  assert.equal(reminded.classrooms, undefined);
  await request("/api/consent-links",{
    method:"POST",user:"center",status:403,
    body:{kind:"center",action:"approve",requesterId:center.user.id},
  });
  await request("/api/consent-links",{
    method:"POST",user:"teacher",requestOrigin:"https://attacker.example",status:403,
    body:{kind:"center",action:"approve",requesterId:center.user.id},
  });
  assert.equal((await request("/api/consent-links?kind=center",{user:"center"})).links[0].status,"pending",
    "Cross-origin instructor approval must leave the center request pending.");
  await request("/api/consent-links",{
    method:"POST",user:"teacher",
    body:{kind:"center",action:"approve",requesterId:center.user.id},
  });
  centerLinks=await request("/api/consent-links?kind=center",{user:"center"});
  assert.equal(centerLinks.links[0].status,"approved");
  assert.deepEqual(centerLinks.links[0].classrooms, [],
    "Approving an instructor connection alone must not reveal a personal classroom.");
  assert.ok(!JSON.stringify(centerLinks).includes(room.id));
  const sharedCenterReport = {
    user: "center", expectedAccountId: center.user.id, method: "POST", body: {},
  };
  await request("/api/account/report", { ...sharedCenterReport, status: 403 });
  await request("/api/consent-links", { ...reminder, status:409 });
  await request("/api/consent-links",{
    method:"POST",user:"teacher",requestOrigin:"https://attacker.example",status:403,
    body:{kind:"center",action:"revoke",requesterId:center.user.id},
  });
  assert.equal((await request("/api/consent-links?kind=center",{user:"center"})).links[0].status,"approved",
    "Cross-origin instructor revocation must not change an approved center link.");
  await request("/api/consent-links",{
    method:"POST",user:"teacher",
    body:{kind:"center",action:"revoke",requesterId:center.user.id},
  });
  centerLinks=await request("/api/consent-links?kind=center",{user:"center"});
  assert.equal(centerLinks.links[0].status,"revoked");
  assert.equal(centerLinks.links[0].classrooms,undefined);
  await request("/api/account/report", { ...sharedCenterReport, status: 403 });
  console.log("PASS: instructor invitation, reminder, approval and revocation leave personal classes private and block exports.");

  // Distinct learners can join simultaneously without losing pending enrollment.
  await Promise.all(["student", "pending-student"].map(user =>
    request("/api/classrooms", {
      method: "POST",
      user,
      body: { action: "join", code: room.code },
    }),
  ));
  const pendingList = await request("/api/classrooms", { user: "student" });
  assert.equal(pendingList.classrooms[0].status, "pending");
  const studentInstructorGroup = pendingList.classrooms[0].instructorGroup;
  assert.match(studentInstructorGroup, /^[0-9a-f]{64}$/);
  assert.ok(!("teacherId" in pendingList.classrooms[0]), "Student summaries must keep instructor account IDs private.");
  const secondLearnerRooms = await request("/api/classrooms", { user: "pending-student" });
  assert.notEqual(secondLearnerRooms.classrooms[0].instructorGroup, studentInstructorGroup,
    "Instructor group identifiers must be scoped to the viewer.");

  const pendingStudentTodos=await request("/api/dashboard/student-todos",{user:"student"});
  assert.equal(pendingStudentTodos.pendingEnrollmentCount,1);
  assert.equal(pendingStudentTodos.enrolledCount,0);
  await request("/api/dashboard/student-todos",{user:"teacher",status:403});
  await request("/api/dashboard/student-todos",{user:"admin",status:403});
  const ownerClassrooms = await request("/api/classrooms", { user: "teacher" });
  assert.equal(ownerClassrooms.classrooms[0].pendingRequests, 2);
  const emptyTeacherReviews=await request("/api/dashboard/instructor-review",{user:"teacher"});
  assert.equal(emptyTeacherReviews.awaitingFeedback,0);
  assert.equal(emptyTeacherReviews.rooms.length,1);
  await request("/api/dashboard/instructor-review",{user:"student",status:403});
  await request("/api/dashboard/instructor-review",{user:"admin",status:403});
  await request("/api/dashboard/instructor-review",{user:"guest",status:401});
  assert.equal(pendingList.classrooms[0].pendingRequests,0);
  await request(`/api/classrooms/${room.id}`, { user: "student", status: 403 });
  // Parent, center, and admin roles cannot bypass classroom membership through a direct room URL.
  await request(`/api/classrooms/${room.id}`, { user: "parent", status: 403 });
  await request(`/api/classrooms/${room.id}`, { user: "center", status: 403 });
  await request(`/api/classrooms/${room.id}`, { user: "admin", status: 403 });
  const parentClassrooms = await request("/api/classrooms", { user: "parent" });
  const centerClassrooms = await request("/api/classrooms", { user: "center" });
  assert.deepEqual(parentClassrooms.classrooms, [], "Parents must not receive classroom records from the instructor classroom index.");
  assert.deepEqual(centerClassrooms.classrooms, [], "Centers must not receive classroom records from the instructor classroom index.");
  await request(`/api/classrooms/${room.id}`, {
    user: "teacher2",
    status: 403,
  });
  await request(`/api/classrooms/${room.id}/members`, {
    method: "POST",
    user: "teacher2",
    status: 403,
    body: { studentId: student.user.id, action: "approve" },
  });
  const ownerDetail = (
    await request(`/api/classrooms/${room.id}`, { user: "teacher" })
  ).room;
  assert.equal(ownerDetail.pendingMembers.length, 2);
  assert.equal(new Set(ownerDetail.pendingMembers.map(m => m.id)).size, 2);
  assert.ok(ownerDetail.pendingMembers.some(m => m.id === student.user.id));
  await request(`/api/classrooms/${room.id}/members`, {
    method: "POST",
    user: "teacher",
    body: { studentId: student.user.id, action: "approve" },
  });
  const approvedRooms = await request("/api/classrooms", { user: "student" });
  assert.equal(approvedRooms.classrooms[0].status, "approved");
  assert.equal(approvedRooms.classrooms[0].instructorGroup, studentInstructorGroup);
  await request("/api/classrooms", {
    method: "POST",
    user: "pending-student",
    body: { action: "join", code: room.code },
  });
  const approvedStudentRoom = (await request(`/api/classrooms/${room.id}`, { user: "student" })).room;
  assert.equal(approvedStudentRoom.code, null, "Students must not receive classroom join codes.");
  assert.deepEqual(approvedStudentRoom.members, [], "Students must not receive the full classroom roster.");
  assert.deepEqual(approvedStudentRoom.pendingMembers, [], "Students must not receive pending enrollment identities.");
  assert.ok(approvedStudentRoom.assignments.every(item => !("correct" in item) && !("explanation" in item)),
    "Classroom assignment listings must not disclose answer keys or explanations.");
  // Private one-to-one messaging: membership, role isolation, persistence,
  // unread/read state, and protection against cross-student thread access.
  const messagesUrl = `/api/classrooms/${room.id}/messages`;
  await request(messagesUrl,{user:"guest",status:401});
  await request(messagesUrl,{user:"admin",status:403});
  await request(messagesUrl,{user:"teacher2",status:403});
  await request(messagesUrl,{user:"pending-student",status:403});
  const emptyStudentThread=await request(messagesUrl,{user:"student"});
  assert.deepEqual(emptyStudentThread.thread.messages,[]);
  const teacherWelcome=await request(messagesUrl,{
    method:"POST",user:"teacher",status:201,
    body:{studentId:student.user.id,body:"Welcome to our private SAT classroom conversation."},
  });
  assert.equal(teacherWelcome.message.body,
    "Welcome to our private SAT classroom conversation.");
  const unreadPreview=await request(messagesUrl+"?preview=1",{user:"student"});
  assert.equal(unreadPreview.unreadCount,1,
    "A student must see an unread instructor message in the preview.");
  assert.equal((await request(messagesUrl+"?preview=1",{user:"student"})).unreadCount,1,
    "Previewing must not silently mark a message as read.");
  const passiveThread = await request(messagesUrl, { user: "student", verifyRequest: false });
  assert.equal(passiveThread.unreadCount, 1, "A passive thread read leaves unread state unchanged.");
  const staleStudentContext = { user: "student", expectedAccountId: verifiedPending.user.id, status: 409 };
  await request(messagesUrl, staleStudentContext);
  await request(messagesUrl, { ...staleStudentContext, method: "POST", body: { body: "Stale message draft." } });
  await request(`/api/classrooms/${room.id}/attempt`, {
    ...staleStudentContext, method: "POST", body: { action: "start" },
  });
  assert.equal((await request(messagesUrl+"?preview=1", { user: "student" })).unreadCount, 1);
  const studentThread=await request(messagesUrl,studentContext);
  assert.equal(studentThread.thread.messages.length,1);
  assert.equal(studentThread.unreadCount,0,
    "Opening a conversation marks incoming messages as read.");
  const studentReply=await request(messagesUrl,{
    method:"POST",user:"student",status:201,
    body:{body:"Thank you. I will start with the practice plan."},
  });
  assert.equal(studentReply.message.senderId,student.user.id);
  const instructorInbox=await request(messagesUrl,{user:"teacher"});
  assert.equal(instructorInbox.conversations.length,1);
  assert.equal(instructorInbox.conversations[0].studentId,student.user.id);
  assert.equal(instructorInbox.conversations[0].unreadCount,1,
    "Instructor inbox must count a new student reply.");
  const instructorThread=await request(messagesUrl+`?studentId=${student.user.id}`,{user:"teacher"});
  assert.equal(instructorThread.thread.messages.length,2,
    "Conversation history must persist across authenticated requests.");
  assert.equal(instructorThread.unreadCount,0);
  await request(messagesUrl+`?studentId=${student.user.id}`,{user:"teacher2",status:403});
  await request(messagesUrl,{
    method:"POST",user:"student",status:201,
    body:{studentId:"00000000-0000-4000-8000-000000000099",body:"This stays in my own thread."},
  });
  assert.equal((await request(messagesUrl,{user:"student"})).thread.messages.length,3,
    "A student-supplied studentId must never switch the message destination.");
  await request(messagesUrl,{
    method:"POST",user:"teacher",status:403,
    body:{studentId:"00000000-0000-4000-8000-000000000099",body:"Unauthorized target."},
  });
  await request(messagesUrl,{
    method:"POST",user:"student",status:400,body:{body:"   "},
  });
  await request(messagesUrl,{
    method:"POST",user:"student",status:400,body:{body:"x".repeat(2001)},
  });
  // Instructor announcement updates: pending students and other instructors are excluded.
  const announcementsUrl = `/api/classrooms/${room.id}/announcements`;
  await request(announcementsUrl, {
    method: "POST", user: "student", status: 403,
    body: {action:"publish",title:"Fake teacher message",body:"Not permitted"},
  });
  await request(announcementsUrl, {
    method: "POST", user: "teacher2", status: 403,
    body: {action:"publish",title:"Other teacher",body:"Not permitted"},
  });
  await request(announcementsUrl, {
    method: "POST", user: "teacher", status: 400,
    body: {action:"publish",title:"x",body:"Too short"},
  });
  // Concurrent announcements must not overwrite each other or classroom members.
  const published = await Promise.all(["Reading check-in","Math check-in"].map(title =>
    request(announcementsUrl, {method:"POST",user:"teacher",
      body:{action:"publish",title,body:"Please review the study guide before next class."}})
  ));
  assert.equal(new Set(published.map(x => x.announcement.id)).size,2);
  const studentAnnouncements = (await request(`/api/classrooms/${room.id}`,{user:"student"})).room;
  assert.equal(studentAnnouncements.announcements.length,2);
  assert.equal(studentAnnouncements.members.length,0);
  assert.equal((await request(`/api/classrooms/${room.id}`,{user:"teacher"})).room.members.length,1);
  await request(`/api/classrooms/${room.id}`,{user:"pending-student",status:403});
  const itemId = published[0].announcement.id;
  await request(announcementsUrl,{method:"POST",user:"student",status:403,
    body:{action:"delete",id:itemId}});
  await request(announcementsUrl,{method:"POST",user:"teacher2",status:403,
    body:{action:"pin",id:itemId,pinned:true}});
  await request(announcementsUrl,{method:"POST",user:"teacher",
    body:{action:"pin",id:itemId,pinned:true}});
  assert.equal((await request(`/api/classrooms/${room.id}`,{user:"student"})).room.announcements[0].id,itemId);
  await request(announcementsUrl,{method:"POST",user:"teacher",
    body:{action:"delete",id:itemId}});
  assert.equal((await request(`/api/classrooms/${room.id}`,{user:"student"})).room.announcements.length,1);

  // Shared calendar: approved members can read, only the owning instructor can edit.
  const eventsUrl = `/api/classrooms/${room.id}/events`;
  const eventBody = {
    action:"create",title:"SAT skills session",kind:"lesson",
    description:"Bring your notes.",startsAt:"2026-11-05T15:00:00.000Z",
    endsAt:"2026-11-05T16:00:00.000Z"
  };
  await request(eventsUrl,{method:"POST",status:401,body:eventBody});
  await request(eventsUrl,{method:"POST",user:"student",status:403,body:eventBody});
  await request(eventsUrl,{method:"POST",user:"pending-student",status:403,body:eventBody});
  await request(eventsUrl,{method:"POST",user:"teacher2",status:403,body:eventBody});
  await request(eventsUrl,{method:"POST",user:"teacher",status:400,
    body:{...eventBody,startsAt:"not-a-date"}});
  const publishedEvents = await Promise.all(["Grammar workshop","Math workshop"].map(title =>
    request(eventsUrl,{method:"POST",user:"teacher",body:{...eventBody,title}})
  ));
  assert.equal(new Set(publishedEvents.map(result=>result.event.id)).size,2);
  const studentSchedule=(await request(`/api/classrooms/${room.id}`,{user:"student"})).room;
  assert.equal(studentSchedule.events.length,2);
  assert.ok(studentSchedule.events.every(item=>!item.studentId));
  await request(`/api/classrooms/${room.id}`,{user:"pending-student",status:403});
  const scheduledId=publishedEvents[0].event.id;
  await request(eventsUrl,{method:"POST",user:"student",status:403,
    body:{action:"delete",id:scheduledId}});
  await request(eventsUrl,{method:"POST",user:"teacher2",status:403,
    body:{...eventBody,action:"update",id:scheduledId,title:"Unauthorized"}});
  await request(eventsUrl,{method:"POST",user:"teacher",
    body:{...eventBody,action:"update",id:scheduledId,title:"Updated workshop"}});
  assert.ok((await request(`/api/classrooms/${room.id}`,{user:"student"})).room.events
    .some(item=>item.id===scheduledId&&item.title==="Updated workshop"));
  await request(eventsUrl,{method:"POST",user:"teacher",
    body:{action:"delete",id:scheduledId}});
  assert.equal((await request(`/api/classrooms/${room.id}`,{user:"student"})).room.events.length,1);

  // Instructor-only attendance is visible only to that student (no peer records).
  const attendanceUrl = `/api/classrooms/${room.id}/attendance`;
  const attendanceBody = {
    studentId:student.user.id, date:"2026-10-28", status:"present",note:""
  };
  await request(attendanceUrl,{method:"POST",status:401,body:attendanceBody});
  await request(attendanceUrl,{method:"POST",user:"student",status:403,body:attendanceBody});
  await request(attendanceUrl,{method:"POST",user:"pending-student",status:403,body:attendanceBody});
  await request(attendanceUrl,{method:"POST",user:"teacher2",status:403,body:attendanceBody});
  await request(attendanceUrl,{method:"POST",user:"teacher",status:400,
    body:{...attendanceBody,date:"2026-02-30"}});
  await request(attendanceUrl,{method:"POST",user:"teacher",status:403,
    body:{...attendanceBody,studentId:"aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa"}});
  // Updates for distinct dates race without overwriting each other.
  await Promise.all(["2026-10-27","2026-10-28"].map(date=>
    request(attendanceUrl,{method:"POST",user:"teacher",body:{...attendanceBody,date}})
  ));
  const attendanceForStudent=(await request(`/api/classrooms/${room.id}`,{user:"student"})).room;
  assert.equal(attendanceForStudent.attendance.length,2);
  assert.ok(attendanceForStudent.attendance.every(mark=>mark.studentId===student.user.id));
  const attendanceForTeacher=(await request(`/api/classrooms/${room.id}`,{user:"teacher"})).room;
  assert.equal(attendanceForTeacher.attendance.length,2);
  await request(`/api/classrooms/${room.id}`,{user:"pending-student",status:403});
  await request(attendanceUrl,{method:"POST",user:"teacher",
    body:{...attendanceBody,date:"2026-10-28",reason:"Arrived after check-in",status:"late"}});
  assert.equal((await request(`/api/classrooms/${room.id}`,{user:"student"})).room.attendance
    .find(mark=>mark.date==="2026-10-28").status,"late");
  await request(attendanceUrl,{method:"POST",user:"teacher",
    body:{...attendanceBody,date:"2026-10-28",reason:"Wrong date selected",status:"clear"}});
  const clearedAttendance=(await request(`/api/classrooms/${room.id}`,{user:"student"})).room.attendance;
  assert.equal(clearedAttendance.length,1);
  assert.equal(clearedAttendance[0].date,"2026-10-27");

  const fileContents = "Algebra notes: review linear equations.";
  const form = new FormData();
  form.append(
    "file",
    new Blob([fileContents], { type: "text/plain" }),
    "lesson-notes.txt",
  );
  const upload = await (
    await fileRequest(`/api/classrooms/${room.id}/files`, {
      method: "POST",
      user: "teacher",
      body: form,
      status: 201,
    })
  ).json();
  const fileUrl = `/api/classrooms/${room.id}/files/${upload.file.id}`;
  await fileRequest(fileUrl, { status: 401 });
  await fileRequest(fileUrl, { user: "pending-student", status: 403 });
  await fileRequest(fileUrl, { user: "teacher2", status: 403 });
  await fileRequest(fileUrl, {
    method: "DELETE",
    user: "student",
    status: 403,
  });
  await fileRequest(fileUrl, {
    method: "DELETE",
    user: "teacher2",
    status: 403,
  });
  const download = await fileRequest(fileUrl, { user: "student" });
  assert.equal(await download.text(), fileContents);
  assert.match(download.headers.get("content-disposition"), /^attachment/);
  assert.equal(download.headers.get("x-content-type-options"), "nosniff");
  const unauthorizedUpload = new FormData();
  unauthorizedUpload.append(
    "file",
    new Blob(["private"], { type: "text/plain" }),
    "no.txt",
  );
  await fileRequest(`/api/classrooms/${room.id}/files`, {
    method: "POST",
    user: "teacher2",
    body: unauthorizedUpload,
    status: 403,
  });
  const badForm = new FormData();
  badForm.append(
    "file",
    new Blob(["<script>bad</script>"], { type: "text/html" }),
    "no.html",
  );
  await fileRequest(`/api/classrooms/${room.id}/files`, {
    method: "POST",
    user: "teacher",
    body: badForm,
    status: 400,
  });
  const tooBig = new FormData();
  tooBig.append(
    "file",
    new Blob([new Uint8Array(1024 * 1024 + 1)], { type: "application/pdf" }),
    "oversize.pdf",
  );
  await fileRequest(`/api/classrooms/${room.id}/files`, {
    method: "POST",
    user: "teacher",
    body: tooBig,
    status: 400,
  });
  await request(`/api/classrooms/${room.id}/assignments`, {
    method: "POST",
    user: "teacher2",
    status: 403,
    body: { title: "Not my room" },
  });
  await request(`/api/classrooms/${room.id}/assignments`, {
    method:"POST",user:"teacher",status:400,
    body:{
      title:"Insufficient hard Reading and Writing questions",description:"Invalid quiz",
      kind:"quiz",section:"rw",difficulty:"hard",count:40,
      durationMinutes:25,materialsDeclaration:"original",
      customQuestions:[],
    },
  });
  // Published quizzes must not silently mix Reading and Math sections
  // or use bank questions from the wrong difficulty tier.
  const mismatch={
    title:"Wrong section saved question",description:"Validation probe",
    kind:"quiz",section:"rw",difficulty:"all",count:2,durationMinutes:25,
    materialsDeclaration:"original",customQuestions:[],bankQuestionIds:[bankId],
  };
  await request(`/api/classrooms/${room.id}/assignments`,{
    method:"POST",user:"teacher",status:400,body:mismatch,
  });
  await request(`/api/classrooms/${room.id}/assignments`,{
    method:"POST",user:"teacher",status:400,
    body:{...mismatch,section:"math",difficulty:"easy"},
  });
  const originalCustom={
    prompt:"If 3x + 2 = 20, what is x?",
    options:["4","4","6","7"],
    explanation:"Subtract two, then divide by three.",
    correct:2,section:"math",category:"Algebra",
  };
  const invalidCustom={
    title:"Teacher custom question validation",kind:"quiz",section:"math",
    difficulty:"all",count:1,durationMinutes:25,materialsDeclaration:"original",
    bankQuestionIds:[],customQuestions:[originalCustom],
  };
  await request(`/api/classrooms/${room.id}/assignments`,{
    method:"POST",user:"teacher",status:400,body:invalidCustom,
  });
  await request(`/api/classrooms/${room.id}/assignments`,{
    method:"POST",user:"teacher",status:400,
    body:{...invalidCustom,section:"rw",customQuestions:[{
      ...originalCustom,options:["4","5","6","7"],
    }]},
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
      bankQuestionIds:[bankId],
    },
  });
  const detail = (
    await request(`/api/classrooms/${room.id}`, { user: "student" })
  ).room;
  assert.equal(detail.code, null);
  assert.deepEqual(detail.members, []);
  assert.equal(detail.assignments.length, 1);
  const assignedTodos=await request("/api/dashboard/student-todos",{user:"student"});
  assert.equal(assignedTodos.openCount,1);
  assert.equal(assignedTodos.enrolledCount,1);
  assert.equal(assignedTodos.todos[0].title,"Original practice quiz");
  assert.equal(assignedTodos.todos[0].roomId,room.id);
  assert.ok(!("questions" in assignedTodos.todos[0]));
  assert.ok(!("correct" in assignedTodos.todos[0]));
  const waitingTodos=await request("/api/dashboard/student-todos",{user:"pending-student"});
  assert.equal(waitingTodos.openCount,0);
  assert.equal(waitingTodos.pendingEnrollmentCount,1);
  // Private reports must not leak student results to other classroom members.
  const reportUrl = `/api/classrooms/${room.id}/report`;
  await fileRequest(reportUrl,{status:401});
  await fileRequest(reportUrl,{user:"student",status:403});
  await fileRequest(reportUrl,{user:"teacher2",status:403});
  await fileRequest(reportUrl,{user:"pending-student",status:403});
  await fileRequest(reportUrl+"?status=bogus",{user:"teacher",status:400});
  await fileRequest(reportUrl+"?feedbackStatus=wrong",{user:"teacher",status:400});
  await fileRequest(reportUrl+"?feedbackStatus=missing",{user:"student",status:403});
  const initialReport = await fileRequest(reportUrl,{user:"teacher"});
  assert.match(initialReport.headers.get("content-type")??" ",/text\/csv/);
  assert.match(initialReport.headers.get("cache-control")??" ",/no-store/);
  assert.match(await initialReport.text(),/Test Student/);
  const pendingReport = await fileRequest(reportUrl+"?status=pending",{user:"teacher"});
  assert.match(await pendingReport.text(),/pending/);
  const assignment = detail.assignments[0];
  assert.deepEqual(assignment.questions, []);
  const attempt = await request(`/api/classrooms/${room.id}/attempt`, {
    method: "POST",
    user: "student",
    body: { action: "start", assignmentId: assignment.id },
  });
  assert.equal(attempt.questions.length, 3);
  assert.ok(attempt.questions.some(q=>q.id==="teacher-"+bankId+"-v1"));
  assert.deepEqual(attempt.answers,{});
  const firstId=attempt.questions[0].id;
  const secondId=attempt.questions[1].id;
  const studentSave=(questionId,answer,user="student",status=200)=>
    request(`/api/classrooms/${room.id}/attempt`,{
      method:"POST",user,status,
      body:{action:"save",assignmentId:assignment.id,questionId,answer},
    });
  // No instructor, unrelated instructor, or pending learner may view or
  // modify an approved student's private attempt draft.
  await studentSave(firstId,0,"teacher",403);
  await studentSave(firstId,0,"teacher2",403);
  await studentSave(firstId,0,"pending-student",403);
  await studentSave("unassigned-id",0,"student",400);
  await studentSave(firstId,9,"student",400);
  const concurrentSaved=await Promise.all([
    studentSave(firstId,1),
    studentSave(secondId,2),
  ]);
  assert.equal(concurrentSaved.length,2);
  const resumedDraft=await request(`/api/classrooms/${room.id}/attempt`,{
    method:"POST",user:"student",
    body:{action:"start",assignmentId:assignment.id},
  });
  assert.equal(resumedDraft.startedAt,attempt.startedAt,
    "Reopening a timed SAT quiz must not restart its clock.");
  const privateDraftKey=`sat-studio:next:v2:academy-draft:${room.id}:${assignment.id}:${student.user.id}`;
  assert.ok(expirations.get(privateDraftKey)>Date.now(),
    "Abandoned private quiz drafts must expire automatically.");
  assert.equal(resumedDraft.answers[firstId],1);
  assert.equal(resumedDraft.answers[secondId],2);
  assert.ok(!("correct" in resumedDraft.questions[0]) &&
    !("explanation" in resumedDraft.questions[0]));
  // Reopening from another login of the same learner shares the draft.
  const otherDeviceDraft=await request(`/api/classrooms/${room.id}/attempt`,{
    method:"POST",user:"student-device-2",
    body:{action:"start",assignmentId:assignment.id},
  });
  assert.equal(otherDeviceDraft.answers[secondId],2);
  assert.equal(otherDeviceDraft.startedAt,attempt.startedAt);
  await studentSave(firstId,3);
  const corrected=await request(`/api/classrooms/${room.id}/attempt`,{
    method:"POST",user:"student-device-2",
    body:{action:"start",assignmentId:assignment.id},
  });
  assert.equal(corrected.answers[firstId],3);
  assert.equal(corrected.answers[secondId],2);

  // Editing the bank must not change an already published assignment.
  const nextBankQuestion={
    action:"update",id:bankId,expectedVersion:1,
    exam:"sat",section:"math",category:"Algebra",
    difficulty:"Medium",passage:"",prompt:"If 3x + 2 = 20, what is x now?",
    options:["3","4","5","6"],correct:3,
    explanation:"Subtract two and divide by three to find x = 6.",
    tags:[],status:"published",rights:"original",
  };
  const savedBankVersion=await request("/api/question-bank",{
    method:"POST",user:"teacher",body:nextBankQuestion});
  assert.equal(savedBankVersion.question.version,2);
  await request("/api/question-bank",{method:"POST",user:"teacher",status:409,
    body:{...nextBankQuestion,prompt:"Stale edit should not overwrite this question."}});
  await request("/api/question-bank",{method:"POST",user:"teacher",status:409,
    body:{action:"archive",id:bankId,expectedVersion:1}});
  assert.equal((await request("/api/question-bank",{user:"teacher"}))
    .questions.find(q=>q.id===bankId).prompt,nextBankQuestion.prompt,
    "Stale instructor edits must preserve the latest question.");
  const reopened = await request(`/api/classrooms/${room.id}/attempt`,{
    method:"POST",user:"student",body:{action:"start",assignmentId:assignment.id}});
  assert.ok(reopened.questions.some(q=>q.prompt==="If 3x + 2 = 20, what is x?"));
  assert.ok(
    attempt.questions.every((q) => !("correct" in q) && !("explanation" in q)),
  );
  // Two identical submissions race for the same room record. Exactly one
  // may persist; the second must see the winner and cannot duplicate grades.
  const submitBody = JSON.stringify({
    action: "submit",
    assignmentId: assignment.id,
    answers: attempt.questions.map((q) => ({ id: q.id, answer: 0 })),
    optInLeaderboard: false,
    alias: "Learner",
  });
  const submittedTogether = await Promise.all(
    Array.from({ length: 2 }, () =>
      fetch(base + `/api/classrooms/${room.id}/attempt`, {
        method: "POST",
        headers: {
          "x-sat-request": "1",
          origin: base,
          "content-type": "application/json",
          cookie: cookieJars.get("student") ?? "",
        },
        body: submitBody,
      }),
    ),
  );
  assert.deepEqual(submittedTogether.map((response) => response.status).sort(), [200, 200],
    "Retransmitted quiz submissions must return the one committed grade.");
  const results = await Promise.all(submittedTogether.map((response) => response.json()));
  const submission = results[0];
  assert.equal(results[0].submission.id,results[1].submission.id,
    "Parallel quiz submissions must not create duplicate grade records.");
  assert.equal(submission.submission.total, 3);
  const reviewsBeforeFeedback=await request("/api/dashboard/instructor-review",{user:"teacher"});
  assert.equal(reviewsBeforeFeedback.awaitingFeedback,1);
  const awaitingReport=await fileRequest(reportUrl+"?status=submitted&feedbackStatus=missing",{user:"teacher"});
  assert.match(await awaitingReport.text(),/"Test Student"/);
  assert.equal(reviewsBeforeFeedback.submittedTotal,1);
  assert.equal(reviewsBeforeFeedback.rooms[0].id,room.id);
  assert.ok(!("studentName" in reviewsBeforeFeedback.rooms[0]));
  const completedTodos=await request("/api/dashboard/student-todos",{user:"student"});
  assert.equal(completedTodos.openCount,0);
  assert.equal(completedTodos.todos.length,0);
  const studentResults=await request("/api/dashboard/student-results",{user:"student"});
  assert.equal(studentResults.count,1);
  assert.equal(studentResults.results[0].assignmentId,assignment.id);
  assert.equal(studentResults.results[0].correct,submission.submission.correct);
  assert.equal(studentResults.results[0].total,3);
  assert.equal(studentResults.results[0].teacherFeedback,null);
  assert.ok(!("review" in studentResults.results[0]));
  assert.ok(!("studentId" in studentResults.results[0]));
  assert.equal((await request("/api/dashboard/student-results",{user:"pending-student"})).count,0);
  assert.equal(values.has(privateDraftKey),false,
    "A submitted classroom quiz must clear its private answer draft.");
  await studentSave(firstId,1,"student",400);
  // All post-submission starts are rejected, including a second-device login.
  await request(`/api/classrooms/${room.id}/attempt`,{
    method:"POST",user:"student-device-2",status:400,
    body:{action:"start",assignmentId:assignment.id},
  });
  const submittedDetail = (await request(`/api/classrooms/${room.id}`, {
    user: "teacher",
  })).room;
  const submittedReport = await fileRequest(
    reportUrl+"?status=submitted",{user:"teacher"}
  );
  const reportBody = await submittedReport.text();
  assert.match(reportBody,/Test Student/);
  assert.match(reportBody,/Original practice quiz/);
  assert.match(reportBody,/submitted/);
  assert.doesNotMatch(reportBody,/"overdue"/);
  assert.equal(submittedDetail.submissions.filter(
    (item) => item.assignmentId === assignment.id && item.studentId === student.user.id,
  ).length, 1);

  // A retry can arrive AFTER the due date and timer window when the first
  // successful grading response was lost. Never create a second grade or
  // refuse the student's existing one.
  const roomStorageKey=storagePrefix+"academy-room:"+room.id;
  const originalRoomJson=values.get(roomStorageKey);
  assert.ok(originalRoomJson);
  const expiredRoom=JSON.parse(originalRoomJson);
  const closedActivity=expiredRoom.assignments.find(item=>item.id===assignment.id);
  assert.ok(closedActivity);
  closedActivity.dueAt="2026-01-01T00:00:00.000Z";
  values.set(roomStorageKey,JSON.stringify(expiredRoom));
  const attemptStorageKey=storagePrefix+"academy-attempt:"+room.id+":"+assignment.id+":"+student.user.id;
  const previousAttemptStart=values.get(attemptStorageKey);
  assert.ok(previousAttemptStart);
  values.set(attemptStorageKey,JSON.stringify("2026-01-01T00:00:00.000Z"));
  const replay=await request(`/api/classrooms/${room.id}/attempt`,{
    method:"POST",user:"student",body:JSON.parse(submitBody),
  });
  assert.equal(replay.submission.id,submission.submission.id);
  assert.equal(replay.submission.correct,submission.submission.correct);
  const afterReplay=JSON.parse(values.get(roomStorageKey));
  assert.equal(afterReplay.submissions.filter(item=>
    item.assignmentId===assignment.id&&item.studentId===student.user.id).length,1);
  values.set(roomStorageKey,originalRoomJson);
  values.set(attemptStorageKey,previousAttemptStart);

  // Rubric scores require the owning instructor and never alter objective grading.
  const rubricUrl = `/api/classrooms/${room.id}/rubric`;
  const rubricBody={
    submissionId:submission.submission.id,
    scores:{reasoning:3,accuracy:4,clarity:2,completion:4},
    comment:"Show intermediate reasoning for the algebra steps."
  };
  await request(rubricUrl,{method:"POST",status:401,body:rubricBody});
  await request(rubricUrl,{method:"POST",user:"student",status:403,body:rubricBody});
  await request(rubricUrl,{method:"POST",user:"pending-student",status:403,body:rubricBody});
  await request(rubricUrl,{method:"POST",user:"teacher2",status:403,body:rubricBody});
  await request(rubricUrl,{method:"POST",user:"teacher",status:400,
    body:{...rubricBody,scores:{...rubricBody.scores,reasoning:6}}});
  await request(rubricUrl,{method:"POST",user:"teacher",status:404,
    body:{...rubricBody,submissionId:"aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa"}});
  await request(rubricUrl,{method:"POST",user:"teacher",status:428,body:rubricBody});
  await request(rubricUrl,{method:"POST",user:"teacher",status:400,
    body:{...rubricBody,expectedRubricRevision:"invalid"}});
  const firstRubric=await request(rubricUrl,{method:"POST",user:"teacher",
    body:{...rubricBody,expectedRubricRevision:null}});
  assert.match(firstRubric.assessment.teacherRubric.revision,
    /^[0-9a-f]{8}-[0-9a-f-]{27}$/i);
  const firstRubricRevision=firstRubric.assessment.teacherRubric.revision;
  const learnerRubric=(await request(`/api/classrooms/${room.id}`,{user:"student"})).room.submissions[0];
  assert.equal(learnerRubric.correct,submission.submission.correct);
  assert.equal(learnerRubric.total,submission.submission.total);
  assert.equal(learnerRubric.teacherRubric.total,13);
  assert.equal(learnerRubric.teacherRubric.maximum,16);
  assert.equal(learnerRubric.teacherRubric.comment,rubricBody.comment);
  const instructorRubric=(await request(`/api/classrooms/${room.id}`,{user:"teacher"})).room.submissions[0];
  assert.equal(instructorRubric.teacherRubric.scores.accuracy,4);
  await request(rubricUrl,{method:"POST",user:"teacher",status:409,
    body:{...rubricBody,comment:"Stale teacher tab should be rejected",
      expectedRubricRevision:null}});
  const newerRubric=await request(rubricUrl,{method:"POST",user:"teacher",
    body:{...rubricBody,
      comment:"Show intermediate reasoning and check your conclusion.",
      expectedRubricRevision:firstRubricRevision}});
  const currentRevision=newerRubric.assessment.teacherRubric.revision;
  assert.notEqual(currentRevision,firstRubricRevision);
  const duplicateRubric=await request(rubricUrl,{method:"POST",user:"teacher",
    body:{...rubricBody,comment:"Show intermediate reasoning and check your conclusion.",
      expectedRubricRevision:firstRubricRevision}});
  assert.equal(duplicateRubric.assessment.teacherRubric.revision,currentRevision,
    "Retrying a successfully saved rubric must not change its revision.");
  await request(rubricUrl,{method:"POST",user:"teacher",status:409,
    body:{...rubricBody,comment:"Obsolete assessment from another tab",
      expectedRubricRevision:firstRubricRevision}});
  const rubricAfterRace=(await request(`/api/classrooms/${room.id}`,
    {user:"student"})).room.submissions[0];
  assert.equal(rubricAfterRace.teacherRubric.comment,
    "Show intermediate reasoning and check your conclusion.");
  assert.equal(rubricAfterRace.correct,submission.submission.correct);
  assert.equal(rubricAfterRace.total,submission.submission.total);
  assert.equal(rubricAfterRace.teacherRubric.total,13,
    "Updating rubric comments cannot modify automated quiz scores.");
  const studentRubricSummary=await request("/api/dashboard/student-results",
    {user:"student"});
  assert.equal(studentRubricSummary.results[0].rubric.comment,
    "Show intermediate reasoning and check your conclusion.");

  await request(`/api/classrooms/${room.id}/feedback`, {
    method: "POST",user:"student",status:403,
    body:{submissionId:submission.submission.id,feedback:"Cannot grade myself"},
  });
  await request(`/api/classrooms/${room.id}/feedback`, {
    method: "POST",user:"teacher2",status:403,
    body:{submissionId:submission.submission.id,feedback:"Not my student"},
  });
  await request(`/api/classrooms/${room.id}/feedback`, {
    method: "POST",user:"teacher",status:428,
    body:{submissionId:submission.submission.id,feedback:"Missing version cannot save"},
  });
  await request(`/api/classrooms/${room.id}/feedback`, {
    method: "POST",user:"teacher",status:400,
    body:{submissionId:submission.submission.id,feedback:"Invalid version",
      expectedFeedbackRevision:"invalid"},
  });
  const toolsUrl="/api/classrooms/"+room.id+"/instructor";
  const privateRequest=(user,body,status=200)=>request(toolsUrl,{method:"POST",user,body,status});
  const noteInput={action:"save-note",submissionId:submission.submission.id,text:"Private planning only",revision:null};
  await privateRequest("student",noteInput,403);
  await privateRequest("teacher2",noteInput,403);
  const noteSave=await privateRequest("teacher",noteInput);
  assert.ok(noteSave.note.revision);
  await privateRequest("teacher",noteInput,409);
  assert.equal((await privateRequest("teacher",{action:"read-note",submissionId:noteInput.submissionId})).note.text,noteInput.text);
  assert.ok(!JSON.stringify(await request("/api/classrooms/"+room.id,{user:"student"})).includes(noteInput.text));
  const previewInput={action:"preview",assignmentId:submission.submission.assignmentId};
  await privateRequest("student",previewInput,403);
  const preview=await privateRequest("teacher",previewInput);
  assert.ok(preview.questions.length>0&&preview.questions.every(q=>!("correct" in q)&&!("explanation" in q)));
  const firstFeedback=await request(`/api/classrooms/${room.id}/feedback`, {
    method: "POST",user:"teacher",
    body:{submissionId:submission.submission.id,feedback:"Review the algebra rule.",
      expectedFeedbackRevision:null},
  });
  assert.match(firstFeedback.feedback.feedbackRevision,
    /^[0-9a-f]{8}-[0-9a-f-]{27}$/i,
    "First feedback save must issue a unique revision.");
  const withFeedback=(await request(`/api/classrooms/${room.id}`,{user:"student"})).room;
  assert.equal(withFeedback.submissions[0].teacherFeedback,"Review the algebra rule.");
  const providedReport=await fileRequest(reportUrl+"?status=submitted&feedbackStatus=provided",{user:"teacher"});
  assert.match(await providedReport.text(),/"Test Student"/);
  const noLongerMissing=await fileRequest(reportUrl+"?status=submitted&feedbackStatus=missing",{user:"teacher"});
  assert.doesNotMatch(await noLongerMissing.text(),/"Test Student"/);
  assert.equal((await request("/api/dashboard/instructor-review",{user:"teacher"})).awaitingFeedback,0);
  const resultWithTeacher=await request("/api/dashboard/student-results",{user:"student"});
  assert.equal(resultWithTeacher.count,1);
  assert.equal(resultWithTeacher.withFeedback,1);
  assert.equal(resultWithTeacher.results[0].teacherFeedback,"Review the algebra rule.");
  assert.ok(submission.submission.review.every((q) => q.explanation));
  const originalFeedbackRevision=firstFeedback.feedback.feedbackRevision;
  await request(`/api/classrooms/${room.id}/feedback`,{
    method:"POST",user:"teacher",status:409,
    body:{submissionId:submission.submission.id,
      feedback:"Outdated teacher edit must not overwrite current feedback",
      expectedFeedbackRevision:null},
  });
  const updatedFeedback=await request(`/api/classrooms/${room.id}/feedback`,{
    method:"POST",user:"teacher",
    body:{submissionId:submission.submission.id,
      feedback:"Review the algebra rule and show the second step.",
      expectedFeedbackRevision:originalFeedbackRevision},
  });
  assert.notEqual(updatedFeedback.feedback.feedbackRevision,originalFeedbackRevision);
  const repeatedFeedback=await request(`/api/classrooms/${room.id}/feedback`,{
    method:"POST",user:"teacher",
    body:{submissionId:submission.submission.id,
      feedback:"Review the algebra rule and show the second step.",
      expectedFeedbackRevision:originalFeedbackRevision},
  });
  assert.equal(repeatedFeedback.feedback.feedbackRevision,
    updatedFeedback.feedback.feedbackRevision,
    "A retried successful feedback request must be idempotent.");
  await request(`/api/classrooms/${room.id}/feedback`,{
    method:"POST",user:"teacher",status:409,
    body:{submissionId:submission.submission.id,
      feedback:"Another outdated overwrite",
      expectedFeedbackRevision:originalFeedbackRevision},
  });
  const refreshedStudentFeedback=await request("/api/dashboard/student-results",{user:"student"});
  assert.equal(refreshedStudentFeedback.results[0].teacherFeedback,
    "Review the algebra rule and show the second step.",
    "The student sees the current feedback, not a stale instructor draft.");
  assert.equal((await request("/api/classrooms/"+room.id,{user:"teacher"}))
    .room.submissions[0].teacherRubric.total,13,
    "Updating written feedback must not alter the rubric grade.");
  const retransmitted=await request(`/api/classrooms/${room.id}/attempt`, {
    method: "POST",
    user: "student",
    body: {
      action: "submit",
      assignmentId: assignment.id,
      answers: attempt.questions.map((q) => ({ id: q.id, answer: 0 })),
    },
  });
  assert.equal(retransmitted.submission.id,submission.submission.id,
    "A duplicate quiz request must return the original grade, not create a new one.");
  assert.equal(retransmitted.submission.teacherFeedback,"Review the algebra rule and show the second step.",
    "Idempotent response includes the latest teacher feedback.");
  // The quiz draws random questions. Keep the probability card unsaved for
  // the Question Bank's "Save question" check later in this same account.
  const reviewedQuestion = submission.submission.review.find(q => q.id !== "studio-math-056");
  assert.ok(reviewedQuestion, "Expected a separate review question to bookmark.");
  workspace.bookmarks = [
    {
      id: reviewedQuestion.id,
      savedAt: new Date().toISOString(),
      list: "Algebra review",
      question: reviewedQuestion,
    },
  ];
  workspace.tasks = [
    {
      id: "scheduled-task",
      title: "Review algebra",
      category: "Algebra",
      done: false,
      createdAt: new Date().toISOString(),
      scheduledFor: "2026-11-05",
      estimatedMinutes: 20,
    },
  ];
  await request("/api/workspace", {
    method: "PUT",
    user: "student",
    body: { data: workspace },
  });
  assert.deepEqual(
    (await request("/api/workspace", { user: "student" })).data,
    workspace,
  );
  const pendingUser = (
    await request("/api/auth/me", { user: "pending-student" })
  ).user;
  await request(`/api/classrooms/${room.id}/members`, {
    method: "POST",
    user: "teacher",
    body: { studentId: pendingUser.id, action: "reject" },
  });
  assert.equal(
    (await request("/api/classrooms", { user: "pending-student" })).classrooms
      .length,
    0,
  );
  await fileRequest(fileUrl, { user: "pending-student", status: 403 });
  await fileRequest(fileUrl, { method: "DELETE", user: "teacher" });
  await fileRequest(fileUrl, { user: "student", status: 404 });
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
  const guestTutor = await request("/api/tutor", {
    method: "POST",
    body: { message: "Help me with my SAT study routine." },
  });
  assert.equal(guestTutor.mode, "guided");
  assert.equal(guestTutor.reason, "learner-account-required");
  for (const context of ["study", "studio", "methodology"]) {
    const chat = await request("/api/tutor", {
      method: "POST",
      user: "student",
      body: {
        context,
        message: "How can I improve my study routine?",
        history: [{ role: "user", content: "I need help learning" }],
      },
    });
    assert.equal(chat.mode, "guided");
    assert.ok(chat.message.length > 30);
  }
  // Real AI agent: user-only workspace data, explicit model status and no
  // scripted fallback or unapproved changes when the provider is absent.
  // Coaching follow-up is learner-private, read-only and does not require
  // a working external model to show saved independent practice history.
  await request("/api/agent/lesson/followup",{status:401});
  const followupEmpty=await request("/api/agent/lesson/followup",{user:"student"});
  assert.equal(followupEmpty.report,null);
  // Adaptive learning paths are private and work without external AI keys.
  await request("/api/agent/path",{status:401});
  for (const user of ["parent", "center", "admin"]) {
    await request("/api/agent/path", { user, status: 403 });
    await request("/api/agent/lesson/followup", { user, status: 403 });
    await request("/api/agent/lesson", {
      user, method: "POST", status: 403,
      body: { action: "start", category: "Algebra" },
    });
  }
  const learningPath=await request("/api/agent/path",{user:"student"});
  assert.equal(learningPath.path.basedOn,"original-questions-in-saved-practice");
  assert.ok(Array.isArray(learningPath.path.steps));
  assert.ok(learningPath.path.steps.length>=1);
  assert.ok(learningPath.path.steps.length<=4);
  assert.ok(learningPath.path.steps.every(item=>
    item.evidence.targetNewCorrect===5));
  assert.ok(!JSON.stringify(learningPath).includes("correctOption"),
    "Learning path must not leak original answer keys.");

  const agentStatus = await request("/api/agent", { user: "student" });
  assert.equal(agentStatus.signedIn, true);
  assert.equal(agentStatus.requiresApprovalForChanges, true);
  assert.equal((await request("/api/agent")).signedIn, false);
  await request("/api/agent", {
    method: "POST", status: 401,
    body: { goal: "Analyze my saved SAT progress" },
  });
  // Appearance has its own account revision and does not write academic data.
  const appearanceUrl = "/api/account/workspace-appearance";
  const academicBeforeAppearance = await request("/api/workspace", { user: "student" });
  await request(appearanceUrl, { status: 401 });
  await request(appearanceUrl, { user: "student", status: 400 });
  await request(appearanceUrl, { ...studentContext, expectedAccountId: adminId, status: 409 });
  await request(appearanceUrl, { user: "admin", expectedAccountId: adminId, status: 403 });
  const originalAppearance = await request(appearanceUrl, studentContext);
  assert.equal(originalAppearance.revision, 0);
  const appearance = { ...originalAppearance.appearance, accent: "custom", customColor: "#ba9210", radius: 12, motion: "subtle" };
  const appearanceWrite = { ...studentContext, method: "PUT" };
  await request(appearanceUrl, { ...appearanceWrite, requestOrigin: "https://example.test", status: 403,
    body: { appearance, expectedRevision: 0 } });
  await request(appearanceUrl, { ...appearanceWrite, status: 400,
    body: { appearance: { ...appearance, customColor: "url(https://example.test)" }, expectedRevision: 0 } });
  const savedAppearance = await request(appearanceUrl, { ...appearanceWrite,
    body: { appearance, expectedRevision: 0 } });
  assert.deepEqual(savedAppearance, { appearance, revision: 1 });
  assert.deepEqual(await request(appearanceUrl, { ...appearanceWrite,
    body: { appearance, expectedRevision: 0 } }), savedAppearance, "Retry after a lost response is idempotent.");
  await request(appearanceUrl, { ...appearanceWrite, status: 409,
    body: { appearance: originalAppearance.appearance, expectedRevision: 0 } });
  assert.deepEqual(await request(appearanceUrl, studentContext), savedAppearance);
  await request(appearanceUrl, { ...appearanceWrite,
    body: { appearance: originalAppearance.appearance, expectedRevision: 1 } });
  assert.deepEqual(await request("/api/workspace", { user: "student" }), academicBeforeAppearance);

  // Live model coaching is authenticated, off when provider credentials
  // are absent, and must never modify existing student grades on failure.
  await request("/api/agent/lesson", {
    method:"POST",status:401,body:{action:"start",category:"Algebra"},
  });
  const studyAccessUrl = "/api/account/study-access";
  const coachStart = { method: "POST", ...studentContext, body: { action: "start", category: "Algebra" } };
  const freeAccess = { planNames: [], features: { tutor: 5, agent: 3, coach: 0 } };
  assert.deepEqual(await request(studyAccessUrl, studentContext), freeAccess);
  await request(studyAccessUrl, { ...studentContext, expectedAccountId: adminId, status: 409 });
  await request(studyAccessUrl, { user: "parent", status: 403 });
  await request("/api/agent/lesson", { ...coachStart, status: 403 });

  // Seed a verified-order shape only in the isolated in-memory provider. Its
  // test, refunded and expired variants must never unlock paid access.
  const paidOrderId = "sat_" + "a1".repeat(20);
  const paidIndexKey = storagePrefix + "billing:v1:beneficiary:" + student.user.id;
  const paidOrderKey = storagePrefix + "billing:v1:order:" + paidOrderId;
  const paidOrder = {
    version: 1, id: paidOrderId, buyerId: student.user.id, beneficiaryId: student.user.id,
    createdAt: new Date().toISOString(), mode: "live", status: "paid",
    plan: { name: "Fixture study access", entitlements: { tutor: 9, agent: 8, coach: 6 } },
    pass: { startsAt: new Date(Date.now() - 60_000).toISOString(),
      endsAt: new Date(Date.now() + 60 * 60_000).toISOString(), state: "active" },
  };
  values.set(paidIndexKey, JSON.stringify([paidOrderId]));
  for (const order of [
    { ...paidOrder, mode: "test" },
    { ...paidOrder, beneficiaryId: adminId },
    { ...paidOrder, status: "refunded", pass: { ...paidOrder.pass, state: "revoked" } },
    { ...paidOrder, pass: { ...paidOrder.pass, endsAt: new Date(Date.now() - 1000).toISOString() } },
  ]) {
    values.set(paidOrderKey, JSON.stringify(order));
    assert.deepEqual(await request(studyAccessUrl, studentContext), freeAccess);
    await request("/api/agent/lesson", { ...coachStart, status: 403 });
  }
  values.set(paidOrderKey, JSON.stringify({ ...paidOrder, plan: { name: paidOrder.plan.name } }));
  assert.deepEqual((await request(studyAccessUrl, studentContext)).features, freeAccess.features,
    "An existing pass with no AI allowance keeps its original terms.");
  await request("/api/agent/lesson", { ...coachStart, status: 403 });
  values.set(paidOrderKey, JSON.stringify(paidOrder));
  assert.deepEqual(await request(studyAccessUrl, studentContext), {
    planNames: [paidOrder.plan.name], features: paidOrder.plan.entitlements,
    coverage: [{source:"personal", name:paidOrder.plan.name, endsAt:paidOrder.pass.endsAt, allowances:paidOrder.plan.entitlements}],
  });
  const modeUrl = "/api/account/workspace-experience";
  const modeBeforeAccessCheck = await request(modeUrl, studentContext);
  const nextExperience = modeBeforeAccessCheck.workspaceExperience === "ai" ? "dynamic" : "ai";
  await request(modeUrl, { ...studentContext, method: "PUT", status: dynamicWorkspaceEnabled ? 200 : 403, body: {
    expectedWorkspaceExperience: modeBeforeAccessCheck.workspaceExperience, workspaceExperience: nextExperience,
  } });
  assert.deepEqual((await request(studyAccessUrl, studentContext)).features, paidOrder.plan.entitlements);
  await request(modeUrl, { ...studentContext, method: "PUT", body: {
    expectedWorkspaceExperience: nextExperience, workspaceExperience: modeBeforeAccessCheck.workspaceExperience,
  } });
  if (!agentStatus.modelConnected) {
    const coachOffline=await request("/api/agent/lesson", {
      method:"POST",user:"student",status:503,
      body:{action:"start",category:"Algebra"},
    });
    assert.match(coachOffline.error,/connected AI model/i);
  }
  if (agentStatus.modelConnected) {
    const workspaceBeforeCoach=(await request("/api/workspace",{user:"student"})).data;
    const lesson=await request("/api/agent/lesson",{
      method:"POST",user:"student",status:201,
      body:{action:"start",category:"Algebra"},
    });
    assert.equal(lesson.step,1);
    assert.equal(lesson.total,3);
    assert.ok(lesson.opening.length>20);
    assert.ok(lesson.question.id);
    assert.ok(!("correct" in lesson.question));
    assert.ok(!("explanation" in lesson.question));
    let question=lesson.question;
    for(let step=0;step<3;step++){
      const answer=await request("/api/agent/lesson",{
        method:"POST",user:"student",
        body:{action:"answer",sessionId:lesson.sessionId,
          questionId:question.id,answerIndex:0},
      });
      assert.equal(typeof answer.feedback.isCorrect,"boolean");
      assert.ok(answer.tutorMessage.length>20);
      if(step===0){
        await request("/api/agent/lesson",{
          method:"POST",user:"student",status:409,
          body:{action:"answer",sessionId:lesson.sessionId,
            questionId:question.id,answerIndex:0},
        });
      }
      if(step<2){
        assert.equal(answer.completed,false);
        assert.ok(answer.nextQuestion);
        assert.ok(!("correct" in answer.nextQuestion));
        assert.ok(!("explanation" in answer.nextQuestion));
        question=answer.nextQuestion;
      }else{
        assert.equal(answer.completed,true);
        assert.equal(answer.answered,3);
        assert.equal(answer.followupRecorded,true);
      }
    }
    const coachFollowup=await request("/api/agent/lesson/followup",{user:"student"});
    assert.equal(coachFollowup.report.category,"Algebra");
    assert.equal(coachFollowup.report.coaching.total,3);
    assert.deepEqual((await request("/api/workspace",{user:"student"})).data,
      workspaceBeforeCoach,
      "AI coaching must not change independently graded SAT workspace results.");
  }
  if (agentStatus.modelConnected) {
    const counterKey = storagePrefix + "throttle:coach:" + createHash("sha256").update(student.user.id).digest("hex");
    const calls = modelRequests.length;
    await request("/api/agent/lesson", { ...coachStart, status: 201 });
    assert.equal(Number(values.get(counterKey)), paidOrder.plan.entitlements.coach);
    await request("/api/agent/lesson", { ...coachStart, status: 429 });
    assert.equal(modelRequests.length, calls + 1, "An over-limit request never reaches the model fixture.");
  }
  values.delete(paidIndexKey);
  values.delete(paidOrderKey);
  assert.deepEqual(await request(studyAccessUrl, studentContext), freeAccess);
  await request("/api/agent/lesson", { ...coachStart, status: 403 });
  console.log("PASS: account appearance persistence, stale writes, active-plan access, workspace availability, and hourly usage.");
  const beforeAgent = (await request("/api/workspace", { user: "student" })).data;
  if (!agentStatus.modelConnected) {
    const disconnected = await request("/api/agent", {
      method: "POST", user: "student", status: 503,
      body: { goal: "Analyze my saved SAT progress" },
    });
    assert.match(disconnected.error, /model connection/i);
  }
  assert.deepEqual((await request("/api/workspace", { user: "student" })).data,
    beforeAgent, "An unapproved agent call must not edit the study workspace.");

  // Fresh agent-guided practice uses original questions but never falls
  // back to repeats when the user specifically approved fresh recovery.
  const practiceQuery = "/api/questions?section=rw&category=" +
    encodeURIComponent("Craft & Structure") + "&count=5";
  await request(practiceQuery, { status: 401 });
  const allTopic = await request(practiceQuery.replace("count=5","count=27"), { user: "student" });
  assert.ok(allTopic.questions.length >= 5);
  assert.ok(allTopic.questions.every(question =>
    !("correct" in question) && !("explanation" in question)));
  const sessionId=crypto.randomUUID();
  const grading={method:"POST",user:"student",body:{sessionId,answers:[{id:"studio-rw-001",answer:3,guessed:true}]}};
  const graded=await request("/api/practice/grade",grading);
  assert.equal(graded.review[0].guessed,true);
  assert.deepEqual(await request("/api/practice/grade",grading),graded);
  await request("/api/practice/grade",{...grading,status:409,body:{sessionId,answers:[{id:"studio-rw-001",answer:1}]}});
  // Retired duplicates still grade work issued before retirement. New sets omit them.
  const priorQuestions = [
    { id: "rw-extended-011", answer: 1 }, { id: "rw-adaptive-005", answer: 3 },
    { id: "math-extended-041", answer: 2 }, { id: "math-extended-042", answer: 1 },
  ];
  const priorGrade = await request("/api/practice/grade", {
    method: "POST", user: "student", body: { answers: priorQuestions },
  });
  assert.equal(priorGrade.correct, priorQuestions.length);
  for (const category of ["Geometry & Trigonometry", "Standard English Conventions"]) {
    const set = await request("/api/questions?section=all&count=27&category=" + encodeURIComponent(category), { user: "student" });
    assert.ok(set.questions.length > 0);
    assert.ok(set.questions.every(q => !priorQuestions.some(retired => retired.id === q.id)));
  }
  const bankPageOne = await request("/api/questions?section=all&category=all&count=27", { user: "student" });
  assert.equal(bankPageOne.questions.length,27);
  const bankPageOneIds=bankPageOne.questions.map(question=>question.id);
  const bankPageTwo = await request("/api/questions?section=all&category=all&count=27&freshOnly=1&exclude="+
    bankPageOneIds.join(","), { user: "student" });
  assert.equal(bankPageTwo.questions.length,27,
    "The question API must accept a complete first-page exclusion list.");
  assert.ok(bankPageTwo.questions.every(question=>!bankPageOneIds.includes(question.id)),
    "Paged question-bank results must not repeat previously loaded questions.");
  const excludedSome = allTopic.questions.slice(0,2).map(q=>q.id);
  const freshOnly = await request(practiceQuery + "&freshOnly=1&exclude=" +
    excludedSome.join(","), { user: "student" });
  assert.equal(freshOnly.questions.length,5);
  assert.ok(freshOnly.questions.every(q=>!excludedSome.includes(q.id)));
  // Craft & Structure now spans more than one page. The remaining page
  // must still draw fresh items. Exhaust a full smaller domain as well.
  const more=await request(practiceQuery+"&freshOnly=1&exclude="+allTopic.questions.map(q=>q.id).join(","),{user:"student"});
  assert.equal(more.questions.length,5);
  assert.ok(more.questions.every(item=>!allTopic.questions.some(old=>old.id===item.id)));
  const finiteQuery=practiceQuery.replace(encodeURIComponent("Craft & Structure"),encodeURIComponent("Expression of Ideas"));
  const finiteBank=await request(finiteQuery.replace("count=5","count=27")+"&view=bank",{user:"student"});
  const allIds=finiteBank.questions.map(q=>q.id);
  assert.equal(finiteBank.total,allIds.length);
  assert.ok(allIds.length>=5);
  const exhausted = await request(finiteQuery + "&freshOnly=1&exclude=" +
    allIds.join(","), { user: "student" });
  assert.equal(exhausted.questions.length,0,
    "Guided fresh practice must not fall back to already reviewed questions.");
  const normal = await request(finiteQuery + "&exclude=" + allIds.join(","), { user: "student" });
  assert.equal(normal.questions.length,5,
    "Regular practice retains its historical fallback behavior.");
  await request(practiceQuery + "&freshOnly=invalid", {user:"student",status:400});

  const diagnostic = await request("/api/questions?view=diagnostic", { user: "student" });
  const diagnosticIds = new Set(diagnostic.questions.map(({ id }) => id));
  assert.equal(diagnosticIds.size, 16);
  for (const section of ["rw", "math"]) {
    const questions = diagnostic.questions.filter((question) => question.section === section);
    assert.equal(questions.length, 8);
    const domains = new Set(questions.map((question) => question.category));
    assert.equal(domains.size, 4);
    for (const category of domains) {
      assert.deepEqual(questions.filter((question) => question.category === category)
        .map((question) => question.difficulty.toLowerCase()).sort(), ["easy", "medium"]);
    }
  }
  assert.ok(diagnostic.questions.every((question) => !("correct" in question) && !("explanation" in question)));
  const retake = await request("/api/questions?view=diagnostic&exclude=" + [...diagnosticIds].join(","), { user: "student" });
  assert.equal(retake.questions.length, 16);
  assert.ok(retake.questions.every(({ id }) => !diagnosticIds.has(id)));

  await request("/api/exams", {
    method:"POST",status:401,body:{action:"start"},
  });
  await request("/api/exams", {
    method:"POST",user:"teacher",status:403,body:{action:"start"},
  });
  await request("/api/exams", {
    method:"POST",user:"admin",status:403,body:{action:"start"},
  });
  const started = await request("/api/exams", {
    method: "POST",
    user: "student",
    status: 201,
    body: { action: "start" },
  });
  const examId = started.exam.id;
  const activeWorkspace = {
    ...workspace,
    activeExam: {
      id: examId,
      accessToken: started.accessToken,
      answers: {},
      questionIndex: 0,
      moduleIndex: 0,
    },
  };
  await request("/api/workspace", {
    method: "PUT",
    user: "student",
    body: { data: activeWorkspace },
  });
  assert.deepEqual(
    (await request("/api/workspace", { user: "student" })).data,
    activeWorkspace,
  );
  for (const path of ["/api/tutor","/api/agent","/api/agent/lesson"]) {
    await request(path,{user:"student",method:"POST",status:409,
      body:{message:"Explain the next step",goal:"Help me study",action:"start",category:"Algebra"}});
  }
  const examHeaders = {
    "content-type": "application/json",
    "x-sat-request": "1",
    origin: base,
    "x-exam-token": started.accessToken,
    cookie: cookieJars.get("student"),
  };
  const examCall = async (
    method,
    body,
    status = 200,
    token = started.accessToken,
  ) => {
    const response = await fetch(`${base}/api/exams/${examId}`, {
      method,
      headers: { ...examHeaders, "x-exam-token": token },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const result = await response.json();
    assert.equal(response.status, status, JSON.stringify(result));
    return result;
  };
  await examCall("GET", undefined, 404, "wrong-token");
  await examCall("POST",{action:"save-one",moduleIndex:0,
    questionId:started.exam.module.questions[0].id,answer:1},404,"wrong-token");
  const otherHeaders = {
    "content-type":"application/json",
    "x-sat-request":"1",
    origin:base,
    "x-exam-token":started.accessToken,
  };
  for (const [user,status] of [
    ["guest",401],["pending-student",404],["teacher",403],["admin",403],
  ]) {
    const headers={...otherHeaders,cookie:cookieJars.get(user)??""};
    const deniedRead=await fetch(base+"/api/exams/"+examId,{headers});
    assert.equal(deniedRead.status,status,
      "A different account must not read an active SAT exam.");
    const deniedWrite=await fetch(base+"/api/exams/"+examId,{
      method:"POST",headers,
      body:JSON.stringify({action:"save-one",moduleIndex:0,
        questionId:started.exam.module.questions[0].id,answer:2}),
    });
    assert.equal(deniedWrite.status,status,
      "A different account must not edit an active SAT exam.");
  }
  assert.equal((await examCall("GET")).module.answers[
    started.exam.module.questions[0].id],undefined);
  assert.equal(Object.hasOwn(started.exam,"ownerId"),false);
  let exam = started.exam;
  for (let moduleIndex = 0; moduleIndex < 4; moduleIndex++) {
    assert.equal(exam.moduleIndex, moduleIndex);
    assert.ok(
      exam.module.questions.every(
        (q) => !("correct" in q) && !("explanation" in q),
      ),
    );
    assert.ok(!exam.result);
    const answers = exam.module.questions.map((q) => ({ id: q.id, answer: 0 }));
    if (moduleIndex === 0) {
      // New one-question autosaves must preserve other saved values and
      // reject unassigned IDs without leaking questions or answer keys.
      const first = exam.module.questions[0].id;
      const second = exam.module.questions[1].id;
      await examCall("POST", {action:"save-one",moduleIndex,questionId:first,answer:1});
      await examCall("POST", {action:"save-one",moduleIndex,questionId:second,answer:2});
      let patched = await examCall("GET");
      assert.equal(patched.module.answers[first],1);
      assert.equal(patched.module.answers[second],2);
      await examCall("POST",{action:"recover-one",moduleIndex,
        questionId:first,answer:3,expectedAnswer:1});
      patched = await examCall("GET");
      assert.equal(patched.module.answers[first],3);
      await examCall("POST",{action:"recover-one",moduleIndex,
        questionId:first,answer:0,expectedAnswer:1},400);
      await examCall("POST",{action:"recover-one",moduleIndex,
        questionId:second,answer:-1},400);
      patched = await examCall("GET");
      assert.equal(patched.module.answers[first],3);
      assert.equal(patched.module.answers[second],2,
        "A recovery from an old tab must not overwrite newer saved answers.");
      await examCall("POST",{action:"save-one",moduleIndex,questionId:first,answer:2,expectedAnswer:1},400);
      await examCall("POST",{action:"submit",moduleIndex,answers:[{id:first,answer:1}],expectedAnswers:{[first]:1}},400);
      assert.equal((await examCall("GET")).module.answers[first],3);
      await examCall("POST",{action:"mark-guess",moduleIndex,questionId:first,guessed:true});
      assert.deepEqual((await examCall("GET")).module.guessedIds,[first]);
      const third = exam.module.questions[2].id;
      await examCall("POST",{action:"recover-one",moduleIndex,
        questionId:third,answer:1});
      await examCall("POST",{action:"recover-one",moduleIndex,
        questionId:third,answer:3},400);
      assert.equal((await examCall("GET")).module.answers[third],1);
      assert.equal(patched.module.answers[second],2,
        "Updating one SAT answer must never erase a separately saved answer.");
      await examCall("POST",{
        action:"save-one",moduleIndex,questionId:"forged-sat-question",answer:0,
      },400);
      await examCall("POST",{
        action:"save-one",moduleIndex,questionId:second,answer:99,
      },400);
      patched=await examCall("GET");
      assert.equal(patched.module.answers[first],3);
      assert.equal(patched.module.answers[second],2);
    }
    // Older clients can still submit full answer snapshots unchanged.
    await examCall("POST", { action: "save", moduleIndex, answers });
    const resumed = await examCall("GET");
    assert.equal(resumed.moduleIndex, moduleIndex);
    const preSubmitSnapshot = values.get(
      `sat-studio:next:v2:mock-exam:${examId}`,
    );
    let submittedAnswers = answers;
    if (moduleIndex === 1) {
      // The browser only submits seven answers, but one more response
      // was previously saved by the server. It must survive submission.
      await examCall("POST",{
        action:"save-one",moduleIndex,
        questionId:answers[0].id,answer:2,
      });
      submittedAnswers=answers.slice(1);
    }
    if (moduleIndex === 2) {
      // An intentional skip should still replace an autosaved option.
      submittedAnswers=[{...answers[0],answer:-1},...answers.slice(1)];
    }
    if (moduleIndex === 3) {
      const key = `sat-studio:next:v2:mock-exam:${examId}`;
      const stored = JSON.parse(values.get(key));
      stored.moduleStartedAt = new Date(Date.now() - 725000).toISOString();
      values.set(key, JSON.stringify(stored));
      submittedAnswers = answers.map((answer) => ({ ...answer, answer: 1 }));
      // A response sent after the module's server deadline cannot modify
      // previously autosaved answers, even if the client tab still displays it.
      const lateQuestion = exam.module.questions[0].id;
      await examCall("POST", {
        action:"save-one",moduleIndex,questionId:lateQuestion,answer:2,
      });
      assert.equal((await examCall("GET")).module.answers[lateQuestion],0);
      // A temporary storage outage must not mark the timed submission as
      // completed. A retry may grade only the previously saved responses,
      // even if the client sends a different late snapshot.
      failNextExamWrite=true;
      await examCall("POST",{
        action:"submit",moduleIndex,answers:submittedAnswers,
      },503);
      const afterOutage=await examCall("GET");
      assert.equal(afterOutage.moduleIndex,moduleIndex,
        "Failed storage must not advance or falsely finalize an exam.");
      assert.equal(afterOutage.module.answers[lateQuestion],0);
      failNextExamHistoryWrite = true;
      await examCall("POST", { action: "submit", moduleIndex, answers: submittedAnswers }, 503);
      const terminal = JSON.parse(values.get(key));
      assert.ok(terminal.result, "The terminal session remains durable after its archive write fails.");
      assert.equal(expirations.has(key), false, "A completed session cannot expire before archive recovery.");
      assert.deepEqual(JSON.parse(values.get(storagePrefix + "exam-completion-pending:" + student.user.id)), [examId]);
      terminal.expiresAt = Date.now() - 2 * 86400000;
      values.set(key, JSON.stringify(terminal));
      const recoveredHistory = await request("/api/exams/history", { user: "student" });
      assert.ok(recoveredHistory.records.some(result => result.id === examId), "Account history recovers a completed exam after the active-session deadline without a browser token.");
      assert.equal((await examCall("GET")).result.id, examId, "The owned completed exam can still be opened after its active deadline.");
    }
    exam = await examCall("POST", {
      action: "submit",
      moduleIndex,
      answers: submittedAnswers,
    });
    if (moduleIndex === 0) {
      staleReads.set(
        `sat-studio:next:v2:mock-exam:${examId}`,
        preSubmitSnapshot,
      );
      const staleSaved = await examCall("POST", {
        action: "save",
        moduleIndex,
        answers,
      });
      assert.equal(staleSaved.moduleIndex, 1);
      assert.equal(staleSaved.module.deadline, exam.module.deadline);
      const repeated = await examCall("POST", {
        action: "submit",
        moduleIndex,
        answers,
      });
      assert.equal(repeated.moduleIndex, exam.moduleIndex);
      const stalePatch=await examCall("POST",{
        action:"save-one",moduleIndex,questionId:answers[0].id,answer:2,
      });
      assert.equal(stalePatch.moduleIndex,exam.moduleIndex,
        "An older module patch must never roll back module progress.");
    }
  }
  assert.equal(exam.result.modules[0].review[0].guessed,true);
  assert.equal(exam.result.modules[1].review[0].selected,2,
    "Partial final submissions must retain previously server-saved answers.");
  assert.equal(exam.result.modules[2].review[0].selected,-1,
    "Explicitly skipped questions must replace earlier server-saved answers.");
  assert.equal(exam.result.modules[3].timedOut, true);
  assert.ok(
    exam.result.modules[3].review.every((review) => review.selected === 0),
  );
  workspace.mockExams = [exam.result];
  await request("/api/workspace", {
    method: "PUT",
    user: "student",
    body: { data: workspace },
  });
  assert.deepEqual(
    (await request("/api/workspace", { user: "student" })).data,
    workspace,
  );
  assert.ok(exam.result);
  assert.equal(exam.result.total, 32);
  assert.ok(
    exam.result.modules.flatMap((m) => m.review).every((q) => q.explanation),
  );

  // SAT-length attempts enforce a distinct break between R&W and Math.
  // The fixture moves the break clock, rather than making tests wait 10 minutes.
  const forms=await request("/api/exams/forms",{user:"student"});
  const demo=forms.forms.find(form=>form.id==="studio-demo-form-a");
  assert.equal(demo?.demo,true);
  assert.ok(!("questionSets" in demo)&&!("rightsReview" in demo),"Only form metadata is public");
  await request("/api/exams/forms",{status:401});
  await request("/api/exams/forms",{user:"teacher",status:403});
  await request("/api/exams",{method:"POST",user:"student",status:404,
    body:{action:"start",format:"sat-practice",formId:"not-published"}});
  await request("/api/exams",{method:"POST",user:"student",status:400,
    body:{action:"start",format:"sat-practice",formId:demo.id,formModuleIndex:4}});
  const full = await request("/api/exams", {
    method: "POST", user: "student", status: 201,
    body: { action: "start", format: "sat-practice" },
  });
  const fullKey = `sat-studio:next:v2:mock-exam:${full.exam.id}`;
  const standalone=await request("/api/exams",{method:"POST",user:"student",status:201,
    body:{action:"start",format:"sat-practice",formId:demo.id,formModuleIndex:3}});
  assert.equal(standalone.exam.totalModules,1);
  assert.equal(standalone.exam.module.title,"Math · Module 2");
  assert.equal(standalone.exam.module.questions.length,22);
  assert.equal(standalone.exam.module.questions.filter(q=>q.answerType==="numeric").length,6);
  const examDevice=await request("/api/auth/login",{user:"exam-device",ip:"198.51.100.78",method:"POST",
    body:{email:"student@example.test",password:"student-test-password"}});
  assert.equal(examDevice.user.id,student.user.id);
  const callStandalone=async(user,body,status=200,expectedAccount=student.user.id)=>{
    const r=await fetch(base+"/api/exams/"+standalone.exam.id,{
      method:body?"POST":"GET",headers:{"content-type":"application/json","x-sat-request":"1",origin:base,
        "x-exam-token":standalone.accessToken,"x-sat-account":expectedAccount,cookie:cookieJars.get(user)},
      ...(body?{body:JSON.stringify({...body,moduleIndex:0})}:{})});
    assert.equal(r.status,status);
    return r.json();
  };
  const approveTime=(target,enabled,previous,status=200)=>request("/api/admin/users",{
    user:"admin",expectedAccountId:adminId,method:"POST",status,
    body:{email:target.email,targetAccountId:target.id,extendedPracticeTime:enabled,previousExtendedTime:previous},
  });
  // Even with a valid owner cookie and exam token, an old tab must not
  // resume or modify an attempt after the displayed account has changed.
  await callStandalone("exam-device",undefined,409,adminId);
  await callStandalone("exam-device",{action:"submit",answers:[]},409,adminId);
  const untouched=await callStandalone("student");
  assert.equal(untouched.result,null);
  assert.equal(untouched.module.deadline,standalone.exam.module.deadline);
  assert.equal(standalone.exam.canExtend,false);
  await callStandalone("student",{action:"extend",approved:true},403);
  await request("/api/admin/users",{user:"student",method:"POST",status:403,
    body:{email:student.user.email,targetAccountId:student.user.id,extendedPracticeTime:true,previousExtendedTime:false}});
  const approvedTime=await approveTime(student.user,true,false);
  assert.deepEqual(approvedTime.audit[0].changedFields,["extended-time-approved"]);
  await approveTime(student.user,false,false,409);
  const extended=await callStandalone("student",{action:"extend"});
  assert.equal(extended.module.durationSeconds,standalone.exam.module.durationSeconds*1.5);
  assert.equal((await callStandalone("exam-device",{action:"extend"})).module.deadline,extended.module.deadline);
  await approveTime(student.user,false,true);
  await callStandalone("exam-device",{action:"extend"},403);
  assert.equal((await callStandalone("student")).module.deadline,extended.module.deadline);
  const confirmed=extended.module.questions.find(q=>q.options.length===4);
  const timeStart=Date.now();
  const savedAnswer=await callStandalone("student",{action:"save-one",questionId:confirmed.id,answer:3,expectedAnswer:null,answeredAt:"2001-01-01"});
  const confirmedAt=savedAnswer.module.answeredAt[confirmed.id];
  assert.ok(Date.parse(confirmedAt)>=timeStart && Date.parse(confirmedAt)<=Date.now());
  assert.equal((await callStandalone("exam-device",{action:"save-one",questionId:confirmed.id,answer:3,expectedAnswer:null})).module.answeredAt[confirmed.id],confirmedAt);
  const beforeExpiry=await callStandalone("exam-device",{action:"submit",auto:true,answers:[]});
  assert.equal(beforeExpiry.result,null,"An older browser timer cannot end an extended module.");
  assert.equal(beforeExpiry.module.answers[confirmed.id],3);
  const standaloneKey=storagePrefix+"mock-exam:"+standalone.exam.id;
  const recoveredSession=JSON.parse(values.get(standaloneKey));
  recoveredSession.moduleStartedAt=new Date(Date.now()-extended.module.durationSeconds*1000-1).toISOString();
  values.set(standaloneKey,JSON.stringify(recoveredSession));
  const submitStandalone=(user="student")=>fetch(base+"/api/exams/"+standalone.exam.id,{
    method:"POST",headers:{"content-type":"application/json","x-sat-request":"1",origin:base,
      "x-exam-token":standalone.accessToken,cookie:cookieJars.get(user)},
    body:JSON.stringify({action:"submit",moduleIndex:0,answers:[{id:confirmed.id,answer:0}]}),
  });
  const [moduleResponse,repeatResponse]=await Promise.all([submitStandalone(),submitStandalone("exam-device")]);
  assert.equal(moduleResponse.status,200);
  assert.equal(repeatResponse.status,200);
  const moduleResult=await moduleResponse.json();
  assert.deepEqual((await repeatResponse.json()).result,moduleResult.result);
  assert.equal(moduleResult.result.receiptId,"SAT-"+standalone.exam.id);
  assert.equal(moduleResult.result.modules[0].timedOut,true);
  assert.equal(moduleResult.result.modules[0].extended,true);
  assert.equal(moduleResult.result.modules[0].review.find(r=>r.id===confirmed.id).answeredAt,confirmedAt);
  assert.equal(moduleResult.result.modules[0].review.find(r=>r.id===confirmed.id).selected,3);
  assert.deepEqual((await callStandalone("exam-device")).result,moduleResult.result);
  assert.deepEqual((await (await submitStandalone("exam-device")).json()).result,moduleResult.result);
  console.log("PASS: two devices at extended expiry, stale timer, reconnect, retry, one server receipt and latest confirmed answer.");
  const savedHistory=await request("/api/exams/history",{user:"student"});
  assert.equal(savedHistory.records.filter(r=>r.id===standalone.exam.id).length,1);
  assert.equal(moduleResult.result.total,22);
  assert.equal(moduleResult.result.modules.length,1);
  assert.equal(moduleResult.result.publishedForm.form.demo,true);
  assert.equal(moduleResult.result.publishedForm.moduleIndex,3);
  assert.equal(moduleResult.breakUntil,undefined);
  const fullCall = async (method, action, expectedStatus = 200) => {
    const response = await fetch(`${base}/api/exams/${full.exam.id}`, {
      method,
      headers: {
        "content-type": "application/json",
        "x-sat-request": "1",
        origin: base,
        "x-exam-token": full.accessToken,
        cookie: cookieJars.get("student"),
      },
      ...(action ? { body: JSON.stringify(action) } : {}),
    });
    const payload = await response.json();
    assert.equal(response.status, expectedStatus, JSON.stringify(payload));
    return payload;
  };
  let fullView = full.exam;
  assert.equal(fullView.module.questions.length, 27);
  for (let index = 0; index < 2; index++) {
    fullView = await fullCall("POST", { action: "submit", moduleIndex: index, answers: [] });
  }
  assert.equal(fullView.moduleIndex, 2);
  assert.deepEqual(fullView.completedModules.map(item=>item.correct), [null,null],
    "Interim scores must be private until the full practice exam is finished.");
  assert.equal(fullView.module, null, "Math must not be disclosed during break");
  assert.equal(typeof fullView.breakUntil, "string");
  const hidden = await fullCall("GET");
  assert.equal(hidden.module, null);
  await fullCall("POST", { action: "resume", moduleIndex: 2 }, 400);
  await fullCall("POST", { action: "save", moduleIndex: 2, answers: [] }, 400);
  const storedBreak = JSON.parse(values.get(fullKey));
  storedBreak.breakUntil = new Date(Date.now() - 5000).toISOString();
  values.set(fullKey, JSON.stringify(storedBreak));
  const beforeResume = await fullCall("GET");
  assert.equal(beforeResume.module, null, "Math requires explicit resume even when break elapsed");
  fullView = await fullCall("POST", { action: "resume", moduleIndex: 2 });
  assert.equal(fullView.module.questions.length, 22);
  assert.equal(fullView.module.questions.filter(q => q.answerType === "numeric").length, 6);
  assert.ok(fullView.module.questions.every(q => !("correct" in q) && !("answer" in q)));
  const sampleNumeric = fullView.module.questions.find(q => q.answerType === "numeric");
  await fullCall("POST", {action:"save-one",moduleIndex:2,
    questionId:sampleNumeric.id,answer:"1/4"});
  assert.equal((await fullCall("GET")).module.answers[sampleNumeric.id],"1/4");
  await fullCall("POST",{action:"recover-one",moduleIndex:2,
    questionId:sampleNumeric.id,answer:"",expectedAnswer:"1/4"});
  assert.equal((await fullCall("GET")).module.answers[sampleNumeric.id],"",
    "Explicitly clearing a Math response must be saved on the server.");
  await fullCall("POST",{action:"recover-one",moduleIndex:2,
    questionId:sampleNumeric.id,answer:"1/2",expectedAnswer:"1/4"},400);
  await fullCall("POST",{action:"recover-one",moduleIndex:2,
    questionId:sampleNumeric.id,answer:"1/4",expectedAnswer:""});
  await fullCall("POST", {action:"save-one",moduleIndex:2,
    questionId:sampleNumeric.id,answer:1},400);
  await fullCall("POST", {action:"save",moduleIndex:2,answers:[{id:sampleNumeric.id,answer:"1/4"}]});
  const savedNumeric = await fullCall("GET");
  assert.equal(savedNumeric.module.answers[sampleNumeric.id], "1/4");
  await fullCall("POST", {action:"save",moduleIndex:2,
    answers:[{id:sampleNumeric.id,answer:1}]},400);
  assert.equal(fullView.breakUntil, undefined);
  const firstMathDeadline = fullView.module.deadline;
  const idempotentResume = await fullCall("POST", { action: "resume", moduleIndex: 2 });
  assert.equal(idempotentResume.module.deadline, firstMathDeadline);
  for (let index = 2; index < 4; index++) {
    fullView = await fullCall("POST", { action: "submit", moduleIndex: index, answers: [] });
  }
  assert.equal(fullView.result.total, 98);
  assert.ok(fullView.completedModules.every(item=>Number.isInteger(item.correct)));
  assert.equal(fullView.result.format, "sat-practice");
  assert.equal(fullView.result.modules.flatMap(m=>m.review).filter(q=>q.answerType==="numeric").length, 12);
  assert.equal(fullView.module, null);
  assert.equal(fullView.breakUntil, undefined);
  const authoredChoice = JSON.parse(await readFile(new URL("../lib/content/sat-questions.json", import.meta.url), "utf8"));
  const authoredNumeric = JSON.parse(await readFile(new URL("../lib/content/sat-numeric.json", import.meta.url), "utf8"));
  const protectedChoice=JSON.parse(await readFile(new URL("../lib/content/exam-choices.json",import.meta.url),"utf8"));
  const protectedNumeric=JSON.parse(await readFile(new URL("../lib/content/exam-numeric.json",import.meta.url),"utf8"));
  protectedChoice.push(...JSON.parse(await readFile(new URL("../lib/content/form-b-choices.json",import.meta.url),"utf8")));
  protectedNumeric.push(...JSON.parse(await readFile(new URL("../lib/content/form-b-numeric.json",import.meta.url),"utf8")));
  for(const [type,pool] of [["choices",protectedChoice],["numeric",protectedNumeric]])pool.push(...JSON.parse(await readFile(new URL("../lib/content/section-"+type+".json",import.meta.url),"utf8")));
  const privateId=protectedChoice[0].id;
  await request("/api/practice/grade",{method:"POST",user:"student",status:400,body:{answers:[{id:privateId,answer:0}]}});
  await request("/api/questions/"+privateId+"/explanation",{user:"student",status:404});
  const keys = new Map([...protectedChoice.map(q=>[q.id,q.correct]),...protectedNumeric.map(q=>[q.id,String(q.answer)]),...authoredChoice.map(q => [q.id, q.correct]),
    ...authoredNumeric.map(q => [q.id, String(q.answer)])]);
  const numericDrill = await request("/api/exams/math-input");
  assert.equal(numericDrill.questions.length, 12);
  assert.ok(numericDrill.questions.every(q =>
    q.id.startsWith("studio-numeric-") && !("answer" in q) && !("explanation" in q)));
  const gradedDrill = await request("/api/exams/math-input", {
    method: "POST", user: "student",
    body: { responses: numericDrill.questions.map(q => ({ id: q.id, answer: keys.get(q.id) })) },
  });
  assert.equal(gradedDrill.correct, 12);
  assert.ok(gradedDrill.review.every(q => q.explanation.length > 60));
  const routeDifficulty = (items) => items.reduce((sum,q) =>
    sum + ["easy","medium","hard"].indexOf(q.difficulty.toLowerCase()),0);

  const scopedBank = await request(
    "/api/questions?view=bank&section=math&skill=probability&difficulty=all&count=2",
    { user: "student" },
  );
  assert.equal(scopedBank.total, 14);
  assert.equal(scopedBank.skillTotals.probability, scopedBank.total, "Pagination must not limit skill practice");
  assert.equal(scopedBank.nextOffset, 2);
  const nextPage = await request(
    "/api/questions?view=bank&section=math&skill=probability&difficulty=all&count=2&offset=2",
    { user: "student" },
  );
  assert.equal(nextPage.nextOffset,4);
  const catalogItems=[...scopedBank.questions,...nextPage.questions];
  let finalPage=nextPage;
  for(let offset=4;offset<scopedBank.total;offset+=2){
    assert.equal(finalPage.nextOffset,offset);
    finalPage=await request("/api/questions?view=bank&section=math&skill=probability&difficulty=all&count=2&offset="+offset,{user:"student"});
    catalogItems.push(...finalPage.questions);
  }
  assert.equal(new Set(catalogItems.map(q=>q.id)).size,14);
  assert.ok(catalogItems.every(q => q.skill === "probability" && !("correct" in q) && !("explanation" in q)));
  assert.equal(finalPage.nextOffset, null);
  const search = await request("/api/questions?view=bank&section=all&q=" + encodeURIComponent("labeling never matches"), { user: "student" });
  assert.equal(search.total, 0);
  const specific = await request("/api/questions?view=bank&section=all&q=" + encodeURIComponent("exactly one is square"), { user: "student" });
  assert.equal(specific.total, 1);
  assert.equal(specific.skillTotals.probability, scopedBank.total, "A card uses its full eligible skill pool");
  const explanationPath = "/api/questions/" + specific.questions[0].id + "/explanation";
  await request(explanationPath, { status: 401 });
  await request(explanationPath, { user: "teacher", status: 403 });
  assert.match((await request(explanationPath, { user: "student" })).explanation, /35\/66/);
  await request("/api/questions/rw01/explanation", { user: "student", status: 404 });
  await request("/api/questions?section=rw&skill=probability", { user: "student", status: 400 });
  const catalog = await request("/api/exams/blueprints");
  assert.ok(catalog.practiceAvailable.includes("sat-length-98-question-adaptive-difficulty"));

  const runAdaptive = async (user, high) => {
    const started = await request("/api/exams", {
      method: "POST", user, status: 201,
      body: { action: "start", format: "sat-adaptive" },
    });
    const storageKey = storagePrefix + "mock-exam:" + started.exam.id;
    async function call(action, status = 200) {
      const response = await fetch(base + "/api/exams/" + started.exam.id, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-sat-request": "1",
          origin: base,
          "x-exam-token": started.accessToken,
          cookie: cookieJars.get(user),
        },
        body: JSON.stringify(action),
      });
      const payload = await response.json();
      assert.equal(response.status, status, JSON.stringify(payload));
      return payload;
    }
    const submit = (moduleIndex, items = [], correct = 0) => call({
      action: "submit", moduleIndex,
      answers: items.slice(0, correct).map(q => ({ id: q.id, answer: keys.get(q.id) })),
    });
    const firstSet = JSON.parse(values.get(storageKey)).questionSets;
    assert.deepEqual(firstSet.map(set => set.length), [27, 0, 22, 0]);
    const rw = await submit(0, started.exam.module.questions, high ? 17 : 16);
    assert.equal(rw.module.questions.length, 27);
    assert.equal(rw.completedModules[0].correct, null);
    assert.ok(rw.module.questions.every(q => !("correct" in q) && !("explanation" in q)));
    const rest = await submit(1);
    assert.equal(rest.module, null);
    assert.equal(typeof rest.breakUntil, "string");
    await call({ action: "resume", moduleIndex: 2 }, 400);
    const session = JSON.parse(values.get(storageKey));
    session.breakUntil = new Date(Date.now() - 2000).toISOString();
    values.set(storageKey, JSON.stringify(session));
    const firstMath = await call({ action: "resume", moduleIndex: 2 });
    const math = await submit(2, firstMath.module.questions, high ? 14 : 13);
    const secondNumeric = math.module.questions.filter(q => q.answerType === "numeric");
    assert.equal(secondNumeric.length, 6);
    assert.ok(secondNumeric.every(q => protectedNumeric.some(item=>item.id===q.id)));
    const done = await submit(3);
    assert.equal(done.result.format, "sat-adaptive");
    assert.equal(done.result.total, 98);
    assert.deepEqual(done.result.modules.map(q => q.correct), high ? [17,0,14,0] : [16,0,13,0]);
    const review = done.result.modules.flatMap(module => module.review);
    assert.equal(new Set(review.map(q => q.id)).size, 98);
    assert.equal(review.filter(q => q.answerType === "numeric").length, 12);
    return {
      rw: routeDifficulty(rw.module.questions),
      choice: routeDifficulty(math.module.questions.filter(q => q.answerType !== "numeric")),
      numeric: routeDifficulty(secondNumeric),
    };
  };
  const foundation = await runAdaptive("student", false);
  const challenge = await runAdaptive("pending-email", true);
  for (const key of ["rw", "choice", "numeric"]) assert.ok(challenge[key] > foundation[key], key);
  console.log("PASS: full-length adaptive threshold boundaries, both routes, mixed Math, exact skill filters, and explanations.");

  // Classroom deadline acceptance: on-time autosaved answers are graded,
  // while new choices transmitted during the one-minute network grace are
  // ignored. A lost submission response can be retried idempotently.
  const originalDue=new Date(Date.now()+3600000).toISOString();
  const {id:heldId}=await request(`/api/classrooms/${room.id}/assignments`,{
    method:"POST",user:"teacher",status:201,body:{title:"Private review",description:"Held review check",
      kind:"quiz",section:"math",difficulty:"all",count:2,durationMinutes:10,materialsDeclaration:"original",
      dueAt:originalDue,withholdSolutions:true,customQuestions:[],bankQuestionIds:[]}});
  const extend={action:"extend",assignmentId:heldId,expectedDue:originalDue,deadline:new Date(Date.now()+7200000).toISOString()};
  await privateRequest("student",extend,403);
  await privateRequest("teacher",extend);
  await privateRequest("teacher",extend,409);
  const heldAttempt=(action,answers)=>request(`/api/classrooms/${room.id}/attempt`,{method:"POST",user:"student",body:{action,assignmentId:heldId,answers,optInLeaderboard:false,alias:"Learner"}});
  const openedHeld=await heldAttempt("start");
  assert.equal(openedHeld.assignment.dueAt,extend.deadline);
  const personal={...extend,learnerId:student.user.id,expectedDue:extend.deadline,
    deadline:new Date(Date.now()+14400000).toISOString()};
  await privateRequest("teacher",{...personal,learnerId:"unknown"},400);
  await privateRequest("teacher2",personal,403);
  await privateRequest("teacher",personal);
  await privateRequest("teacher",personal,409);
  const laterGroupDue=new Date(Date.now()+10800000).toISOString();
  await privateRequest("teacher",{...extend,expectedDue:extend.deadline,deadline:laterGroupDue});
  const activityFor=async user=>(await request("/api/classrooms/"+room.id,{user})).room.assignments.find(a=>a.id===heldId);
  const teacherDeadline=await activityFor("teacher");
  assert.equal(teacherDeadline.dueAt,laterGroupDue);
  assert.equal(teacherDeadline.extensions[student.user.id],personal.deadline);
  const ownDeadline=await activityFor("student");
  assert.equal(ownDeadline.dueAt,personal.deadline);
  assert.ok(!("extensions" in ownDeadline));
  const extendedTodos=await request("/api/dashboard/student-todos",{user:"student"});
  assert.equal(extendedTodos.todos.find(t=>t.id===heldId).dueAt,personal.deadline);
  const resumedHeld=await heldAttempt("start");
  assert.equal(resumedHeld.startedAt,openedHeld.startedAt);
  assert.equal(resumedHeld.assignment.dueAt,personal.deadline);
  const choices=openedHeld.questions.map(q=>({id:q.id,answer:1}));
  const held=(await heldAttempt("submit",choices)).submission;
  assert.deepEqual(held.review,[]);
  await privateRequest("teacher",{...personal,expectedDue:personal.deadline,
    deadline:new Date(Date.now()+18000000).toISOString()},409);
  assert.deepEqual((await heldAttempt("submit",choices)).submission.review,[]);
  const reveal={action:"release",assignmentId:heldId,expectedRelease:null};
  await privateRequest("student",reveal,403);
  await privateRequest("teacher",reveal);
  const released=(await heldAttempt("submit",choices)).submission;
  assert.equal(held.id,released.id);
  assert.equal(released.review.length,2);
  const timedCreated=await request(`/api/classrooms/${room.id}/assignments`,{
    method:"POST",user:"teacher",status:201,
    body:{
      title:"SAT timed-save-only acceptance",description:"Time boundary fixture",
      kind:"quiz",section:"rw",difficulty:"all",count:2,
      durationMinutes:1,materialsDeclaration:"original",
      customQuestions:[],bankQuestionIds:[],
    },
  });
  const timedId=timedCreated.id;
  const timedStart=await request(`/api/classrooms/${room.id}/attempt`,{
    method:"POST",user:"student",
    body:{action:"start",assignmentId:timedId},
  });
  assert.equal(timedStart.questions.length,2);
  const savedTimedAnswer=timedStart.questions[0];
  const unsavedTimedAnswer=timedStart.questions[1];
  await request(`/api/classrooms/${room.id}/attempt`,{
    method:"POST",user:"student",
    body:{action:"save",assignmentId:timedId,
      questionId:savedTimedAnswer.id,answer:1},
  });
  const attemptClockKey=storagePrefix+"academy-attempt:"+
    room.id+":"+timedId+":"+student.user.id;
  values.set(attemptClockKey,JSON.stringify(new Date(Date.now()-70_000).toISOString()));
  const timeoutView=await request(`/api/classrooms/${room.id}/attempt`,{
    method:"POST",user:"student",
    body:{action:"start",assignmentId:timedId},
  });
  assert.equal(timeoutView.answers[savedTimedAnswer.id],1);
  await request(`/api/classrooms/${room.id}/attempt`,{
    method:"POST",user:"student",status:409,
    body:{action:"save",assignmentId:timedId,
      questionId:unsavedTimedAnswer.id,answer:3},
  });
  const timedGrade=await request(`/api/classrooms/${room.id}/attempt`,{
    method:"POST",user:"student",
    body:{action:"submit",assignmentId:timedId,
      answers:timedStart.questions.map(q=>({id:q.id,answer:3})),
      optInLeaderboard:false,alias:"Learner"},
  });
  assert.equal(timedGrade.submission.review.find(
    item=>item.id===savedTimedAnswer.id).selected,1,
    "Expired quiz must grade only the autosaved server choice.");
  assert.equal(timedGrade.submission.review.find(
    item=>item.id===unsavedTimedAnswer.id).selected,-1,
    "Late browser-only quiz answers cannot affect a grade.");
  const timedRetry=await request(`/api/classrooms/${room.id}/attempt`,{
    method:"POST",user:"student",
    body:{action:"submit",assignmentId:timedId,
      answers:timedStart.questions.map(q=>({id:q.id,answer:0})),
      optInLeaderboard:true,alias:"Changed"},
  });
  assert.equal(timedRetry.submission.id,timedGrade.submission.id,
    "Retried timed submission must be idempotent.");
  assert.equal((await request(`/api/classrooms/${room.id}`,{user:"teacher"}))
    .room.submissions.filter(item=>item.assignmentId===timedId).length,1,
    "Teacher sees only one committed grade after retries.");

  const followUp={action:"follow-up",assignmentId:assignment.id};
  const [followA,followB]=await Promise.all([privateRequest("teacher",followUp),privateRequest("teacher",followUp)]);
  assert.equal(followA.id,followB.id);
  const secondPreview=await privateRequest("teacher",{...previewInput,assignmentId:followA.id});
  assert.ok(secondPreview.questions.length && secondPreview.questions.every(q=>!preview.questions.some(old=>old.id===q.id)));
  // Two isolated copies share a roster and owner. Race their publications against
  // each other, then remove the temporary rooms before the browser journeys.
  const sharedRoom=JSON.parse(values.get(roomStorageKey));
  const ownerIndex=storagePrefix+"academy-index:"+sharedRoom.teacherId;
  const priorIndex=values.get(ownerIndex);
  const peers=[crypto.randomUUID(),crypto.randomUUID()];
  const sharedActivity={...sharedRoom.assignments.find(a=>a.id===assignment.id),
    questionIds:["math-practice-001","math-practice-009","math-practice-017"],customQuestions:[]};
  try {
    for(const id of peers) values.set(storagePrefix+"academy-room:"+id,JSON.stringify({
      ...sharedRoom,id,assignments:[sharedActivity],submissions:[],
    }));
    values.set(ownerIndex,JSON.stringify([...JSON.parse(priorIndex),...peers]));
    const sets=await Promise.all(peers.map(async id=>{
      const url="/api/classrooms/"+id+"/instructor";
      const {id:newId}=await request(url,{method:"POST",user:"teacher",body:followUp});
      const {questions}=await request(url,{method:"POST",user:"teacher",
        body:{action:"preview",assignmentId:newId}});
      return questions.map(item=>item.id);
    }));
    assert.equal(sets[0].length,5);
    assert.equal(sets[1].length,5);
    assert.equal(new Set(sets.flat()).size,10);
  } finally {
    values.set(ownerIndex,priorIndex);
    for(const id of peers) values.delete(storagePrefix+"academy-room:"+id);
  }
  console.log("PASS: teacher-only previews, private notes, individual deadlines, overlapping follow-ups and student redaction.");
  // Exercise both fixed forms and each complete two-module section. Use a
  // separate learner so these ten attempts never affect other history checks.
  await registerAccount("form-reader",{name:"Form Reader",role:"student",email:"form-reader@example.test",password:"isolated-form-reader"});
  const {forms:fixedForms,sections:separate}=await request("/api/exams/forms",{user:"form-reader"});
  assert.equal(separate.length,2);
  await request("/api/exams",{user:"form-reader",method:"POST",status:400,body:{action:"start",format:"sat-practice",formId:separate[0].id}});
  assert.equal(fixedForms.length,2);
  const usedByForm=new Set();
  for(const form of [...fixedForms,...separate]){
    const fullIds=[];
    for(const section of separate.includes(form)?["rw","math"]:[undefined,"rw","math"]){
      const {exam:initial,accessToken}=await request("/api/exams",{user:"form-reader",method:"POST",status:201,
        body:{action:"start",format:"sat-practice",formId:form.id,formSection:section}});
      const submit=async body=>{
        const res=await fetch(base+"/api/exams/"+initial.id,{method:"POST",
          headers:{"content-type":"application/json","x-sat-request":"1",origin:base,"x-exam-token":accessToken,cookie:cookieJars.get("form-reader")},
          body:JSON.stringify(body)});
        const reply=await res.json();
        assert.equal(res.status,200,reply.error);
        return reply;
      };
      let view=initial;
      const ids=[];
      for(let i=0;i<(section?2:4);i++){
        if(view.breakUntil){
          assert.equal(i,2);assert.equal(section,undefined);
          const key=storagePrefix+"mock-exam:"+initial.id;
          const saved=JSON.parse(values.get(key));
          saved.breakUntil=new Date(Date.now()-1).toISOString();
          values.set(key,JSON.stringify(saved));
          view=await submit({action:"resume",moduleIndex:i});
        }
        assert.equal(view.module.section,section??(i<2?"rw":"math"));
        assert.equal(view.module.durationSeconds,(view.module.section==="rw"?32:35)*60);
        const answers=view.module.questions.map(q=>{
          ids.push(q.id);
          assert.ok(keys.has(q.id)&&!("correct" in q)&&!("explanation" in q));
          return {id:q.id,answer:keys.get(q.id)};
        });
        view=await submit({action:"submit",moduleIndex:i,answers});
      }
      const count=section==="rw"?54:section==="math"?44:98;
      assert.equal(new Set(ids).size,count);
      assert.equal(view.result.correct,count);
      assert.equal(view.result.total,count);
      assert.equal(view.result.publishedForm.section,section);
      if(section && !separate.includes(form))assert.deepEqual(ids,section==="rw"?fullIds.slice(0,54):fullIds.slice(54));
      else for(const id of ids){assert.ok(!usedByForm.has(id));usedByForm.add(id);fullIds.push(id);}
    }
  }
  const formHistory=await request("/api/exams/history",{user:"form-reader"});
  assert.equal(usedByForm.size,392);
  assert.equal(formHistory.records.length,10);
  assert.equal(formHistory.records.filter(r=>r.modules.length===2).length,8);
  console.log("PASS: two disjoint protected forms, four section slices and four independent sections, all 392 keyed items and durable receipts.");
  const {verifyPreparation}=await import("./test-preparation-integration.mjs");
  await verifyPreparation({request,registerAccount,student,adminId,
    async openUpdates(user,id) {
      const controller = new AbortController();
      const response = await fetch(base+"/api/consent-links/updates", {
        method:"POST",
        headers:{cookie:cookieJars.get(user),origin:base,"x-sat-request":"1","x-sat-account":id},
        signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]),
      });
      assert.equal(response.status,200);
      assert.match(response.headers.get("cache-control"),/no-store/);
      assert.match(response.headers.get("content-type"),/text\/event-stream/);
      const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
      let data="";
      async function next() {
        while (!data.includes("\n\n")) {
          const part=await reader.read();
          assert.equal(part.done,false);
          data+=part.value;
        }
        const end=data.indexOf("\n\n");
        const event=data.slice(0,end);
        data=data.slice(end+2);
        return event;
      }
      assert.equal(await next(),"data: ready");
      return {next,close:()=>controller.abort()};
    },
    deliveryCount:()=>emailMessages.length,
    corruptBackup(userId,date){
      const key=storagePrefix+"workspace-daily-backup:"+userId+":"+date;
      const original=values.get(key);
      const copy=JSON.parse(original);
      copy.data.target=copy.data.target===1450?1400:1450;
      values.set(key,JSON.stringify(copy));
      return ()=>values.set(key,original);
    },
    setFixtureTime(userId,sessionId,at){
      const key=storagePrefix+"practice-grade:"+userId+":"+sessionId;
      const grade=JSON.parse(values.get(key));
      assert.ok(grade.ready);
      values.set(key,JSON.stringify({...grade,submittedAt:Date.parse(at)}));
    },
    revokeDuringRead(studentId,parentId){
      onStorageRead={key:storagePrefix+"workspace:"+studentId,run(){
        const key=storagePrefix+"consent-links:v1:parent:"+studentId;
        const grants=JSON.parse(values.get(key));
        grants.find(g=>g.actorId===parentId).status="revoked";
        values.set(key,JSON.stringify(grants));
      }};
    }
  });
  const completionFixtures = await testCompletionIntegration({
    request, registerAccount, values, expirations, storagePrefix, emailMessages,
    student, room, examResult: exam.result,
  });
  const billingFixtures = await testBillingIntegration({ request, registerAccount, paymob: paymobFixture, base });
  const centerFixtures = await testCenterIntegration({base,cookieJars, values, storagePrefix, request, registerAccount, legacyRoomId: room.id });
  await (await import("./phase8-recovery.mjs")).verifyRecovery({
    request, cookieJars, source: activeStore, room, managed: centerFixtures,
    activate: store => { activeStore = store; },
    outbound: () => [emailMessages.length, modelRequests.length,
      paymobFixture.intentions.size, paymobFixture.transactions.size],
  });
  await (await import("./test-phase-1d.mjs")).testPhase1D({request,base,cookieJars,adminEmail,adminPassword,registerAccount,centerFixtures,waitForAccountMail,emailMessages});
  await request("/api/center/classrooms/"+centerFixtures.roomId,{user:"center",status:403});
  assert.ok(!JSON.stringify(await request("/api/center/classrooms",{user:"center"})).includes(centerFixtures.roomId));
  await (await import("./test-phase-1c.mjs")).testPermissions({request,registerAccount,room,centerFixtures,gate:holdFamilyDelivery,base,cookieJars});
  await (await import("./test-phase-1c-modes.mjs")).verifyModes({request,registerAccount,centerFixtures,gate:holdFamilyDelivery,base,cookieJars});
  await testProfileIntegration({ request, values, storagePrefix });
  const courseworkCallsBefore = modelRequests.length;
  await request("/api/agent", { method: "POST", user: "managed-student", body: { goal: "Plan study around my classroom sessions" } });
  const sharedCoursework = JSON.parse(modelRequests[courseworkCallsBefore+1].courseworkSnapshot);
  assert.equal(sharedCoursework.available, true);
  assert.ok(sharedCoursework.commitments.some(item => item.roomId === centerFixtures.roomId && item.title === "Managed SAT workshop"));
  assert.doesNotMatch(JSON.stringify(sharedCoursework), /Private instructor attendance note|explanation|correctAnswer|passwordHash/);

  await (await import("./test-center-review.mjs")).testCenterReview({request,registerAccount});
  await (await import("./test-phase-1b.mjs")).testCombinedPhase({request,registerAccount,adminId,adminPassword,values,storagePrefix,centerFixtures,
    gate:holdFamilyDelivery,emailMessages,waitForAccountMail,cookieJars,base});
  if (process.env.SAT_DESMOS_TESTS === "1") {
    const { checkStudyCalculators } = await import("./test-desmos-browser.mjs");
    await checkStudyCalculators(base, cookieJars.get("managed-student"));
  }
  if (process.env.SAT_AXE_TESTS === "1") {
    const { inspectAccessibility } = await import("./test-accessibility.mjs");
    const sessions = new Map(cookieJars);
    sessions.set("student", cookieJars.get("managed-student"));
    await inspectAccessibility(base,sessions);
  }
  if (process.env.SAT_BROWSER_TESTS === "1") {
    const { verifyReviewPacket } = await import("./test-review-packet.mjs");
    await verifyReviewPacket();
    const { runPlatformPagesBrowser } = await import("./test-platform-pages-browser.mjs");
    assert.deepEqual((await request("/api/workspace", { user: "student" })).data, workspace);
    const learningStarted = Date.now();
    await runPlatformPagesBrowser({
      base, siblingCookie:cookieJars.get("sibling"),
      async connectFamily(){
        const ids=[];
        const decide=(user,action)=>request("/api/consent-links",{
          user,method:"POST",body:{kind:"parent",action,requesterId:parent.user.id,
            ...(action==="approve"?{permissions:{scores:true,activity:true,calendar:true,attendance:false,assignments:false}}:{})}
        });
        for (const [i,name] of ["First learner","Second learner"].entries()) {
          const user="browser-learner-"+i;
          const email=user+"@example.test";
          const child=await registerAccount(user,{name,email,password:"family-fixture-password",role:"student"});
          ids.push(child.user.id);
          await request("/api/workspace",{user,method:"PUT",body:{expectedRevision:child.revision,
            data:{...child.data,target:1300+i*100}}});
          await request("/api/consent-links",{user:"parent",method:"POST",body:{kind:"parent",action:"request",email}});
          await decide(user,"approve");
        }
        return {ids,revoke:i=>decide("browser-learner-"+i,"revoke"),
          change:(i,scope,enabled)=>request("/api/consent-links",{user:"browser-learner-"+i,method:"POST",
            body:{kind:"parent",action:"sharing",scope,enabled,requesterId:parent.user.id}})};

      },
      supportEmail,
      cookies: Object.fromEntries(
        [["student", "student"], ["instructor", "teacher"], ["parent", "parent"], ["center", "center"], ["admin", "admin"]]
          .map(([role, fixture]) => [role, cookieJars.get(fixture)]),
      ),
    });
    // The learner explored a square, reset the figure, checked one lesson and removed the only vocabulary card.
    // Verify those writes and every original field before testing promotion
    // and a fresh login against the same complete workspace below.
    const learned = (await request("/api/workspace", { user: "student" })).data;
    const lastAttemptAt = learned.conceptProgress?.[0]?.lastAttemptAt;
    assert.ok(Date.parse(lastAttemptAt) >= learningStarted && Date.parse(lastAttemptAt) <= Date.now());
    assert.deepEqual(learned, {
      ...workspace, vocabulary: [],
      geometry:{shape:"triangle",base:4,height:3,part:"diagonal",step:0,explored:["square"]},
      conceptProgress: [{ lessonId: "sat-probability", attempts: 1, bestScore: 1, lastAttemptAt }],
    });
    await request("/api/admin/integrations",{method:"POST",user:"admin",status:429});
    const { runCenterCompletionBrowser } = await import("./test-center-completion-browser.mjs");
    await runCenterCompletionBrowser({ base, centerCookie: cookieJars.get("managed-center"), instructorCookie: cookieJars.get("managed-teacher"), studentCookie: cookieJars.get("managed-student"), roomName: centerFixtures.roomName, joinCode: centerFixtures.joinCode });
    const { runStudentCompletionBrowser } = await import("./test-student-completion-browser.mjs");
    await runStudentCompletionBrowser({ base, studentCookie: cookieJars.get("managed-student"), instructorCookie: cookieJars.get("managed-teacher"), historyCookie: cookieJars.get("history-student"), studentId: centerFixtures.learner.user.id });
    const giftBrowserParentName = "Gift Browser Parent";
    await registerAccount("billing-browser-parent", { name: giftBrowserParentName, email: "billing-browser-parent@example.test", password: "billing-browser-parent-password", role: "parent", preferredExam: "sat" });
    const { runBillingBrowser } = await import("./test-billing-browser.mjs");
    await runBillingBrowser({ base, studentCookie: cookieJars.get("billing-student"), parentCookie: cookieJars.get("billing-browser-parent"), adminCookie: cookieJars.get("admin"), paymob: paymobFixture, studentEmail: "billing-student@example.test", parentName: giftBrowserParentName });
  }
  if (process.env.SAT_BROWSER_TESTS === "1" || process.env.SAT_ACCEPTANCE_TESTS === "1") {
    // An isolated learner takes the whole enrollment -> quiz -> feedback
    // journey in Chromium. Production and real students are never accessed.
    // A separate private account performs a true historical restore drill.
    // It never touches the active mock exam or classroom fixture.
    const restoreStudentEmail="restore-browser@example.test";
    const restoreStudentPassword="restore-browser-password";
    const restoreAccount=await registerAccount("backup-restore-student",{
      name:"Restore Fixture Learner",email:restoreStudentEmail,
      password:restoreStudentPassword,role:"student",preferredExam:"sat",
    },{ip:"198.51.100.210"});
    const restoreSeed={
      ...restoreAccount.data,
      name:"Recovered SAT Learner",
      target:1350,
      tests:[{
        id:"recovery-test-original",date:"2026-11-10",
        rw:570,math:630,mistakes:{
          "Craft & Structure":2,
          "Information & Ideas":1,
          "Standard English Conventions":0,
          "Expression of Ideas":1,
        },
        source:"Original SAT practice",
        notes:"Important progress must survive recovery",
      }],
      tasks:[{
        id:"recovery-task-original",
        title:"Review evidence in original SAT passages",
        category:"Craft & Structure",done:false,
        createdAt:"2026-11-10T10:00:00.000Z",
      }],
      // A completed original practice answer is the browser fixture for
      // reviewed-mistake -> concept lesson -> AI coaching navigation.
      practices:[{
        id:"recovery-practice-reviewed",date:"2026-11-10T11:00:00.000Z",
        section:"rw",category:"Craft & Structure",correct:0,total:1,
        seconds:40,categoryStats:{"Craft & Structure":{correct:0,total:1}},
        answers:{"completed-practice-miss-1":0},
        questionIds:["completed-practice-miss-1"],
        review:[{
          id:"completed-practice-miss-1",section:"rw",
          category:"Craft & Structure",passage:"An original passage about rivers.",
          prompt:"Which word best fits the writer's intended meaning?",
          options:["A rushed guess","A careful reading","An unrelated fact","A conclusion"],
          selected:0,correct:1,explanation:"Use the surrounding passage to determine meaning.",
          isCorrect:false,
        }],
      }],
    };
    await request("/api/workspace",{
      method:"PUT",user:"backup-restore-student",
      body:{data:restoreSeed},
    });
    const initialBackups=await request("/api/workspace/backups",{
      user:"backup-restore-student",
    });
    assert.equal(initialBackups.backups.length,1,
      "A first successful save must create a historical recovery snapshot.");
    const browserStudentName = "Browser SAT Learner";
    const browserQuizTitle = "Browser SAT acceptance quiz";
    const browserStudent=await registerAccount("browser-student",{
      name:browserStudentName,email:"browser-learner@example.test",
      password:"browser-fixture-test-password",role:"student",preferredExam:"sat",
    },{ip:"198.51.100.211"});
    await request(`/api/classrooms/${room.id}/assignments`, {
      method: "POST", user: "teacher", status: 201,
      body: {
        title: browserQuizTitle, description: "Real-browser acceptance checkpoint",
        kind: "quiz", section: "math", difficulty: "all", count: 2,
        durationMinutes: 25, materialsDeclaration: "original",
        customQuestions: [], bankQuestionIds: [],
      },
    });
    const browserTimedQuizTitle="Browser expired classroom quiz";
    const browserTimedQuiz=await request(`/api/classrooms/${room.id}/assignments`,{
      method:"POST",user:"teacher",status:201,
      body:{
        title:browserTimedQuizTitle,
        description:"Automatic timeout and interrupted submission acceptance",
        kind:"quiz",section:"rw",difficulty:"all",count:2,
        durationMinutes:1,materialsDeclaration:"original",
        customQuestions:[],bankQuestionIds:[],
      },
    });
    const { runSatBrowserAcceptance } = await import("./test-browser-acceptance.mjs");
    const browserVerificationEmail="browser-verification@example.test";
    const browserVerificationPassword="browser-verification-password";
    const browserVerification=await request("/api/auth/register",{
      method:"POST",user:"browser-verification",status:202,ip:"198.51.100.212",
      body:{name:"Browser Verification Learner",email:browserVerificationEmail,invitation:fixtureInvitation({email:browserVerificationEmail}),
        password:browserVerificationPassword,role:"student",preferredExam:"sat"},
    });
    assert.equal(browserVerification.emailDelivery,"resend");
    const browserVerificationMessage=await waitForAccountMail(browserVerificationEmail,0);
    const browserVerificationLink=browserVerificationMessage.text.match(/https?:\/\/[^\s]+/)?.[0];
    const browserVerificationToken=new URLSearchParams(
      new URL(browserVerificationLink).hash.replace(/^#/,""),
    ).get("token");
    assert.ok(browserVerificationToken);
    await approveTime(browserStudent.user,true,false);
    await registerAccount("phase5-learner", {
      name: "Second Diagnostic Learner", email: "second-diagnostic@example.test",
      password: "second-diagnostic-fixture", role: "student",
    });
    await runSatBrowserAcceptance({
      phase5StudentCookie: cookieJars.get("phase5-learner"),
      base,
      verificationEmail:browserVerificationEmail,
      verificationPassword:browserVerificationPassword,
      verificationToken:browserVerificationToken,
      restoreStudentEmail,
      restoreStudentPassword,
      studentEmail: "browser-learner@example.test",
      studentPassword: "browser-fixture-test-password",
      teacherCookie: cookieJars.get("teacher"),
      adminCookie: cookieJars.get("admin"),
      parentCookie: cookieJars.get("parent"),
      centerCookie: cookieJars.get("center"),
      studentName: browserStudentName,
      roomName: "Integration SAT Classroom",
      joinCode: room.code,
      quizTitle: browserQuizTitle,
      timedQuizTitle:browserTimedQuizTitle,
      expireClassroomAttempt:async()=>{
        const key=storagePrefix+"academy-attempt:"+room.id+":"+
          browserTimedQuiz.id+":"+browserStudent.user.id;
        assert.ok(values.has(key),"Browser timed quiz must have started.");
        values.set(key,JSON.stringify(new Date(Date.now()-65_000).toISOString()));
      },
      expireCurrentSatModule: async (id) => {
        const key=storagePrefix+"mock-exam:"+id;
        const session=JSON.parse(values.get(key)??"null");
        assert.ok(session && session.moduleIndex===0,
          "SAT retry fixture must start in Reading module 1.");
        // Advance only the isolated server fixture's clock; no actual
        // student's exam or external data is modified.
        session.moduleStartedAt=new Date(Date.now()-40*60*1000).toISOString();
        values.set(key,JSON.stringify(session));
      },
      expireCurrentSatBreak: async (id) => {
        const key=storagePrefix+"mock-exam:"+id;
        const session=JSON.parse(values.get(key)??"null");
        assert.ok(session && session.moduleIndex===2 && session.breakUntil,
          "The SAT Math fixture must be paused at the scheduled break.");
        // Move only the isolated test fixture's break clock forward.
        session.breakUntil=new Date(Date.now()-1000).toISOString();
        values.set(key,JSON.stringify(session));
      },
    });
    const diagnosticSnapshot = modelRequests.map(({ progressSnapshot }) =>
      progressSnapshot && JSON.parse(progressSnapshot)).find((snapshot) => snapshot?.latestDiagnostic);
    assert.equal(diagnosticSnapshot.targetScore, 1450);
    assert.deepEqual(diagnosticSnapshot.latestDiagnostic.sections.map(({ section, correct, total }) =>
      [section, correct, total]), [["rw", 8, 8], ["math", 6, 8]]);
    assert.equal(diagnosticSnapshot.recentLoggedTests[0].total, 1350);

  }

  const secondRoomByTeacher = await request("/api/classrooms", {
    method: "POST", user: "teacher", status: 201,
    body: { action: "create", name: "Second group with the same teacher" },
  });
  const roomByNamesake = await request("/api/classrooms", {
    method: "POST", user: "teacher2", status: 201,
    body: { action: "create", name: "Classroom with another Test Teacher" },
  });
  for (const { code } of [secondRoomByTeacher, roomByNamesake]) {
    await request("/api/classrooms", {
      method: "POST", user: "student", body: { action: "join", code },
    });
  }
  const teacherGrouping = new Map((await request("/api/classrooms", { user: "student" })).classrooms
    .map((classroom) => [classroom.id, classroom]));
  assert.equal(teacherGrouping.get(roomByNamesake.id).teacherName, teacherGrouping.get(room.id).teacherName);
  assert.notEqual(teacherGrouping.get(roomByNamesake.id).instructorGroup, studentInstructorGroup);
  assert.equal(teacherGrouping.get(secondRoomByTeacher.id).instructorGroup, studentInstructorGroup);

  await testCommercialIntegration({
    request, registerAccount, adminId, parent, center, base,
    cookieFor: (user) => cookieJars.get(user),
    modelRequestCount: () => modelRequests.length,
  });
  await (await import("./test-phase-1a.mjs")).testPhase1A({request,registerAccount,adminId,adminPassword,values,storagePrefix});
  const { data: workspaceBeforePromotion } = await request("/api/workspace", { user: "student" });
  if (process.env.SAT_BROWSER_TESTS === "1") {
    const { conceptProgress, vocabulary, geometry,...originalRecords } = workspaceBeforePromotion;
    assert.deepEqual(geometry,{shape:"triangle",base:4,height:3,part:"diagonal",step:0,explored:["square"]});
    assert.deepEqual(originalRecords, workspace);
    assert.deepEqual(vocabulary, [], "The browser committed the removal of the final vocabulary card.");
    assert.deepEqual(conceptProgress?.map(({ lessonId, attempts, bestScore }) =>
      [lessonId, attempts, bestScore]), [["sat-probability", 1, 1]]);
  } else {
    assert.deepEqual(workspaceBeforePromotion, workspace);
  }
  await verifyPromotion("student", "student@example.test", "student-test-password", workspaceBeforePromotion);
  if (process.env.SAT_BROWSER_TESTS === "1") {
    // The former API-only run also promoted a pristine workspace without
    // browser-created vocabulary, lesson progress or geometry records.
    const user = "api-promotion";
    const email = "api-promotion@example.test";
    const password = "api-promotion-test-password";
    await registerAccount(user, { name: "Saved Student", email, password, role: "student", preferredExam: "sat" });
    await request("/api/workspace", { user, method: "PUT", body: { data: workspace } });
    assert.deepEqual((await request("/api/workspace", { user })).data, workspace);
    await verifyPromotion(user, email, password, workspace);
  }
  console.log(
    "PASS: per-instructor workspaces, owner-only classrooms, pending approval/rejection, private files and size/type limits, assignments/grading, study data round-trip, tutor contexts, resumable mock modules, duplicate rejection, sessions and admin-approved instructor access (isolated Redis fixture).",
  );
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
  if (["--overviews","--ai-pages","--phase-2","--phase-3","--phase-4","--phase-5","--phase-6","--phase-7","--phase-8-ui"].includes(suite)) {
    // The dedicated worker needs only the primary admin. testPhase2 creates
    // its own learners, teachers, reviewer, centers and classroom records.
    await request("/api/auth/login", {
      method: "POST", user: "admin", body: { email: adminEmail, password: adminPassword },
    });
  } else {
    await runCore();
  }
  if (["--overviews","--ai-pages"].includes(suite)) {
    const { verifyOverviews } = await import("./test-overviews.mjs");
    await verifyOverviews({ request, registerAccount, base, cookieJars, adminId, capturePages: suite === "--ai-pages" });
  }
  if (suite === "--phase-8-ui") {
    await runIsolated("scripts/test-public-ui.mjs", base);
    // Simulate returning users without using the public setter or touching live storage.
    function seedPreference(id, role) {
      const key = storagePrefix + "user:" + id;
      const account = JSON.parse(values.get(key));
      if (role === "student") account.workspaceExperience = "dynamic";
      else account.roleExperiences = { ...account.roleExperiences, [role]: "dynamic" };
      values.set(key, JSON.stringify(account));
      return () => {
        const record = JSON.parse(values.get(key));
        const saved = role === "student" ? record.workspaceExperience : record.roleExperiences[role];
        assert.equal(saved, "dynamic", role + " retained the historical selection");
      };
    }
    await (await import("./phase8-ui.mjs")).verifyUI({base, cookieJars, request, registerAccount, seedPreference});
  }
  if (suite === "--phase-7") {
    const context = {
      request, registerAccount, base, cookieJars, values, storagePrefix, adminId,
      interrupt: (key) => { interruptedAcademicWrite = storagePrefix + key; },
    };
    for (const path of ["/?view=tutor", "/help", "/api/health"]) {
      const response = await fetch(base + path);
      assert.equal(response.status, 200);
      const microphone = path === "/?view=tutor" ? "self" : "";
      assert.equal(response.headers.get("permissions-policy"),
        `camera=(), microphone=(${microphone}), geolocation=(), payment=()`);
      await response.body?.cancel();
    }
    await (await import("./test-student-phase7-browser.mjs")).runStudentPhase7(context);
    // The workshop drafts cite the corrected submissions from this class.
    await (await import("./phase6-teaching.mjs")).runTeaching(context);
    await (await import("./phase7-instructor.mjs")).runInstructor(context);
    await (await import("./phase7-parent-center.mjs")).verifyParentCenter(context);
  }
  if (["--core","--phase-6"].includes(suite)) {
    await (await import("./phase6-academic.mjs")).runAcademic({
      request, registerAccount, base, cookieJars, values, storagePrefix,
      interrupt: (key) => { interruptedAcademicWrite = storagePrefix + key; },
    });
  }
  if (["--core", "--phase-5"].includes(suite)) {
    const phase5 = { request, registerAccount, base, cookieJars, values, storagePrefix, gate:holdFamilyDelivery, emailMessages };
    await (await import("./phase5-center.mjs")).verifyCenter(phase5);
    await (await import("./phase5-family.mjs")).verifyFamily(phase5);
    await (await import("./phase5-communication.mjs")).verifyCommunication(phase5);
    const { verifyAccountSettings } = await import("./test-phase-5.mjs");
    await verifyAccountSettings({request,registerAccount,base,cookieJars,emailMessages,expireSession,
      interruptWrite: () => { failNextAccountWrite = true; }});
    if (process.env.SAT_BROWSER_TESTS === "1") {
      await (await import("./phase5-preview.mjs")).verifyPreview(base);
      const { verifyRoleOnboarding } = await import("./test-onboarding-browser.mjs");
      await verifyRoleOnboarding({ base, registerAccount, request, cookieFor: user => cookieJars.get(user) });
    }
  }
  if (suite === "--phase-2") {
    await (await import("./test-phase-2.mjs")).testPhase2({request,fileRequest,registerAccount,base,cookieJars,values,storagePrefix});
  }
  if (["--phase-2","--phase-3"].includes(suite)) {
    await (await import("./test-phase-3.mjs")).testPhase3({request,registerAccount,base,cookieJars});
  }
  if (["--phase-4","--phase-2"].includes(suite)) {
    await (await import("./test-phase-4.mjs")).testPhase4({request,fileRequest,registerAccount,base,cookieJars,values,storagePrefix});
  }
} catch (error) {
  if (process.env.GITHUB_ACTIONS === "true" && error instanceof Error) {
    const location = error.stack?.match(/\/scripts\/(test-[a-z0-9-]+\.mjs):(\d+):\d+/);
    if (location) {
      // Surface the failing check without publishing fixture request contents.
      const [, file, line] = location;
      console.error(`::error file=scripts/${file},line=${line}::Isolated integration assertion failed here.`);
    }
  }
  console.error(output);
  throw error;
} finally {
  if (app.exitCode === null && app.signalCode === null) {
    const exited = once(app, "exit");
    app.kill("SIGTERM");
    await exited;
  }
  await new Promise((resolve) => fixture.close(resolve));
  await new Promise((resolve) => modelFixture.close(resolve));
  await new Promise((resolve) => emailFixture.close(resolve));
  await paymobFixture.close();
}

// Start with clean accounts and counters. The administrator suite owns a
// separate restartable server for outage, recovery and persistence checks.
async function runIsolated(...args) {
  const worker = spawn(process.execPath, args, { stdio: "inherit" });
  const [code, signal] = await once(worker, "exit");
  assert.equal(code, 0, `Worker ${args[0] === process.argv[1] ? args[1] : args[0]} failed: ${signal ?? code}`);
}
if (suite === "--core") {
  await runIsolated(process.argv[1], "--phase-7");
  // Run once in both the CI split and local --all. The overview fixtures need
  // fresh accounts with role drafts and the tutor provider disabled.
  if (process.env.SAT_BROWSER_TESTS === "1") {
    await runIsolated(process.argv[1], "--overviews");
  }
} else if (suite === "--phase-7") {
  await runIsolated("--experimental-strip-types", "scripts/phase7-admin.mjs");
  console.log("PASS Phase 7 integration across all five workspaces");
}

if (process.env.SAT_BROWSER_TESTS === "1" && suite === "--phase-2") {
  await runIsolated(process.argv[1], "--phase-8-ui");
}
