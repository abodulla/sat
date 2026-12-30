/**
 * Real Chromium acceptance checks against the same isolated Redis fixture
 * used by scripts/test-integration.mjs. No live accounts or production URLs.
 */
import assert from "node:assert/strict";
import { dynamicWorkspaceEnabled } from "../lib/domain/workspace-experience.ts";
import { chromium } from "playwright";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { switchStudentWorkspace } from "./test-student-workspaces-browser.mjs";

async function waitForPageData(page, predicate, argument, message) {
  const deadline=Date.now()+20_000;
  // A Promise is truthy before it settles, so waitForFunction would finish after one request.
  do {
    if (await page.evaluate(predicate,argument)) return;
    await delay(250);
  } while (Date.now()<deadline);
  throw Error(message);
}

async function verifyDiagnosticJourney(page, variant) {
  await switchStudentWorkspace(page, variant);
  const shell = page.locator(`.role-student[data-workspace-variant="${variant}"]`);
  await shell.waitFor();
  const checklist = page.getByRole("list", { name: "First study plan checklist" });
  await checklist.getByText("Optional diagnostic", { exact: true }).waitFor();
  const workspace = () => page.evaluate(async () => {
    const response = await fetch("/api/workspace", { cache: "no-store" });
    if (!response.ok) throw Error(`Workspace read failed (${response.status}).`);
    return (await response.json()).data;
  });
  // Answer autosaves can finish after Submit. Wait for the specific committed
  // change rather than accepting an unrelated, older successful workspace PUT.
  const waitForWrite = matches => page.waitForResponse(response =>
    new URL(response.url()).pathname === "/api/workspace" &&
    response.request().method() === "PUT" && response.ok() &&
    matches(response.request().postDataJSON().data),
  );
  await page.getByRole("button", { name: "Review your study plan", exact:true }).waitFor();
  if (variant === "dynamic")
    await checklist.getByRole("button", { name: /Review goal/ }).press("Enter");
  else
    await page.getByRole("button", { name: "Profile & Settings", exact:true }).click();
  await page.getByLabel("Target SAT score").fill("1450");
  const goalSaved = waitForWrite(data => data.target === 1450);
  await page.getByRole("button", { name: "Save profile", exact: true }).click();
  await goalSaved;
  assert.equal((await workspace()).target, 1450);
  await page.goto("/?view=dashboard");
  await page.getByRole("button", { name: "Set your SAT goal" }).click();
  assert.equal(await page.getByLabel("Target SAT score").inputValue(), "1450");
  await page.goto("/?view=dashboard");
  const questionResponse = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/questions" && url.searchParams.get("view") === "diagnostic" && response.ok();
  });
  await page.getByRole("button", { name: "Start SAT diagnostic", exact: true }).click();
  const { questions } = await (await questionResponse).json();
  assert.equal(questions.length, 16);
  await page.getByRole("heading", { name: "SAT diagnostic in progress" }).waitFor();
  const progress = page.getByRole("progressbar", { name: "Questions answered" });
  assert.equal(await progress.getAttribute("aria-valuenow"), "0");
  await page.getByRole("button", { name: "Question 16, unanswered" }).click();
  assert.equal(await progress.getAttribute("aria-valuenow"), "0", "Navigation alone never counts as an answer");
  await page.getByRole("button", { name: "Submit answers" }).click();
  await page.getByText("Answer all diagnostic questions before submitting. 16 left.").waitFor();
  assert.deepEqual((await workspace()).practices, []);
  const bank = JSON.parse(await readFile(new URL("../lib/content/diagnostic-skills.json", import.meta.url), "utf8"));
  for (const [index, question] of questions.entries()) {
    const { correct } = bank.find(({ id }) => id === question.id);
    await page.locator("button.option").nth(question.category === "Algebra" ? (correct + 1) % 4 : correct).click();
    if (index < questions.length - 1) await page.getByRole("button", { name: "Next", exact: true }).click();
  }
  assert.equal(await progress.getAttribute("aria-valuenow"), "16");
  const diagnosticSaved = waitForWrite(data => data.practices.some(record =>
    record.kind === "diagnostic" && record.total === 16 && record.correct === 14 &&
    questions.every(question => record.questionIds.includes(question.id)),
  ));
  await page.getByRole("button", { name: "Submit answers", exact: true }).click();
  await page.getByRole("heading", { name: "SAT diagnostic results" }).waitFor();
  const summary = page.getByRole("region", { name: "Diagnostic breakdown" });
  await summary.getByRole("row", { name: "Reading & Writing 8 / 8" }).waitFor();
  await summary.getByRole("row", { name: "Math 6 / 8" }).waitFor();
  await summary.getByRole("row", { name: "Algebra 0 / 2" }).waitFor();
  await summary.getByText("Review Algebra", { exact: true }).waitFor();
  await summary.getByText("Full marks in this sample", { exact: true }).waitFor();
  await diagnosticSaved;
  const diagnostic = (await workspace()).practices[0];
  assert.deepEqual([diagnostic.kind, diagnostic.section, diagnostic.correct, diagnostic.total], ["diagnostic", "all", 14, 16]);
  const artifacts = process.env.SAT_TEST_ARTIFACT_DIR;
  if (artifacts) {
    await mkdir(artifacts, { recursive: true });
    await page.screenshot({ path: join(artifacts, `student-diagnostic-${variant}-results.png`) });
  }
  await page.setViewportSize({ width: 320, height: 740 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    "The diagnostic report fits a narrow phone viewport.");
  await summary.getByRole("row", { name: "Algebra 0 / 2" }).waitFor();
  if (artifacts) await page.screenshot({ path: join(artifacts, `student-diagnostic-${variant}-mobile.png`) });
  await page.setViewportSize({ width: 1440, height: 900 });

  // Reopen the saved report after interruption. No new question draw or task
  // should be needed, and the learner can reach availability by keyboard.
  await page.goto("/?view=dashboard");
  await page.reload();
  await shell.waitFor();
  await checklist.getByRole("button", {name: /Diagnostic · 14 of 16 correct · Review answers/}).press("Enter");
  await page.getByRole("button", { name: "Build my study plan" }).press("Enter");
  await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Plan setup");
  const planner = page.getByRole("region", { name: "Adaptive study planner" });
  const latest = planner.getByRole("complementary", { name: "Latest diagnostic" });
  await latest.getByText("Latest diagnostic · 14 of 16 correct", {exact:true}).waitFor();
  await latest.getByText(/Review Algebra/).waitFor();
  const weekday = new Date().toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
  await planner.getByRole("spinbutton", { name: weekday, exact: true }).fill("45");
  const dayIndex = new Date().getUTCDay();
  const availabilitySaved = waitForWrite(data => data.studyPreferences?.weekdayMinutes[dayIndex] === 45);
  await planner.getByRole("button", { name: "Save availability" }).click();
  await availabilitySaved;
  await planner.getByRole("button", { name: "Generate my plan", exact: true }).click();
  await planner.getByRole("region", { name: "First proposed activity" }).getByText(/Start with Practice Algebra/).waitFor();
  await planner.getByText("0% correct across 2 reviewed questions.", { exact: true }).first().waitFor();
  assert.deepEqual((await workspace()).tasks, []);
  // Generating the preview can still be saving availability. Wait for the task write itself.
  const planSaved = page.waitForResponse(response =>
    new URL(response.url()).pathname === "/api/workspace" && response.request().method() === "PUT" &&
    response.ok() && response.request().postDataJSON().data.tasks.some(task => task.generatedPlan),
  );
  await planner.getByRole("button", { name: "Apply study plan", exact: true }).click();
  await planSaved;
  const today = new Date().toISOString().slice(0, 10);
  const todayTasks = (await workspace()).tasks.filter(({ scheduledFor }) => scheduledFor === today);
  assert.equal(todayTasks[0].category, "Algebra");
  assert.equal(new Set(todayTasks.map(({ category }) => category)).size, todayTasks.length);
  await page.getByRole("button", { name: "Open study calendar" }).click();
  await page.getByRole("heading", { name: "Study calendar", exact: true }).waitFor();
  const taskSaved = waitForWrite(data => data.tasks.some(task => task.id === todayTasks[0].id && task.done));
  await page.getByRole("checkbox", { name: "Complete: Practice Algebra", exact: true }).check();
  await taskSaved;
  assert.equal((await workspace()).tasks.find(({ id }) => id === todayTasks[0].id).done, true);

  await page.goto("/?view=history");
  const session = page.getByRole("row", { name: /SAT diagnostic/ });
  await session.getByRole("button", { name: "Answers" }).click();
  await page.getByRole("heading", { name: "SAT diagnostic results" }).waitFor();
  await page.goto("/?view=history");
  await page.getByRole("button", { name: "Log a score", exact: true }).click();
  await page.getByLabel("Reading & Writing (200–800)").fill("640");
  await page.getByLabel("Math (200–800)").fill("710");
  const scoreSaved = waitForWrite(data => data.tests.some(test => test.rw === 640 && test.math === 710));
  await page.getByRole("button", { name: "Save test result" }).click();
  await scoreSaved;
  await page.goto("/?view=insights");
  const diagnosticAnalytics=page.locator(".student-analytics");
  await diagnosticAnalytics.getByRole("img",{name:"88% correct, 14 correct and 2 missed",exact:true}).waitFor();
  const accuracyChartData=diagnosticAnalytics.getByRole("region",{name:"Accuracy trend",exact:true}).locator(".analytics-trend__data");
  const scoreChartData=diagnosticAnalytics.getByRole("region",{name:"Logged SAT score history",exact:true}).locator(".analytics-trend__data");
  for(const disclosure of [accuracyChartData,scoreChartData]){
    const summary=disclosure.locator("summary");
    const arrow=summary.locator("svg");
    await summary.waitFor();
    const dimensions=await arrow.boundingBox();
    assert.ok(dimensions&&dimensions.width<=17&&dimensions.height<=17,"Chart data arrow must remain icon-sized rather than filling the chart width.");
    await summary.click();
    assert.equal(await disclosure.evaluate(el=>el.open),true);
    await summary.click();
    assert.equal(await disclosure.evaluate(el=>el.open),false);
  }
  await scoreChartData.locator("summary").click();
  await scoreChartData.getByText("1350",{exact:true}).waitFor();
  await page.setViewportSize({width:320,height:740});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Analytics fits a narrow phone viewport.");
  await page.setViewportSize({width:1440,height:900});
  await page.goto("/?view=dashboard");
  await shell.waitFor();
  await page.getByRole("button", { name: "Set up focused practice" }).waitFor();
  assert.equal(await checklist.count(), 0, "Scheduled tasks replace the first-use checklist");
  await page.getByRole("button", { name: "Set up focused practice" }).click();
  assert.equal(await page.getByRole("combobox", { name: "Topic", exact: true }).inputValue(), "Algebra");
  await page.getByRole("button", { name: "Math", exact: true, pressed: true }).waitFor();
  await page.goto("/?view=agent");
  await page.getByRole("button", { name: /Explain my SAT diagnostic/ }).click();
  await page.getByText("I read your saved SAT progress. Approve the drafted task to add it to your plan.", { exact: true }).waitFor();
  console.log("PASS: " + variant + " verified student onboarding, SAT diagnostic, personalized plan, calendar completion, saved score reports and model-fixture diagnostic context.");
}

export async function runSatBrowserAcceptance({
  base, studentEmail, studentPassword, restoreStudentEmail, restoreStudentPassword,
  teacherCookie, adminCookie, parentCookie, centerCookie, studentName, roomName, joinCode, quizTitle,
  timedQuizTitle,expireClassroomAttempt,expireCurrentSatModule,expireCurrentSatBreak,
  verificationEmail,verificationPassword,verificationToken,phase5StudentCookie,
}) {
  const browser = await chromium.launch({ headless: true });
  const contexts = [];
  const issues = [];
  assert.ok(verificationEmail&&verificationPassword&&verificationToken);
  const verificationContext=await browser.newContext({
    baseURL:base,viewport:{width:1440,height:900},timezoneId:"UTC",
  });
  contexts.push(verificationContext);
  const verificationPage=await verificationContext.newPage();
  verificationPage.on("pageerror",error=>issues.push(error.message));
  await verificationPage.goto(`/?entry=verify#token=${encodeURIComponent(verificationToken)}`,
    {waitUntil:"domcontentloaded"});
  await verificationPage.getByRole("heading",{name:"Email verified"}).waitFor({timeout:15000});
  await verificationPage.getByRole("button",{name:"Continue to sign in"}).click();
  await verificationPage.getByLabel("Email address").fill(verificationEmail);
  await verificationPage.locator("#auth-password").fill(verificationPassword);
  await verificationPage.getByRole("button",{name:"Sign in",exact:true}).click();
  await verificationPage.getByRole("button",{name:"My Classrooms",exact:true}).waitFor();
  const openAccount = async (cookie, role="student", timezoneId) => {
    assert.match(cookie ?? "", /^sat_session_next=/);
    const [name, value] = cookie.split(";")[0].split("=");
    const context = await browser.newContext({
      baseURL: base, timezoneId, viewport: { width: 1440, height: 900 },
    });
    contexts.push(context);
    await context.addCookies([{ name, value, url: base, httpOnly: true, sameSite: "Lax" }]);
    const page = await context.newPage();
    page.on("pageerror", error => issues.push(error.message));
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const landingDestination = role==="admin" ? "User Management"
      : role==="parent" ? "My Children"
      : role==="center" ? "Instructors" : "My Classrooms";
    await page.getByRole("button", { name: landingDestination, exact: true }).first().waitFor();
    return page;
  };
  const openStudentViaLogin = async (email=studentEmail,password=studentPassword) => {
    const context = await browser.newContext({
      baseURL: base, viewport: { width: 1440, height: 900 },
    });
    contexts.push(context);
    const page = await context.newPage();
    page.on("pageerror", error => issues.push(error.message));
    // The V2 public homepage is a first-class route; sign-in is deep-linked.
    await page.goto("/?entry=login", { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "Welcome back" }).waitFor();
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password",{exact:true}).fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByRole("button", { name: "My Classrooms", exact: true }).waitFor();
    return page;
  };
  const resolveProtectedCloudCopy=async page=>{
    const banner=page.getByRole("alert",{name:"Saved work needs attention"});
    if(!(await banner.isVisible()))return false;
    // The browser may have a newer local draft than the general cloud
    // workspace, even though the exam service has already saved its answer.
    // Verify the explicit safe-recovery route; never silently discard it.
    const downloadPromise=page.waitForEvent("download");
    await banner.getByRole("button",{name:"Download unsaved copy"}).click();
    const download=await downloadPromise;
    assert.equal(download.suggestedFilename(),"sat-studio-unsaved-recovery.json");
    const recoveryNetwork=[];
    page.on("response",response=>{
      if(response.url().includes("/api/workspace"))
        recoveryNetwork.push(response.request().method()+" "+
          response.status()+" "+new URL(response.url()).pathname);
    });
    // Cancel must preserve the unsynced copy; only explicit acceptance may
    // replace it with the server's latest confirmed workspace.
    page.once("dialog",dialog=>{void dialog.dismiss();});
    await banner.getByRole("button",{name:"Load latest saved version"}).click();
    assert.ok(await banner.isVisible(),
      "Declining recovery must preserve the unsynced browser copy.");
    page.once("dialog",dialog=>{void dialog.accept();});
    await banner.getByRole("button",{name:"Load latest saved version"}).click();
    try {
      await banner.waitFor({state:"hidden",timeout:9000});
    } catch {
      const notices=await page.locator(".notice,[role=alert],.toast").allTextContents();
      throw Error("Cloud recovery did not clear after selecting latest version. "+
        "Notices: "+JSON.stringify(notices.slice(0,5))+
        " Network: "+JSON.stringify(recoveryNetwork.slice(-10)));
    }
    return true;
  };
  const navigateToClassrooms = async page => {
    await page.getByRole("button", { name: "My Classrooms", exact: true }).click();
    await page.locator(".hybrid-classroom-directory").waitFor();
  };
  const openRoom = async page => {
    const room = page.locator(".hybrid-classroom-card").filter({hasText:roomName})
      .getByRole("button",{name:/Open classroom|Manage classroom/});
    await room.waitFor();
    await room.click();
    await page.getByRole("heading",{name:/Assignments & quizzes|Student approval requests/}).waitFor();
  };

  try {
    await verifyDiagnosticJourney(verificationPage, "ai");
    await verificationContext.close();
    const secondLearner = await openAccount(phase5StudentCookie, "student", "UTC");
    await secondLearner.emulateMedia({ reducedMotion: "reduce" });
    const alternateMode = dynamicWorkspaceEnabled ? "dynamic" : "ai";
    await verifyDiagnosticJourney(secondLearner, alternateMode);
    await secondLearner.context().close();
    // Verify the same Hybrid identity experience that visitors reach from
    // the public homepage. Do not create real accounts in this UI smoke test.
    const onboardingContext=await browser.newContext({
      baseURL:base,viewport:{width:1440,height:900},
    });
    contexts.push(onboardingContext);
    const onboarding=await onboardingContext.newPage();
    onboarding.on("pageerror",error=>issues.push(error.message));
    await onboarding.goto("/",{waitUntil:"domcontentloaded"});
    await onboarding.getByRole("banner").getByRole("button",{name:"Sign in",exact:true}).click();
    await onboarding.getByRole("heading",{name:"Welcome back"}).waitFor();
    await onboarding.getByRole("button",{name:"Forgot password?"}).click();
    await onboarding.getByRole("heading",{name:"Reset your password"}).waitFor();
    await onboarding.getByLabel("Email address").waitFor();
    await onboarding.getByRole("button",{name:"Back to sign in"}).click();
    await onboarding.getByRole("heading",{name:"Welcome back"}).waitFor();
    await onboarding.getByRole("button",{name:"Create account",exact:true}).click();
    await onboarding.getByRole("heading",{name:"Create your account"}).waitFor();
    await onboarding.getByLabel("Private invitation link").fill(base+"/?entry=register#invite="+"a".repeat(64));
    await onboarding.getByLabel("Email address").fill("presenter@example.test");
    await onboarding.locator("#auth-password").fill("isolated-test-password");
    await onboarding.getByLabel("Confirm password").fill("isolated-test-password");
    await onboarding.getByRole("button",{name:"Continue"}).click();
    await onboarding.getByRole("heading",{name:"Choose your role"}).waitFor();
    assert.equal(await onboarding.locator(".hybrid-auth-role-option").count(),4);
    for(const role of ["Parent","Learning center","Tutor","Instructor"]){
      await onboarding.getByRole("button",{name:role,exact:true}).click();
      const teaching=role==="Tutor"||role==="Instructor";
      if(teaching) await onboarding.getByText(/instructor access request/i).first().waitFor();
      await onboarding.getByRole("button",{name:"Continue"}).click();
      await onboarding.getByRole("heading",{name:"Your profile",exact:true}).waitFor();
      const name=onboarding.getByLabel(role==="Learning center"?"Learning center name":"Full name");
      await name.waitFor();
      if(teaching){
        await name.fill("SAT Studio Demo Instructor");
        await onboarding.getByRole("button",{name:"Continue"}).click();
        await onboarding.getByRole("heading",{name:"Prepare your teaching workspace.",exact:true}).waitFor();
        await onboarding.getByRole("checkbox",{name:"I understand that instructor access requires approval.",exact:true}).check();
        await onboarding.getByRole("button",{name:"Previous"}).click();
        await name.waitFor();
      }
      await onboarding.getByRole("button",{name:"Previous"}).click();
    }
    await onboarding.getByRole("button",{name:"Sign in",exact:true}).click();
    await onboarding.getByRole("heading",{name:"Welcome back"}).waitFor();

    await onboardingContext.close();
    const student = await openStudentViaLogin();
    const workspaceWrites=[];
    student.on("request",request=>{
      if(request.method()!=="PUT" ||
        new URL(request.url()).pathname!=="/api/workspace")return;
      try{
        const data=JSON.parse(request.postData()??"{}");
        workspaceWrites.push({
          hasActiveExam:Boolean(data.data?.activeExam),
          count:Object.keys(data.data?.activeExam?.answers??{}).length,
          practices:data.data?.practices?.length??0,
          expectedRevision:Boolean(data.expectedRevision),
        });
      }catch{}
    });
    // Student's account tools may be collapsed in the organized Hybrid sidebar.
    async function openDigitalSatExams(page){
      const roleLayout = page.locator(".role-layout.role-student");
      await roleLayout.waitFor();
      if (await roleLayout.getAttribute("data-workspace-variant") === "dynamic") {
        if (await roleLayout.getAttribute("data-page") !== "exams") {
          await page.keyboard.press("Control+k");
          const palette = page.getByRole("dialog", { name: "Quick navigation", exact: true });
          await palette.getByRole("searchbox").fill("SAT Exams");
          await palette.getByRole("button", { name: "SAT Exams", exact: true }).click();
        }
        await page.locator('.role-layout[data-page="exams"]').waitFor();
        return;
      }
      // A restored attempt may already be in focus mode with no sidebar.
      // Wait for either an active examination or an accessible exam destination.
      await page.waitForFunction(()=>{
        const active=document.querySelector(".exam-active-header");
        if(active&&active.getClientRects().length>0)return true;
        const nav=[...document.querySelectorAll(".sidebar .nav-btn")].find(
          button=>button.textContent?.trim()==="SAT Exams");
        return Boolean(nav&&nav.getClientRects().length>0);
      },null,{timeout:20000,polling:200});
      if(await page.locator(".exam-active-header").isVisible())return;
      await page.getByRole("button",{name:"SAT Exams",exact:true}).click();
    }
    async function openStudentSettings(page){
      const group=page.getByRole("button",{name:"PERSONAL",exact:true});
      if(await group.getAttribute("aria-expanded")==="false")await group.click();
      await page.getByRole("button",{name:"Profile & Settings",exact:true}).click();
    }
    const teacher = await openAccount(teacherCookie);
    const admin = await openAccount(adminCookie,"admin");
    const parent = await openAccount(parentCookie,"parent");
    const center = await openAccount(centerCookie,"center");
    await student.getByRole("heading",{name:"Student overview",exact:true}).waitFor();
    await teacher.locator(".teaching-banner").waitFor();
    await admin.getByRole("heading",{name:"Platform control center"}).waitFor();
    await student.getByRole("heading",{name:"Your next focus"}).waitFor();
    assert.equal(await student.getByRole("heading",{name:"Your SAT workflow"}).count(),0,
      "The redundant numbered student workflow card should stay removed.");
    await teacher.getByRole("heading",{name:"Instructor overview"}).waitFor();
    if (process.env.SAT_TEST_ARTIFACT_DIR)
      await teacher.screenshot({path: join(process.env.SAT_TEST_ARTIFACT_DIR, "teaching-overview.png")});
    await admin.getByRole("heading",{name:"Administration workflow"}).waitFor();
    const parentNav = parent.getByRole("navigation",{name:"Main navigation"});
    const centerNav = center.getByRole("navigation",{name:"Main navigation"});
    await parent.locator(".hybrid-workspace-card").getByText("Parent workspace",{exact:true}).waitFor();
    await center.locator(".hybrid-workspace-card").getByText("Learning center workspace",{exact:true}).waitFor();
    await parentNav.getByRole("button",{name:"My Children",exact:true}).waitFor();
    await parentNav.getByRole("button",{name:"Child Progress",exact:true}).waitFor();
    assert.equal(await parentNav.getByRole("button",{name:"My Classrooms",exact:true}).count(),0,
      "Parent navigation must not expose classroom management.");
    assert.equal(await parentNav.getByRole("button",{name:"User Management",exact:true}).count(),0,
      "Parent navigation must not expose administrator tools.");
    await parentNav.getByRole("button",{name:"Child Progress",exact:true}).click();
    await parent.locator(".role-operation-header h2").getByText("Child Progress",{exact:true}).waitFor();
    await centerNav.getByRole("button",{name:"Instructors",exact:true}).waitFor();
    await centerNav.getByRole("button",{name:"Center Performance",exact:true}).waitFor();
    assert.equal(await centerNav.getByRole("button",{name:"My Classrooms",exact:true}).count(),0,
      "Center navigation must not expose instructor-owned classroom management.");
    assert.equal(await centerNav.getByRole("button",{name:"User Management",exact:true}).count(),0,
      "Center navigation must not expose administrator tools.");
    const parentRoutes = [
      ["My Children","My Children"],
      ["Child Progress","Child Progress"],
      ["Study Calendar","Study Calendar"],
      ["Assignment Overview","Assignment Overview"],
      ["Notifications","Family Notifications"],
    ];
    for (const [label,heading] of parentRoutes) {
      await parentNav.getByRole("button",{name:label,exact:true}).click();
      await parent.locator(".role-operation-header h2").getByText(heading,{exact:true}).waitFor();
    }
    const centerRoutes = [
      ["Instructors","Instructors"],
      ["Students & Relationships","Enrollment and access"],
      ["Center Classrooms","Center Classrooms"],
      ["Center Performance","Center Performance"],
      ["Calendar","Center Calendar"],
      ["Reports","Center Reports"],
      ["Notifications","Notifications"],
    ];
    for (const [label,heading] of centerRoutes) {
      await centerNav.getByRole("button",{name:label,exact:true}).click();
      await center.locator(".role-operation-header h2").getByText(heading,{exact:true}).waitFor();
    }
    await parent.setViewportSize({width:390,height:844});
    await center.setViewportSize({width:390,height:844});
    await parent.getByRole("button",{name:"Open navigation"}).waitFor();
    await center.getByRole("button",{name:"Open navigation"}).waitFor();
    assert.equal(await parent.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,
      "Parent workspace screens must not introduce horizontal overflow at 390px.");
    assert.equal(await center.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,
      "Learning-center screens must not introduce horizontal overflow at 390px.");
    await Promise.all([parent.context().close(), center.context().close()]);
    const studentNav=student.getByRole("navigation",{name:"Main navigation"});
    const studentRouteGroups = [
      {group:"LEARNING",labels:["Overview","SAT Exams","Practice","Question Bank","Lessons","Vocabulary","SAT Resources"]},
      {group:"MY PROGRESS",labels:["Mistake-to-Mastery","Analytics","Score Progress","Study Planner","Calendar","Saved Questions"]},
      {group:"MY CLASSROOM",labels:["My Classrooms","Assignments","My Teachers","Messages"]},
      {group:"PERSONAL",labels:["AI Study Tutor","AI Study Agent","Notifications","Parent Connections","Plans & Billing","Profile & Settings"]},
    ];
    for (const section of studentRouteGroups) {
      const groupButton=studentNav.getByRole("button",{name:section.group,exact:true});
      if(await groupButton.getAttribute("aria-expanded")==="false") await groupButton.click();
      for (const label of section.labels) {
        await studentNav.getByRole("button",{name:label,exact:true}).click();
        const main=student.locator("#workspace-main-content");
        await main.locator("h1,h2,h3").first().waitFor({timeout:15000});
        assert.ok((await main.innerText()).trim().length>20,
          "Student destination must render its own useful screen: "+label);
      }
    }
    const learningGroup=studentNav.getByRole("button",{name:"LEARNING",exact:true});
    if(await learningGroup.getAttribute("aria-expanded")==="false") await learningGroup.click();
    await studentNav.getByRole("button",{name:"Overview",exact:true}).click();
    await student.setViewportSize({width:390,height:844});
    assert.ok(await student.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),
      "Student workspace navigation screens must not cause horizontal overflow at 390px.");
    await student.setViewportSize({width:1440,height:900});
    const classroomGroupForRouteSmoke=studentNav.getByRole("button",{name:"MY CLASSROOM",exact:true});
    if(await classroomGroupForRouteSmoke.getAttribute("aria-expanded")==="false") await classroomGroupForRouteSmoke.click();
    // The approved prototype uses direct working pages, not a numbered stepper.
    await studentNav.getByRole("button",{name:"Assignments",exact:true}).click();
    await student.locator("[data-student-assignments-page]").getByRole("heading",{name:"My Assignments",exact:true}).waitFor();
    await studentNav.getByRole("button",{name:"Overview",exact:true}).click();
    const teacherNav=teacher.getByRole("navigation",{name:"Main navigation"});
    const adminNav=admin.getByRole("navigation",{name:"Main navigation"});
    // Dedicated role pages contain real features, not decorative step links.
    await teacherNav.getByRole("button",{name:"My Students",exact:true}).click();
    await teacher.locator(".role-operation-header h2").getByText("My Students").waitFor();
    await teacherNav.getByRole("button",{name:"Question Bank Builder",exact:true}).click();
    await teacher.getByRole("region",{name:"Teacher reusable question bank"}).waitFor();

    // A bank selection and classroom context survive the trip through the directory and teaching tools.
    await teacher.getByRole("button", {name: "Use in next quiz"}).first().click();
    await teacher.getByRole("button", {name: "Choose a classroom", exact: true}).click();
    await teacher.getByRole("combobox", {name: "Teaching classroom", exact: true}).waitFor();
    await navigateToClassrooms(teacher);
    await teacher.locator(".teaching-banner").getByRole("button", {name: "Create classroom"}).click();
    const newRoomName = "Reading and Writing Workshop";
    await teacher.getByLabel("Classroom name", {exact: true}).fill(newRoomName);
    await teacher.getByRole("button", {name: "Create class", exact: true}).click();
    await teacher.locator(".room-masthead").getByRole("heading", {name: newRoomName}).waitFor();
    assert.match(await teacher.locator(".room-invite strong").innerText(), /^[A-F0-9]{10}$/);
    if (process.env.SAT_TEST_ARTIFACT_DIR)
      await teacher.screenshot({path: join(process.env.SAT_TEST_ARTIFACT_DIR, "teaching-room.png")});
    await navigateToClassrooms(teacher);
    const searchRooms = teacher.getByRole("searchbox", {name: "Search classrooms"});
    await searchRooms.fill("no fixture matches this");
    await teacher.getByRole("heading", {name: "No matching classrooms"}).waitFor();
    await teacher.getByRole("button", {name: "Clear filters", exact: true}).click();
    await teacher.getByRole("heading", {name: newRoomName}).waitFor();
    await teacherNav.getByRole("button", {name:"Assignments & Quizzes",exact:true}).click();
    await teacher.getByRole("button", {name:"Create assignment",exact:true}).waitFor();
    assert.equal(await teacher.locator("#role-classroom-selection option:checked").innerText(), newRoomName);
    await teacher.getByRole("button", {name:"Create assignment",exact:true}).click();
    const composer = teacher.locator("#classroom-activities");
    await composer.getByText(/1 saved questions? selected/).waitFor();
    await composer.getByLabel("Title", {exact: true}).fill("Reading workshop practice");
    const sections = teacher.getByRole("navigation", {name: "Classroom sections"});
    await sections.getByRole("link", {name: "Calendar", exact: true}).click();
    await sections.getByRole("link", {name: "Assignments", exact: true}).click();
    assert.equal(await composer.getByLabel("Title", {exact: true}).inputValue(), "Reading workshop practice");
    await composer.getByLabel(/I confirm these questions are original/).check();
    await composer.getByRole("button", {name: "Publish to class"}).click();
    await composer.getByRole("heading", {name: "Reading workshop practice"}).waitFor();

    // Route-smoke every remaining instructor destination. These checks ensure
    // each sidebar item opens its own screen rather than a blank/fallback view.
    const instructorRouteChecks = [
      {label:"My Classrooms", heading:"My Classrooms"},
      {label:"Assignments & Quizzes", heading:"Assignments & Quizzes"},
      {label:"Lesson Materials", heading:"Lesson Materials"},
      {label:"Gradebook", heading:"Gradebook"},
      {label:"Feedback", heading:"Feedback & Rubrics"},
      {label:"Class Analytics", heading:"Class Analytics"},
      {label:"Sessions & Calendar", heading:"Sessions & Calendar"},
      {label:"Messages", heading:"Classroom Messages"},
      {label:"Center Invitations", heading:"Center Invitations"},
    ];
    for (const route of instructorRouteChecks) {
      await teacherNav.getByRole("button",{name:route.label,exact:true}).click();
      await teacher.locator("#workspace-main-content").getByRole("heading",{
        name:route.heading,exact:true,
      }).waitFor({timeout:15000});
    }
    await teacher.setViewportSize({width:390,height:844});
    const instructorMobileWidths = await teacher.evaluate(()=>({
      viewport:window.innerWidth,
      document:document.documentElement.scrollWidth,
    }));
    assert.ok(instructorMobileWidths.document<=instructorMobileWidths.viewport+2,
      "Instructor workspace should not overflow horizontally at 390px: "+
      JSON.stringify(instructorMobileWidths));
    await teacher.setViewportSize({width:1440,height:900});
    await teacherNav.getByRole("button",{name:"Overview",exact:true}).click();
    // Route-smoke every administrator destination. Informational pages must
    // state their real integration status rather than implying live operations.
    const adminRouteChecks = [
      {label:"Role Permissions", heading:"Role Permissions"},
      {label:"Staff Approvals", heading:"Staff Approvals"},
      {label:"Learning Centers", heading:"Learning Centers"},
      {label:"Classroom Directory", heading:"Classroom Directory"},
      {label:"Content Governance", heading:"Content Governance"},
      {label:"Security Center", heading:"Security Center"},
      {label:"Permission Activity", heading:"Permission Activity"},
      {label:"Database Reliability", heading:"Database Reliability", panelHeading:"Storage reliability checks"},
      {label:"Backup & Recovery", heading:"Backup & Recovery", panelHeading:"Workspace recovery readiness"},
      {label:"Platform Analytics", heading:"Platform Analytics", panelHeading:"Platform overview"},
      {label:"Integrations", heading:"Integrations", panelHeading:"External service configuration"},
      {label:"User Management", heading:"Registered accounts"},
    ];
    for (const route of adminRouteChecks) {
      await adminNav.getByRole("button",{name:route.label,exact:true}).click();
      await admin.locator("#workspace-main-content").getByRole("heading",{
        name:route.heading,exact:true,
      }).waitFor({timeout:15000});
      if (route.panelHeading) {
        await admin.locator("#workspace-main-content").getByRole("heading",{
          name:route.panelHeading,exact:true,
        }).waitFor({timeout:15000});
      }
      if (route.label === "Database Reliability") {
        const panel = admin.getByRole("region", { name: "Database reliability diagnostics" });
        assert.equal(await panel.getByRole("heading", { name: "Probe results" }).count(), 0);
        await panel.getByRole("button", { name: "Run probe" }).click();
        await panel.getByRole("heading", { name: "Probe results" }).waitFor();
        await panel.getByText("Temporary probe cleaned up", { exact: true }).waitFor();
      }
    }
    await admin.setViewportSize({width:390,height:844});
    const adminMobileWidths = await admin.evaluate(()=>({
      viewport:window.innerWidth,
      document:document.documentElement.scrollWidth,
    }));
    assert.ok(adminMobileWidths.document<=adminMobileWidths.viewport+2,
      "Admin workspace should not overflow horizontally at 390px: "+
      JSON.stringify(adminMobileWidths));
    await admin.setViewportSize({width:1440,height:900});
    await adminNav.getByRole("button",{name:"Overview",exact:true}).click();
    assert.equal(await studentNav.getByRole("button",{name:"User Management"}).count(),0);
    assert.equal(await teacherNav.getByRole("button",{name:"User Management"}).count(),0);
    assert.equal(await adminNav.getByRole("button",{name:"Classrooms"}).count(),0);
    await adminNav.getByRole("button",{name:"User Management"}).click();
    await admin.getByRole("heading",{name:"Registered accounts"}).waitFor();
    await admin.getByLabel("Registered email").fill("teacher@example.test");
    await admin.getByRole("button",{name:"Find user"}).click();
    await admin.getByText("Role: student → instructor").waitFor();
    // Role elevations must be reviewed, not applied from an accidental
    // dropdown change. Cancelling leaves the instructor unchanged.
    await admin.getByLabel("Account role").selectOption("admin");
    await admin.getByRole("button",{name:"Review role change"}).click();
    const roleCheckpoint=admin.getByRole("region",{name:"Review account role change"});
    await roleCheckpoint.getByText("Review permission change").waitFor();
    const confirmRole=roleCheckpoint.getByRole("button",{name:"Confirm role change"});
    assert.equal(await confirmRole.isDisabled(),true);
    await roleCheckpoint.getByLabel("Type APPROVE to confirm this change").fill("APPROVE");
    assert.equal(await confirmRole.isDisabled(),true, "A typed confirmation still needs a reason.");
    await roleCheckpoint.getByLabel("Reason for change").fill("Reviewing a proposed staff assignment");
    assert.equal(await confirmRole.isEnabled(),true);
    await roleCheckpoint.getByRole("button",{name:"Cancel review"}).click();
    assert.equal(await admin.getByLabel("Account role").inputValue(),"instructor");
    assert.equal((await admin.evaluate(async()=>{
      const r=await fetch("/api/admin/users?email=teacher@example.test",{headers:{"X-SAT-Request":"1"}});
      return (await r.json()).user?.role;
    })),"instructor","Cancelled role reviews must not mutate server permissions.");

    await admin.context().close();
    console.log("PASS: Role navigation, instructor classroom creation and cancelled administrative changes.");

    // A student first requests to join; only the owner can approve them.
    await navigateToClassrooms(student);
    const studentDirectoryHeader=student.locator("[data-student-classrooms-header]");
    await studentDirectoryHeader.waitFor();
    assert.equal(await student.locator(".teaching-banner").count(),0,"Student classrooms must not inherit the instructor's decorative banner.");
    assert.equal(await studentDirectoryHeader.evaluate(node=>getComputedStyle(node).backgroundImage),"none","Student classroom directory header must not have a decorative background image.");
    await studentDirectoryHeader.getByRole("button", {name: "Join classroom"}).click();
    await student.getByPlaceholder("A1B2C3D4E5").fill(joinCode);
    await student.getByRole("button", { name: "Request to join" }).click();
    await student.getByText("Awaiting approval").first().waitFor();
    const pendingRoomCard = student.locator(".hybrid-classroom-card").filter({hasText:roomName});
    await pendingRoomCard.getByText("Awaiting approval",{exact:true}).waitFor();
    assert.equal(await pendingRoomCard.getByRole("button",{name:"Open classroom"}).count(),0,"Pending enrollment must not expose classroom entry.");
    assert.equal(await pendingRoomCard.getByRole("progressbar").count(),0,"Pending enrollment must not display private activity progress.");

    await navigateToClassrooms(teacher);
    await openRoom(teacher);
    // Instructor tabs may edit the same reusable question concurrently.
    // The older editor must show a visible conflict, retain its draft and
    // never overwrite the newer question in the private teacher bank.
    await teacher.getByRole("navigation", {name:"Classroom sections"}).getByRole("link", {name:"Question bank"}).click();
    const teacherBank=teacher.getByRole("region",{name:"Teacher reusable question bank"});
    await teacherBank.getByRole("button",{name:"Edit",exact:true}).first().waitFor();
    await teacherBank.getByRole("button",{name:"Edit",exact:true}).first().click();
    const questionPrompt=teacherBank.getByLabel("Question prompt");
    const unsavedDraft="Stale teacher draft should stay visible until reviewed.";
    await questionPrompt.fill(unsavedDraft);
    const remoteEdit=await teacher.evaluate(async()=>{
      const read=await fetch("/api/question-bank",{headers:{"X-SAT-Request":"1"},cache:"no-store"});
      if(!read.ok)throw Error("Question bank unavailable.");
      const original=(await read.json()).questions[0];
      const response=await fetch("/api/question-bank",{
        method:"POST",credentials:"same-origin",
        headers:{"X-SAT-Request":"1","Content-Type":"application/json"},
        body:JSON.stringify({...original,action:"update",id:original.id,
          expectedVersion:original.version,
          prompt:"Updated from another teacher tab while the first form was open."}),
      });
      const result=await response.json();
      if(!response.ok)throw Error(result.error||"Remote teacher edit failed.");
      return result.question;
    });
    await teacherBank.getByRole("button",{name:"Save new version"}).click();
    await teacherBank.getByRole("alert").getByText(
      "This question changed in another tab or device.",{exact:false},
    ).waitFor();
    assert.equal(await questionPrompt.inputValue(),unsavedDraft,
      "Stale save failures must preserve unsaved instructor question text.");
    assert.equal(await teacherBank.getByRole("button",{name:"Save new version"}).isDisabled(),true);
    teacher.once("dialog",dialog=>{void dialog.accept();});
    await teacherBank.getByRole("button",{name:"Discard draft and reload latest"}).click();
    await teacherBank.getByText("Editing version "+remoteEdit.version).waitFor();
    assert.equal(await questionPrompt.inputValue(),remoteEdit.prompt,
      "An explicit refresh must load the latest version.");
    await teacherBank.getByRole("button",{name:"Cancel",exact:true}).click();
    const classroomSections=teacher.getByRole("navigation",{name:"Classroom sections"});
    assert.equal(await classroomSections.getByRole("link",{name:"Assignments"}).getAttribute("href"),
      "#classroom-activities");
    assert.equal(await classroomSections.getByRole("link",{name:"Gradebook"}).getAttribute("href"),
      "#classroom-gradebook");
    await classroomSections.getByRole("link", {name:/Enrollment/}).click();
    await teacher.getByRole("button", { name: "Approve " + studentName }).click();
    await teacher.getByText("No pending requests.").waitFor();

    // Private messaging is a two-account workflow, not only a unit-tested API.
    await classroomSections.getByRole("link", {name:"Messages"}).click();
    const instructorMessages=teacher.locator("section.card").filter({has:teacher.getByRole("heading",{name:"Private student messages"})});
    await instructorMessages.getByRole("heading",{name:"Private student messages"}).waitFor();
    await instructorMessages.getByRole("button",{name:studentName,exact:true}).click();
    const teacherMessage="Welcome to your private SAT classroom conversation.";
    await instructorMessages.getByLabel("Write a private message").fill(teacherMessage);
    await instructorMessages.getByRole("button",{name:"Send",exact:true}).click();
    await instructorMessages.locator(".classroom-messages-thread").getByRole("article").getByText(teacherMessage,{exact:true}).waitFor();

    await student.getByRole("button", { name: "Refresh classrooms", exact: true }).click();
    const enrolledRoomCard = student.locator(".hybrid-classroom-card").filter({hasText:roomName});
    await enrolledRoomCard.getByRole("progressbar",{name:"Submission progress for "+roomName}).waitFor();
    await openRoom(student);
    await student.getByRole("region",{name:"Classroom submission progress"}).waitFor();
    const studentRoomHeader=student.locator("[data-student-classroom-header]");
    await studentRoomHeader.waitFor();
    assert.equal(await student.getByRole("heading",{name:"Instructor messages",exact:true}).count(),0,
      "The message inbox must unmount before opening a classroom.");
    assert.equal(await student.locator(".student-room-masthead").count(),0,"Student classroom detail must not inherit the fixed navy masthead.");
    assert.equal(await studentRoomHeader.evaluate(node=>getComputedStyle(node).backgroundImage),"none");
    assert.equal(await studentRoomHeader.evaluate(node=>getComputedStyle(node).backgroundColor),
      await studentRoomHeader.evaluate(node=>{const probe=document.createElement("span");probe.style.backgroundColor="var(--v2-surface)";node.appendChild(probe);const color=getComputedStyle(probe).backgroundColor;probe.remove();return color;}),"Classroom header must follow the active workspace surface color.");
    // Test the inside of an enrolled classroom, not just its directory or header.
    const innerNav=student.getByRole("navigation",{name:"Student classroom sections"});
    const assertThemeColor=async(locator,property,token,label)=>{
      await locator.waitFor();
      const colors=await locator.evaluate((node,{property,token})=>{
        const probe=document.createElement("span");
        probe.style.setProperty(property,"var("+token+")");
        node.appendChild(probe);
        const actual=getComputedStyle(node).getPropertyValue(property);
        const expected=getComputedStyle(probe).getPropertyValue(property);
        probe.remove();
        return {actual,expected};
      },{property,token});
      assert.equal(colors.actual,colors.expected,label);
    };
    await innerNav.getByRole("button",{name:"My progress",exact:true}).click();
    await student.getByText("No attendance recorded yet.",{exact:false}).waitFor();
    assert.equal(await student.locator(".classroom-attendance-personal").count(),0,
      "An empty attendance register must not display four zero-count cards.");
    // Record one real mark through the instructor API in this isolated test room.
    await teacher.evaluate(async({roomName,studentName})=>{
      const list=await fetch("/api/classrooms",{cache:"no-store",headers:{"X-SAT-Request":"1"}});
      if(!list.ok)throw Error("Cannot load classroom fixture.");
      const index=await list.json();
      const owned=index.classrooms.find(item=>item.name===roomName&&item.role==="teacher");
      if(!owned)throw Error("Classroom fixture missing.");
      const detail=await fetch("/api/classrooms/"+owned.id,{cache:"no-store",headers:{"X-SAT-Request":"1"}});
      if(!detail.ok)throw Error("Cannot load enrolled student fixture.");
      const room=(await detail.json()).room;
      const member=room.members.find(item=>item.name===studentName);
      if(!member)throw Error("Approved student fixture missing.");
      const date=new Date().toISOString().slice(0,10);
      const response=await fetch("/api/classrooms/"+owned.id+"/attendance",{
        method:"POST",credentials:"same-origin",
        headers:{"X-SAT-Request":"1","Content-Type":"application/json"},
        body:JSON.stringify({studentId:member.id,date,status:"present",note:""}),
      });
      if(!response.ok)throw Error("Could not record fixture attendance: "+await response.text());
    },{roomName,studentName});
    await student.getByRole("button",{name:"Refresh",exact:true}).click();
    const attendanceCard=student.locator('.classroom-attendance-personal > [data-status="present"]');
    await attendanceCard.waitFor();
    assert.equal(await attendanceCard.locator("strong").innerText(),"1");
    const studentShell=student.locator(".role-layout.role-student[data-workspace-theme]");
    const originalTheme=await studentShell.getAttribute("data-workspace-theme");
    for(const theme of ["light","dark"]){
      if(await studentShell.getAttribute("data-workspace-theme")!==theme)
        await student.getByRole("button",{name:"Switch to "+theme+" mode",exact:true}).click();
      await student.locator('.role-layout.role-student[data-workspace-theme="'+theme+'"]').waitFor();
      await innerNav.getByRole("button",{name:"My progress",exact:true}).click();
      await assertThemeColor(attendanceCard,"background-color","--v2-subtle",theme+": attendance metric surface");
      await assertThemeColor(attendanceCard.locator("strong"),"color","--v2-foreground",theme+": attendance metric count");
      await assertThemeColor(attendanceCard.locator("span"),"color","--v2-muted",theme+": attendance metric label");
      await assertThemeColor(student.locator(".classroom-attendance-history .classroom-attendance-row").first(),"background-color","--v2-surface",theme+": attendance history");
      await innerNav.getByRole("button",{name:"Class calendar",exact:true}).click();
      await assertThemeColor(student.locator(".class-calendar-month"),"background-color","--v2-surface",theme+": class calendar month");
      await assertThemeColor(student.locator(".class-calendar-agenda"),"background-color","--v2-surface",theme+": calendar agenda");
      await innerNav.getByRole("button",{name:/^Announcements(?:\s+\d+)?$/}).click();
      await assertThemeColor(student.locator(".class-announcements-symbol"),"background-color","--v2-selection",theme+": announcement icon");
      await innerNav.getByRole("button",{name:/^Resources(?:\s+\d+)?$/}).click();
      await student.locator(".classroom-files").waitFor();
    }
    if(originalTheme&&await studentShell.getAttribute("data-workspace-theme")!==originalTheme)
      await student.getByRole("button",{name:"Switch to "+originalTheme+" mode",exact:true}).click();
    await switchStudentWorkspace(student, alternateMode);
    await studentRoomHeader.waitFor();
    assert.equal(await innerNav.getByRole("button", { name: /^Resources(?:\s+\d+)?$/ }).getAttribute("aria-current"), "page",
      "Switching preserves the open classroom section");
    await student.setViewportSize({ width: 390, height: 844 });
    for (const theme of ["light", "dark"]) {
      if (await studentShell.getAttribute("data-workspace-theme") !== theme) {
        await student.getByRole("button", { name: `Switch to ${theme} mode`, exact: true }).click();
      }
      await innerNav.getByRole("button", { name: "My progress", exact: true }).click();
      await attendanceCard.waitFor();
      assert.equal(await attendanceCard.locator("strong").innerText(), "1");
      await innerNav.getByRole("button", { name: "Class calendar", exact: true }).click();
      await student.locator(".class-calendar-agenda").waitFor();
      await innerNav.getByRole("button", { name: /^Announcements(?:\s+\d+)?$/ }).click();
      await student.locator(".class-announcements-symbol").first().waitFor();
      await innerNav.getByRole("button", { name: /^Resources(?:\s+\d+)?$/ }).click();
      await student.locator(".classroom-files").waitFor();
      assert.ok(await student.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2),
        `${alternateMode} classroom sections fit a 390px viewport in ${theme} mode`);
      if (process.env.SAT_TEST_ARTIFACT_DIR) {
        await student.locator(".toast-react").waitFor({ state: "hidden" });
        await student.screenshot({ path: join(process.env.SAT_TEST_ARTIFACT_DIR, `workspaces-classroom-detail-${alternateMode}-${theme}-mobile.png`) });
      }
    }
    if(originalTheme&&await studentShell.getAttribute("data-workspace-theme")!==originalTheme)
      await student.getByRole("button",{name:"Switch to "+originalTheme+" mode",exact:true}).click();
    await switchStudentWorkspace(student, "ai");
    await student.setViewportSize({ width: 1440, height: 900 });
    await innerNav.getByRole("button",{name:/^Assignments(?:\s+\d+)?$/}).click();
    const classroomGroup=student.getByRole("button",{name:"MY CLASSROOM",exact:true});
    if(await classroomGroup.getAttribute("aria-expanded")==="false") await classroomGroup.click();
    await student.getByRole("button",{name:"Messages",exact:true}).click();
    await student.getByRole("heading",{name:"Instructor messages",exact:true}).waitFor();
    await student.getByRole("article").getByText(teacherMessage,{exact:true}).waitFor();
    const studentReply="Thanks. I will begin with the assigned SAT practice.";
    await student.getByLabel("Write a private message").fill(studentReply);
    await student.getByRole("button",{name:"Send",exact:true}).click();
    await student.getByRole("article").getByText(studentReply,{exact:true}).waitFor();
    await instructorMessages.locator(".classroom-messages-thread").getByRole("article").getByText(studentReply,{exact:true}).waitFor({timeout:20000});
    // Leave the conversation before the next message arrives. An open thread
    // correctly marks polled messages read; that is not an unread-alert test.
    await student.getByRole("button", { name: "My Classrooms", exact: true }).click();
    await student.locator(".hybrid-classroom-directory").waitFor();
    const teacherFollowup="I have added a follow-up note to your SAT study plan.";
    await instructorMessages.getByLabel("Write a private message").fill(teacherFollowup);
    await instructorMessages.getByRole("button",{name:"Send",exact:true}).click();
    await instructorMessages.locator(".classroom-messages-thread").getByRole("article").getByText(teacherFollowup,{exact:true}).waitFor();

    // Verify the persisted thread state before asserting its derived UI alert.
    // This separates a messaging-state failure from a notification-rendering delay.
    await waitForPageData(student, async (expectedRoomName) => {
      const roomsResponse = await fetch("/api/classrooms", { cache: "no-store" });
      if (!roomsResponse.ok) return false;
      const roomsData = await roomsResponse.json();
      const room = (roomsData.classrooms ?? []).find((item) => item.name === expectedRoomName);
      if (!room) return false;
      const previewResponse = await fetch(
        "/api/classrooms/" + encodeURIComponent(room.id) + "/messages?preview=1",
        { cache: "no-store" },
      );
      if (!previewResponse.ok) return false;
      const preview = await previewResponse.json();
      return Number(preview.unreadCount ?? 0) > 0;
    }, roomName, "The follow-up instructor message must remain unread for the student.");
    // An unread private message must create a durable, actionable notification.
    const personalGroup = student.getByRole("button", { name: "PERSONAL", exact: true });
    if (await personalGroup.getAttribute("aria-expanded") === "false")
      await personalGroup.click();
    await student.getByRole("button", { name: "Notifications", exact: true }).click();
    await student.getByRole("heading", { name: "Notifications", level: 2, exact: true }).waitFor();
    await student.getByText(/\d+ unread private message/).waitFor({ timeout: 20000 });
    await student.getByRole("button",{name:"Open messages"}).click();
    await student.getByRole("heading",{name:"Instructor messages",exact:true}).waitFor();
    await student.getByRole("article").getByText(teacherFollowup,{exact:true}).waitFor();
    await student.reload({waitUntil:"domcontentloaded"});
    const reopenedClassroomGroup=student.getByRole("button",{name:"MY CLASSROOM",exact:true});
    if(await reopenedClassroomGroup.getAttribute("aria-expanded")==="false") await reopenedClassroomGroup.click();
    await student.getByRole("button",{name:"Messages",exact:true}).click();
    await student.getByRole("article").getByText(teacherFollowup,{exact:true}).waitFor();
    await student.setViewportSize({width:390,height:844});
    const studentMessageLayout=student.locator(".student-private-messages-layout");
    const mobileColumns=await studentMessageLayout.evaluate(el=>getComputedStyle(el).gridTemplateColumns);
    assert.equal(mobileColumns.trim().split(/\s+/).length,1,
      "Student private messages must stack into one column on mobile.");
    assert.ok(await student.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),
      "Student private messages must not cause horizontal page overflow on mobile.");
    await student.setViewportSize({width:1440,height:900});

    // Reopen notifications after verifying the private thread survives reload.
    if (await personalGroup.getAttribute("aria-expanded") === "false")
      await personalGroup.click();
    await student.getByRole("button", { name: "Notifications", exact: true }).click();
    await student.getByRole("heading", { name: "Notifications", level: 2, exact: true }).waitFor();
    await student.getByText("Math check-in", { exact: true }).waitFor();
    await student.getByRole("button", { name: "Mark all read" }).click();
    await student.getByRole("button", { name: /Unread \(0\)/ }).waitFor();
    await student.reload({ waitUntil: "domcontentloaded" });
    const reopenedPersonalGroup = student.getByRole("button", { name: "PERSONAL", exact: true });
    if (await reopenedPersonalGroup.getAttribute("aria-expanded") === "false")
      await reopenedPersonalGroup.click();
    await student.getByRole("button", { name: "Notifications", exact: true }).click();
    await student.getByRole("heading", { name: "Notifications", level: 2, exact: true }).waitFor();
    await student.getByRole("button", { name: /Unread \(0\)/ }).waitFor();
    await student.getByRole("button", { name: /Unread \(0\)/ }).click();
    await student.getByRole("heading", { name: "You're all caught up!", exact: true }).waitFor();

    // The dedicated assignment page must use the same authorized activity links.
    const assignmentGroup=studentNav.getByRole("button",{name:"MY CLASSROOM",exact:true});
    if(await assignmentGroup.getAttribute("aria-expanded")==="false")await assignmentGroup.click();
    await studentNav.getByRole("button",{name:"Assignments",exact:true}).click();
    const assignmentPage=student.locator("[data-student-assignments-page]");
    await assignmentPage.getByRole("heading",{name:"My Assignments",exact:true}).waitFor();
    const assignmentSearch=assignmentPage.getByRole("searchbox",{name:"Search assignments"});
    await assignmentSearch.fill(quizTitle);
    const assignmentRow=assignmentPage.locator("[data-assignment-id]").filter({hasText:quizTitle});
    await assignmentRow.getByRole("button",{name:"Open assignment",exact:true}).waitFor();
    await assignmentPage.getByRole("group",{name:"Assignment status"}).getByRole("button",{name:"To do",exact:true}).click();
    await assignmentRow.waitFor();
    await assignmentPage.getByRole("group",{name:"Assignment status"}).getByRole("button",{name:"Submitted",exact:true}).click();
    await assignmentPage.getByRole("heading",{name:"No matching assignments"}).waitFor();
    await assignmentPage.getByRole("group",{name:"Assignment status"}).getByRole("button",{name:"To do",exact:true}).click();
    await assignmentRow.getByRole("button",{name:"Open assignment",exact:true}).click();
    await student.locator(".student-classroom-assignment").filter({hasText:quizTitle}).waitFor();
    const assignmentApiRole=await teacher.evaluate(async()=>(
      await fetch("/api/dashboard/student-assignments",{cache:"no-store",headers:{"X-SAT-Request":"1"}})
    ).status);
    assert.equal(assignmentApiRole,403,"The assignment directory is restricted to student accounts.");
    await studentNav.getByRole("button",{name:"Assignments",exact:true}).click();
    await student.locator("[data-student-assignments-page]").getByRole("heading",{name:"My Assignments",exact:true}).waitFor();
    await student.setViewportSize({width:390,height:844});
    assert.ok(await student.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),"Assignment directory must fit mobile width.");
    await student.setViewportSize({width:1440,height:900});

    // Dashboard action must open the exact authorized classroom assignment.
    await studentNav.getByRole("button",{name:"Overview",exact:true}).click();
    await student.getByRole("heading",{name:"My classroom assignments"}).waitFor();
    await student.locator(".student-assignment-list").getByRole("listitem").filter({hasText:quizTitle})
      .getByRole("button",{name:/Open assignment/}).click();
    await student.locator(".student-classroom-assignment").filter({hasText:quizTitle}).waitFor();
    const studentClassroomNav=student.getByRole("navigation",{name:"Student classroom sections"});
    await studentClassroomNav.getByRole("button",{name:"Class calendar"}).waitFor();
    await studentClassroomNav.getByRole("button",{name:"My progress"}).waitFor();

    // Student takes an assigned SAT quiz, saves an answer, and reloads.
    const quiz = student.locator(".student-classroom-assignment").filter({ hasText: quizTitle });
    await quiz.getByRole("button", { name: /Start quiz/i }).click();
    const firstChoice = student.locator(".academy-question .academy-choices .option").first();
    await firstChoice.waitFor();
    // Simulate a 200 response which fails to acknowledge the requested quiz
    // question. The student's draft must show an unsaved warning, not success.
    let falseQuizAcknowledgements=0;
    await student.route(url=>url.pathname.endsWith("/attempt"),async route=>{
      const payload=route.request().postData()??"";
      if(route.request().method()==="POST" &&
          payload.includes('"action":"save"') && falseQuizAcknowledgements===0){
        falseQuizAcknowledgements++;
        await route.fulfill({
          status:200,contentType:"application/json",
          body:JSON.stringify({saved:{questionId:"not-the-student-question",answer:0}}),
        });
      } else await route.continue();
    });
    await firstChoice.click();
    await student.getByRole("alert").filter({
      hasText:"Some answers are not yet saved",
    }).waitFor();
    assert.equal(falseQuizAcknowledgements,1);
    await student.unrouteAll({behavior:"ignoreErrors"});
    // A dedicated retry button resends the original local choice, without
    // requiring the learner to remember which question failed to sync.
    const retryQuizAnswers=student.getByRole("button",{name:"Retry unsaved answers"});
    await retryQuizAnswers.waitFor();
    const saved = student.waitForResponse(response =>
      response.url().includes("/attempt") &&
      response.request().method() === "POST" &&
      response.request().postData()?.includes('"action":"save"'),
    );
    await retryQuizAnswers.click();
    const savedResponse = await saved;
    assert.equal(savedResponse.status(), 200, "Quiz answer autosave must succeed");
    await student.getByText("Answer changes confirmed").waitFor();
    await student.getByRole("alert").filter({
      hasText:"Some answers are not yet saved",
    }).waitFor({state:"detached"});

    await student.reload({ waitUntil: "domcontentloaded" });
    await navigateToClassrooms(student);
    await openRoom(student);
    await student.locator(".student-classroom-assignment").filter({ hasText: quizTitle })
      .getByRole("button", { name: /Start quiz/i }).click();
    const restored = student.locator(".academy-question .academy-choices .option").first();
    await restored.waitFor();
    assert.ok((await restored.getAttribute("class"))?.includes("selected"),
      "The browser must show the server-restored choice after reloading.");
    await student.getByRole("button", { name: "Submit answers" }).click();
    await student.getByRole("heading", { name: "Your answer review" }).waitFor();
    // Confirm a different browser session can recover the completed work.
    // A PUT response alone doesn't guarantee the correct revision was saved.
    await waitForPageData(student, async quizTitle => {
      const response = await fetch("/api/workspace", {
        cache: "no-store", headers: { "X-SAT-Request": "1" },
      });
      if (!response.ok) return false;
      const stored = await response.json();
      return stored.data?.practices?.some(item =>
        item.category === "Classroom · " + quizTitle);
    }, quizTitle, "The completed quiz practice must be available from the saved workspace.");

    // Instructor dashboard opens the own gradebook without scanning room cards.
    await teacherNav.getByRole("button",{name:"Overview",exact:true}).click();
    await teacher.getByRole("heading",{name:"Submissions awaiting feedback"}).waitFor();
    await teacher.getByRole("button",{name:"Review class"}).first().click();
    await teacher.getByRole("heading",{name:"Gradebook & reports"}).waitFor();
    // Teacher sees the submission, gives feedback, and the learner reads it.
    await teacher.getByRole("button", { name: "Refresh", exact: true }).click();
    await teacher.getByRole("heading",{name:"Gradebook & reports"}).waitFor();
    assert.equal(await teacher.getByRole("combobox",{name:"Teacher feedback"}).inputValue(),"missing",
      "Instructor review shortcut must open the Needs feedback queue by default.");
    const needingFeedback=teacher.locator(".gradebook-table tbody tr").filter({hasText:quizTitle});
    await needingFeedback.getByRole("button",{name:"Write feedback"}).click();
    const feedback = teacher.locator('[aria-label="Instructor feedback"]')
      .locator(".academy-question").filter({ hasText: quizTitle });
    await feedback.getByRole("textbox", { name: "Feedback to student" }).waitFor();
    await feedback.getByRole("textbox", { name: "Feedback to student" })
      .fill("Good effort on the original SAT quiz. Review the explanation.");
    await feedback.getByRole("button", { name: "Save feedback" }).click();
    await feedback.getByText("Saved feedback: Good effort on the original SAT quiz.", { exact: false }).waitFor();
    await needingFeedback.waitFor({state:"detached"});
    await teacher.getByRole("combobox",{name:"Teacher feedback"}).selectOption("provided");
    await teacher.locator(".gradebook-table tbody tr").filter({hasText:quizTitle})
      .getByRole("button",{name:"Edit feedback"}).waitFor();

    const report = teacher.locator(".gradebook-shell");
    const reportLink = report.getByRole("link", { name: "Export filtered CSV" });
    assert.match(await reportLink.getAttribute("href"), /feedbackStatus=provided/);
    await report.getByRole("combobox", {name: "Submission status"}).selectOption("pending");
    await report.getByText("No results match these filters.").waitFor();
    assert.equal(await reportLink.count(), 0);
    await report.getByRole("button", { name: "Clear filters" }).press("Enter");
    assert.ok(!(await reportLink.getAttribute("href")).includes("?"));
    assert.deepEqual(await report.locator("select").evaluateAll(fields => fields.map(field => field.value)),
      ["", "", "", ""]);

    await student.reload({ waitUntil: "domcontentloaded" });
    await student.getByRole("navigation", { name: "Main navigation" })
      .getByRole("button", { name: "Overview", exact: true }).click();
    await student.getByRole("heading",{name:"My grades & teacher feedback"}).waitFor();
    const gradedRow=student.locator(".dash-list__row").filter({hasText:quizTitle});
    await gradedRow.getByText("Good effort on the original SAT quiz.",{exact:false}).waitFor();
    await gradedRow.getByRole("button",{name:"Review",exact:true}).click();
    await student.getByRole("heading",{name:"Your answer review"}).waitFor();
    await student.getByText("Good effort on the original SAT quiz.", { exact: false }).waitFor();

    // Two authenticated teacher tabs editing the same submission must not
    // replace one another. Keep the first tab's draft visible until review.
    const feedbackRow=teacher.locator('[aria-label="Instructor feedback"]')
      .locator(".academy-question").filter({hasText:quizTitle});
    await feedbackRow.getByRole("button",{name:"Edit feedback"}).click();
    const staleDraft="This unsaved teacher note must not overwrite another tab.";
    await feedbackRow.getByRole("textbox",{name:"Feedback to student"}).fill(staleDraft);
    await teacherNav.getByRole("button",{name:"Gradebook",exact:true}).click();
    await teacherNav.getByRole("button",{name:"Feedback",exact:true}).click();
    await feedbackRow.getByRole("button",{name:"Edit feedback"}).click();
    assert.equal(await feedbackRow.getByRole("textbox",{name:"Feedback to student"}).inputValue(),staleDraft);
    const remoteFeedback=await teacher.evaluate(async({roomName,quizTitle,studentName})=>{
      const roomsResponse=await fetch("/api/classrooms",{
        cache:"no-store",headers:{"X-SAT-Request":"1"},
      });
      if(!roomsResponse.ok)throw Error("Could not find owned classroom.");
      const owned=(await roomsResponse.json()).classrooms.find(
        r=>r.name===roomName&&r.role==="teacher");
      if(!owned)throw Error("Owned classroom not found.");
      const roomResponse=await fetch("/api/classrooms/"+owned.id,{
        headers:{"X-SAT-Request":"1"},cache:"no-store",
      });
      const room=(await roomResponse.json()).room;
      const assignment=room.assignments.find(item=>item.title===quizTitle);
      if(!assignment)throw Error("Classroom quiz not found for feedback race.");
      const original=room.submissions.find(item=>
        item.assignmentId===assignment.id && item.studentName===studentName);
      if(!original)throw Error("Student quiz submission not found for feedback race.");
      const response=await fetch("/api/classrooms/"+owned.id+"/feedback",{
        method:"POST",credentials:"same-origin",
        headers:{"Content-Type":"application/json","X-SAT-Request":"1"},
        body:JSON.stringify({
          submissionId:original.id,
          feedback:"Second teacher tab saved this newer feedback.",
          expectedFeedbackRevision:original.feedbackRevision??null,
        }),
      });
      const result=await response.json();
      if(!response.ok)throw Error(result.error||"Remote feedback save failed.");
      return result.feedback;
    },{roomName,quizTitle,studentName});
    assert.ok(remoteFeedback.feedbackRevision);
    const staleFeedbackRequest=teacher.waitForResponse(response=>
      new URL(response.url()).pathname.endsWith("/feedback") &&
      response.request().method()==="POST",
    );
    await feedbackRow.getByRole("button",{name:"Save feedback"}).click();
    const staleFeedbackReply=await staleFeedbackRequest;
    assert.equal(staleFeedbackReply.status(),409,
      "Stale instructor notes must receive HTTP 409, never overwrite a newer saved comment.");
    await feedbackRow.getByRole("alert").getByText(
      "Feedback was updated in another tab",{exact:false}).waitFor();
    assert.equal(await feedbackRow.getByRole("textbox",{name:"Feedback to student"}).inputValue(),
      staleDraft,"Conflicting feedback saves must preserve unsaved instructor text.");
    assert.equal(await feedbackRow.getByRole("button",{name:"Save feedback"}).isDisabled(),true);
    teacher.once("dialog",dialog=>{void dialog.accept();});
    await feedbackRow.getByRole("button",{name:"Discard draft and reload latest feedback"}).click();
    // The reload runs asynchronously after the click. Presence of the field
    // alone does not mean the fresh server value has finished hydrating.
    await teacher.waitForFunction(()=>{
      const area=document.querySelector(
        '[aria-label="Instructor feedback"] .academy-question textarea',
      );
      return area instanceof HTMLTextAreaElement &&
        area.value==="Second teacher tab saved this newer feedback.";
    },null,{timeout:15000,polling:150});
    assert.equal(await feedbackRow.getByRole("textbox",{name:"Feedback to student"}).inputValue(),
      "Second teacher tab saved this newer feedback.");
    await feedbackRow.getByRole("button",{name:"Cancel"}).click();

    // A successful feedback write may be followed by a temporary classroom
    // GET outage. Confirm the save on the server and keep the form read-only,
    // instead of incorrectly treating that completed write as a failure.
    await feedbackRow.getByRole("button",{name:"Edit feedback"}).click();
    const savedDespiteRefresh="Feedback was saved even though classroom refresh failed.";
    await feedbackRow.getByRole("textbox",{name:"Feedback to student"})
      .fill(savedDespiteRefresh);
    let failedClassroomReads=0;
    await teacher.route(url=>
      /^\/api\/classrooms\/[a-f\d-]{36}$/i.test(url.pathname),
      async route=>{
        if(route.request().method()==="GET" && failedClassroomReads===0){
          failedClassroomReads++;
          await route.fulfill({
            status:503,contentType:"application/json",
            body:JSON.stringify({error:"Simulated classroom refresh outage"}),
          });
        }else await route.continue();
      });
    await feedbackRow.getByRole("button",{name:"Save feedback"}).click();
    const refreshWarning=teacher.locator('[aria-label="Instructor feedback"]')
      .getByRole("status");
    await refreshWarning.getByText(
      "Feedback was saved on the server",{exact:false}).waitFor();
    assert.equal(failedClassroomReads,1);
    assert.equal(await feedbackRow.getByRole("button",{name:"Save feedback"}).isDisabled(),true,
      "Do not retry the committed write while the classroom GET is stale.");
    await teacher.unrouteAll({behavior:"ignoreErrors"});
    await refreshWarning.getByRole("button",{name:"Refresh saved feedback"}).click();
    await feedbackRow.getByText("Saved feedback: "+savedDespiteRefresh).waitFor();
    await refreshWarning.waitFor({state:"detached"});

    // Rubric grading needs the same cross-tab protection as written feedback.
    // A second authenticated instructor tab saves first; the stale form must
    // receive HTTP 409 and keep its unsaved scores and explanation.
    const rubricPanel=teacher.getByRole("region",{name:"Structured rubric grading"});
    const rubricRow=rubricPanel.locator(".classroom-rubric-item")
      .filter({hasText:quizTitle});
    await rubricRow.getByRole("button",{name:"Grade with rubric"}).click();
    await rubricRow.locator(".classroom-rubric-fields select").first().selectOption("3");
    const staleRubricComment="My unsaved rubric explanation must not be lost.";
    await rubricRow.getByRole("textbox",{name:"Rubric comment (optional)"})
      .fill(staleRubricComment);
    // Remount the grading editor before the independent write.
    const selectedRoom=await teacher.locator("#role-classroom-selection").inputValue();
    await teacherNav.getByRole("button",{name:"Gradebook",exact:true}).click();
    await rubricPanel.waitFor({state:"detached"});
    await teacherNav.getByRole("button",{name:"Feedback",exact:true}).click();
    await teacher.locator("#role-classroom-selection").selectOption(selectedRoom);
    await rubricRow.getByRole("button",{name:"Grade with rubric"}).click();
    assert.equal(await rubricRow.locator(".classroom-rubric-fields select").first().inputValue(),"3");
    assert.equal(await rubricRow.getByRole("textbox",{name:"Rubric comment (optional)"}).inputValue(),staleRubricComment);
    const remoteRubric=await teacher.evaluate(async({roomName,quizTitle,studentName})=>{
      const roomsResponse=await fetch("/api/classrooms",{
        cache:"no-store",headers:{"X-SAT-Request":"1"},
      });
      const roomIndex=await roomsResponse.json();
      const owned=roomIndex.classrooms.find(
        r=>r.name===roomName&&r.role==="teacher");
      if(!owned)throw Error("Instructor room not found.");
      const res=await fetch("/api/classrooms/"+owned.id,{
        cache:"no-store",headers:{"X-SAT-Request":"1"},
      });
      const room=(await res.json()).room;
      const assignment=room.assignments.find(item=>item.title===quizTitle);
      if(!assignment)throw Error("Rubric assessment assignment missing.");
      const original=room.submissions.find(item=>item.assignmentId===assignment.id &&
        item.studentName===studentName);
      if(!original)throw Error("Student submission for rubric not found.");
      const request=await fetch("/api/classrooms/"+owned.id+"/rubric",{
        method:"POST",credentials:"same-origin",
        headers:{"X-SAT-Request":"1","Content-Type":"application/json"},
        body:JSON.stringify({
          submissionId:original.id,
          scores:{reasoning:4,accuracy:3,clarity:3,completion:4},
          comment:"Other instructor tab saved rubric first.",
          expectedRubricRevision:original.teacherRubric?.revision??null,
        }),
      });
      const result=await request.json();
      if(!request.ok)throw Error(result.error??"Remote rubric write failed.");
      return result.assessment.teacherRubric;
    },{roomName,quizTitle,studentName});
    assert.equal(remoteRubric.total,14);
    assert.ok(remoteRubric.revision);
    const staleRubricRequest=teacher.waitForResponse(response=>
      new URL(response.url()).pathname.endsWith("/rubric") &&
      response.request().method()==="POST",
    );
    await rubricRow.getByRole("button",{name:"Save rubric"}).click();
    assert.equal((await staleRubricRequest).status(),409);
    await rubricRow.getByRole("alert").getByText(
      "Rubric grading changed in another tab",{exact:false}).waitFor();
    assert.equal(await rubricRow.getByRole("textbox",{name:"Rubric comment (optional)"})
      .inputValue(),staleRubricComment);
    assert.equal(await rubricRow.getByRole("button",{name:"Save rubric"}).isDisabled(),true);
    teacher.once("dialog",dialog=>{void dialog.accept();});
    await rubricRow.getByRole("button",{name:"Discard draft and reload latest rubric"}).click();
    await teacher.waitForFunction(()=>{
      const article=[...document.querySelectorAll(".classroom-rubric-item")]
        .find(item=>item.textContent?.includes("Browser SAT acceptance quiz"));
      const textarea=article?.querySelector("textarea");
      return textarea instanceof HTMLTextAreaElement &&
        textarea.value==="Other instructor tab saved rubric first.";
    },null,{timeout:15000,polling:150});
    assert.equal(await rubricRow.locator(".classroom-rubric-fields select").first().inputValue(),
      "4","Restoring latest rubric must also restore current scores.");
    await rubricRow.getByRole("button",{name:"Cancel"}).click();
    const studentRubric=await student.evaluate(async()=>{
      const response=await fetch("/api/dashboard/student-results",{
        cache:"no-store",headers:{"X-SAT-Request":"1"},
      });
      const data=await response.json();
      return data.results.find(item=>item.title==="Browser SAT acceptance quiz");
    });
    assert.equal(studentRubric.rubric.total,14);
    assert.equal(studentRubric.rubric.comment,"Other instructor tab saved rubric first.");

    // Just like written feedback, saving a rubric must remain a confirmed
    // success if the subsequent classroom GET fails. Retry only the read.
    await rubricRow.getByRole("button",{name:"Edit rubric"}).click();
    const savedRubricComment="Rubric score confirmed despite a refresh outage.";
    await rubricRow.getByRole("textbox",{name:"Rubric comment (optional)"})
      .fill(savedRubricComment);
    let rubricRefreshFailures=0;
    await teacher.route(url=>/^\/api\/classrooms\/[a-f\d-]{36}$/i.test(url.pathname),
      async route=>{
        if(route.request().method()==="GET"&&rubricRefreshFailures===0){
          rubricRefreshFailures++;
          await route.fulfill({status:503,contentType:"application/json",
            body:JSON.stringify({error:"Simulated rubric refresh outage"})});
        }else await route.continue();
      });
    await rubricRow.getByRole("button",{name:"Save rubric"}).click();
    const rubricRefreshNotice=rubricPanel.getByRole("status");
    await rubricRefreshNotice.getByText("Rubric was saved on the server",{exact:false}).waitFor();
    assert.equal(rubricRefreshFailures,1);
    assert.equal(await rubricRow.getByRole("button",{name:"Save rubric"}).isDisabled(),true);
    await teacher.unrouteAll({behavior:"ignoreErrors"});
    await rubricRefreshNotice.getByRole("button",{name:"Refresh saved rubric"}).click();
    await rubricRefreshNotice.waitFor({state:"detached"});
    const savedRubric=await teacher.evaluate(async({roomName,quizTitle,studentName})=>{
      const index=await (await fetch("/api/classrooms",{
        cache:"no-store",headers:{"X-SAT-Request":"1"},
      })).json();
      const owned=index.classrooms.find(item=>item.name===roomName&&item.role==="teacher");
      const detail=await (await fetch("/api/classrooms/"+owned.id,{
        cache:"no-store",headers:{"X-SAT-Request":"1"},
      })).json();
      const activity=detail.room.assignments.find(item=>item.title===quizTitle);
      return detail.room.submissions.find(item=>
        item.assignmentId===activity.id&&item.studentName===studentName)?.teacherRubric;
    },{roomName,quizTitle,studentName});
    assert.equal(savedRubric.comment,savedRubricComment);
    assert.equal(savedRubric.total,14);

    // Timed classroom acceptance: after one answer is saved, the clock
    // expires. The first automatic submission fails, but the browser must
    // retry within the one-minute grace window without a manual click.
    await student.locator(".student-classroom-assignment").filter({hasText:timedQuizTitle})
      .getByRole("button",{name:/Start quiz/i}).click();
    const timedChoice=student.locator(".academy-question .academy-choices .option").first();
    await timedChoice.waitFor();
    const timedSave=student.waitForResponse(response=>
      response.url().includes("/attempt") &&
      response.request().method()==="POST" &&
      response.request().postData()?.includes('"action":"save"'),
    );
    await timedChoice.click();
    assert.equal((await timedSave).status(),200);
    await expireClassroomAttempt();
    let timedSubmitFailures=0;
    await student.route(url=>url.pathname.endsWith("/attempt"),async route=>{
      if(route.request().method()==="POST" &&
          route.request().postData()?.includes('"action":"submit"') &&
          timedSubmitFailures===0){
        timedSubmitFailures++;
        await route.fulfill({status:503,contentType:"application/json",
          body:JSON.stringify({error:"Simulated temporary classroom connection outage"})});
      } else await route.continue();
    });
    await student.reload({waitUntil:"domcontentloaded"});
    await navigateToClassrooms(student);
    await openRoom(student);
    await student.locator(".student-classroom-assignment").filter({hasText:timedQuizTitle})
      .getByRole("button",{name:/Start quiz/i}).click();
    await student.getByRole("heading",{name:"Your answer review"})
      .waitFor({timeout:20000});
    assert.equal(timedSubmitFailures,1,
      "Timed classroom submission must retry after the network outage.");
    await student.unrouteAll({behavior:"ignoreErrors"});

    await teacher.context().close();
    console.log("PASS: Classroom enrollment, messaging, submissions, feedback and timed retry.");
    // Enter the independent SAT workspace before starting a full-length exam.
    await openDigitalSatExams(student);
    await student.getByRole("button",{name:"Browse latest SAT exams",exact:true}).click();
    await student.locator(".latest-sat-form-card").filter({hasText:"SAT Studio Practice · Form A"}).getByRole("button",{name:"Open exam",exact:true}).click();
    await student.getByRole("dialog",{name:"SAT Studio Practice · Form A"}).getByRole("button",{name:"Start Full Exam",exact:true}).click();
    await student.getByRole("heading",{name:"Before you begin",exact:true}).waitFor();
    await student.getByText("Allow 144 minutes for timed work and the scheduled break.", { exact: false }).waitFor();
    await student.getByRole("button",{name:"Continue to directions",exact:true}).click();
    await student.getByRole("button",{name:"Continue to confirmation",exact:true}).click();
    const beginExam=student.getByRole("button",{name:"Begin timed exam",exact:true});
    assert.equal(await beginExam.isDisabled(),true,
      "The exam timer must not start before the learner confirms the rules.");
    await student.getByRole("checkbox",{
      name:/I understand that the timer starts immediately/,
    }).check();
    await beginExam.click();
    await student.locator(".exam-active-header").waitFor();
    await student.setViewportSize({width:390,height:844});
    const mobileExamWidths=await student.evaluate(()=>({
      viewport:window.innerWidth,
      document:document.documentElement.scrollWidth,
    }));
    assert.ok(mobileExamWidths.document<=mobileExamWidths.viewport+2,
      "The active exam must fit a 390px mobile viewport: "+JSON.stringify(mobileExamWidths));
    // The signed-off dedicated exam hides the normal app navigation,
    // exposes an accessible timer toggle, and opens the question map on demand.
    assert.equal(await student.locator(".sidebar").isVisible(),false);
    await student.keyboard.press("Control+k");
    assert.equal(await student.locator(".command-overlay").count(), 0, "Workspace shortcuts stay inactive in an exam");
    await student.getByRole("button",{name:"Hide clock"}).click();
    await student.getByRole("button",{name:"Show clock"}).waitFor();
    await student.getByRole("button",{name:"Show clock"}).click();
    await student.getByRole("button",{name:"Hide clock"}).waitFor();
    const mapToggle=student.locator(".exam-session-map-toggle");
    await mapToggle.click();
    await student.getByRole("region",{name:"Question progress and navigation"}).waitFor();
    assert.equal(await mapToggle.getAttribute("aria-expanded"),"true");
    await mapToggle.click();
    assert.equal(await mapToggle.getAttribute("aria-expanded"),"false");
    await student.setViewportSize({width:1280,height:900});
    await waitForPageData(student, async () => {
      const response = await fetch("/api/workspace", {
        cache: "no-store", headers: { "X-SAT-Request": "1" },
      });
      if (!response.ok) return false;
      const stored = await response.json();
      return typeof stored.data?.activeExam?.id === "string" &&
        stored.data.activeExam.id.length > 0;
    }, null, "The active exam must be available from the saved workspace.");
    const examOption = student.locator(".exam-question .academy-choices .option").first();
    await examOption.waitFor();
    assert.equal(await student.locator(".exam-session-journey,.exam-session-statusline,.exam-session-end-actions,.exam-save-status").count(),0,
      "The live exam must not render redundant panels.");
    const questionWidth=await student.locator(".exam-question--focused").evaluate(element=>({width:element.getBoundingClientRect().width,viewport:window.innerWidth}));
    assert.ok(questionWidth.width>=questionWidth.viewport-20,"Question surface should span the viewport");
    const instructions=student.getByRole("button",{name:"Instructions",exact:true});
    const beforeInstructions=await student.locator(".exam-question--focused").boundingBox();
    await instructions.click();
    await student.getByRole("region",{name:"Exam instructions",exact:true}).waitFor();
    const afterInstructions=await student.locator(".exam-question--focused").boundingBox();
    assert.equal(afterInstructions.y,beforeInstructions.y,"Instructions must not push down the question");
    await instructions.press("Tab");
    assert.ok(await student.locator("#exam-instructions-dropdown").evaluate(el => document.activeElement === el));
    await student.keyboard.press("Escape");
    await student.locator("#exam-instructions-dropdown").waitFor({state:"detached"});
    assert.ok(await instructions.evaluate(el => document.activeElement === el));
    await instructions.click();
    await student.getByRole("region",{name:"Exam instructions",exact:true}).waitFor();
    await instructions.click();
    await student.getByRole("region",{name:"Exam instructions",exact:true}).waitFor({state:"detached"});
    assert.equal(await student.getByRole("button",{name:"Highlight",exact:true}).count(),0);
    const selectExamText=()=>student.locator(".exam-hybrid-answer-area h3 [data-exam-highlight-id]").evaluate(element=>{
      const walker=document.createTreeWalker(element,NodeFilter.SHOW_TEXT);
      const text=walker.nextNode();
      if(!text)throw Error("Missing selectable question text");
      const range=document.createRange();
      range.setStart(text,0);range.setEnd(text,Math.min(12,text.textContent.length));
      const selection=window.getSelection();
      selection.removeAllRanges();selection.addRange(range);
    });
    await selectExamText();
    await student.getByRole("button",{name:"Highlight",exact:true}).click();
    await student.locator(".exam-hybrid-answer-area h3 mark").waitFor();
    await selectExamText();
    await student.getByRole("button",{name:"Add note",exact:true}).click();
    await student.getByRole("textbox",{name:"Note text",exact:true}).fill("Review this phrase");
    await student.getByRole("button",{name:"Save note",exact:true}).click();
    await student.locator(".exam-hybrid-answer-area h3 [data-exam-note-key]").waitFor();
    await student.locator(".exam-hybrid-answer-area h3 [data-exam-note-key]").first().click();
    assert.equal(await student.getByRole("textbox",{name:"Note text",exact:true}).inputValue(),"Review this phrase");
    await student.getByRole("button",{name:"Delete note",exact:true}).click();
    assert.equal(await student.locator(".exam-hybrid-answer-area h3 [data-exam-note-key]").count(),0);
    await selectExamText();
    await student.getByRole("button",{name:"Remove highlight",exact:true}).click();
    assert.equal(await student.locator(".exam-hybrid-answer-area h3 mark").count(),0);
    assert.equal(await student.locator(".exam-question .academy-choices .option.selected").count(),0,
      "Annotations must not select an answer.");
    let examSaveOutage=0;
    await student.route(url=>url.pathname.startsWith("/api/exams/"),async route=>{
      if(route.request().method()==="POST" &&
          route.request().postData()?.includes('"action":"save-one"') &&
          examSaveOutage===0){
        examSaveOutage++;
        await route.fulfill({status:503,contentType:"application/json",
          body:JSON.stringify({error:"Simulated temporary answer save failure"})});
      }else await route.continue();
    });
    await examOption.click();
    const saveStatus=student.getByRole("status",{name:"Exam answer save status"});
    await saveStatus.getByRole("button",{name:"Retry unsaved answers"}).waitFor();
    assert.equal(examSaveOutage,1,"The first SAT answer save should fail once.");
    const examSaved=student.waitForResponse(response=>
      response.url().includes("/api/exams/") &&
      response.request().method()==="POST" &&
      response.request().postData()?.includes('"action":"save-one"') &&
      response.status()===200,
    );
    await saveStatus.getByRole("button",{name:"Retry unsaved answers"}).click();
    assert.equal((await examSaved).status(),200,
      "Retry must confirm the missing SAT answer on the server.");
    await saveStatus.getByText("Saved",{exact:true}).waitFor();
    // Capture the genuine, already-verified acknowledgement from the first
    // save. It is the authoritative pre-edit snapshot, without extra requests.
    const savedExamView=await (await examSaved).json();
    await student.unrouteAll({behavior:"ignoreErrors"});
    // A late SAT autosave can return HTTP 200 with the old server answer.
    // It must NOT display "Latest answers saved" until an exact new acknowledgement.
    let ignoredSaveCount=0;
    await student.route(url=>url.pathname.startsWith("/api/exams/"),async route=>{
      if(route.request().method()==="POST" &&
          route.request().postData()?.includes('"action":"save-one"') &&
          ignoredSaveCount===0){
        ignoredSaveCount++;
        // Deliberately return the real pre-edit, server-confirmed snapshot.
        await route.fulfill({status:200,contentType:"application/json",
          body:JSON.stringify(savedExamView)});
      }else await route.continue();
    });
    // Change the already-saved answer. A false-success response still shows
    // the old value, so the client must surface a retry instead of "saved".
    const secondExamOption=student.locator(".exam-question .academy-choices .option").nth(1);
    await secondExamOption.click();
    await saveStatus.getByRole("button",{name:"Retry unsaved answers"}).waitFor();
    assert.equal(ignoredSaveCount,1,
      "This regression must simulate a successful HTTP response with stale data.");
    const confirmedRetry=student.waitForResponse(response=>
      response.url().includes("/api/exams/") &&
      response.request().method()==="POST" &&
      response.request().postData()?.includes('"action":"save-one"') &&
      response.status()===200,
    );
    await saveStatus.getByRole("button",{name:"Retry unsaved answers"}).click();
    await confirmedRetry;
    await saveStatus.getByText("Saved",{exact:true}).waitFor();
    await student.unrouteAll({behavior:"ignoreErrors"});
    // Restore the original option to keep later reload assertions deterministic.
    const originalAnswerSaved=student.waitForResponse(response=>
      response.url().includes("/api/exams/") &&
      response.request().method()==="POST" &&
      response.request().postData()?.includes('"action":"save-one"') &&
      response.status()===200,
    );
    await examOption.click();
    await originalAnswerSaved;
    await saveStatus.getByText("Saved",{exact:true}).waitFor();
    // A student can review exactly what will be submitted without
    // immediately ending the current timed module.
    await student.getByRole("button",{name:"Submit module",exact:false}).click();
    const checkpoint=student.getByRole("region",{name:"Review module before submission"});
    await checkpoint.getByRole("heading",{name:"Review before submitting"}).waitFor();
    assert.match(await checkpoint.innerText(),/unanswered/i);
    await checkpoint.getByRole("button",{name:"Next unanswered question"}).click();
    await checkpoint.waitFor({state:"detached"});
    await student.getByRole("button",{name:"Question map",exact:true}).click();
    await student.getByRole("button",{name:/^Question 1, answered/}).click();
    await student.reload({ waitUntil: "domcontentloaded" });
    await openDigitalSatExams(student);
    await student.locator(".exam-active-header").waitFor();
    assert.ok((await student.locator(".exam-question .academy-choices .option").first()
      .getAttribute("class"))?.includes("selected"),
      "A saved SAT-length exam answer should remain selected on page reload.");
    // If the workspace and browser recovery copy differ, explicitly archive
    // the local copy before resolving the conflict. The independent exam
    // server answer must remain safe after the cloud workspace is refreshed.
    if(await resolveProtectedCloudCopy(student)){
      const stateFromCloud=async()=>student.evaluate(async()=>{
        const response=await fetch("/api/workspace",{
          cache:"no-store",headers:{"X-SAT-Request":"1"},
        });
        const data=await response.json();
        return {http:response.status,
          hasActiveExam:Boolean(data.data?.activeExam),
          examId:data.data?.activeExam?.id??null,
          hasAccessToken:Boolean(data.data?.activeExam?.accessToken),
          storedCount:data.data?.activeExam?.answers
            ?Object.keys(data.data.activeExam.answers).length:0};
      });
      const beforeReload=await stateFromCloud();
      await student.reload({waitUntil:"domcontentloaded"});
        await openDigitalSatExams(student);
      try {
        await student.locator(".exam-active-header")
          .waitFor({timeout:9000});
      }catch{
        const afterReload=await stateFromCloud();
        const pageAlerts=await student.locator(".notice,[role=alert]").allTextContents();
        const headings=await student.locator(".content h2,.content h3").allTextContents();
        throw Error("SAT exam lost after browser cloud recovery. Before reload: "+
          JSON.stringify(beforeReload)+" After reload: "+JSON.stringify(afterReload)+
          " Alerts: "+JSON.stringify(pageAlerts.slice(0,5))+
          " Headings: "+JSON.stringify(headings.slice(0,8))+
          " Workspace PUT sequence: "+JSON.stringify(workspaceWrites.slice(-20)));
      }
      // A cloud restore may legitimately restore a different last-viewed
      // question index. Explicitly return to Question 1 before checking the
      // answer that was confirmed by the independent exam service.
      await student.getByRole("button",{name:"Question map",exact:true}).click();
      await student.getByRole("button",{name:/^Question 1, (?:answered|unanswered)/}).click();
      try {
        await student.waitForFunction(()=>{
          const first=document.querySelector(".exam-question .academy-choices .option");
          return first instanceof HTMLElement && first.classList.contains("selected");
        },null,{timeout:10000,polling:150});
      }catch{
        const diagnostic=await student.evaluate(async()=>{
          const response=await fetch("/api/workspace",{headers:{"X-SAT-Request":"1"},cache:"no-store"});
          const saved=(await response.json()).data?.activeExam;
          const examResponse=saved
            ?await fetch("/api/exams/"+encodeURIComponent(saved.id),{
                headers:{"X-SAT-Request":"1","X-Exam-Token":saved.accessToken},cache:"no-store",
              }):null;
          const exam=examResponse?.ok?await examResponse.json():null;
          return {
            workspaceIndex:saved?.questionIndex,
            moduleIndex:exam?.moduleIndex,
            questionId:exam?.module?.questions?.[0]?.id,
            serverAnswer:exam?.module?.answers?.[exam?.module?.questions?.[0]?.id],
            uiOptions:[...document.querySelectorAll(".exam-question .academy-choices .option")]
              .map(option=>({selected:option.classList.contains("selected"),label:option.textContent?.trim().slice(0,12)})),
          };
        });
        throw Error("Confirmed exam answer did not appear on Question 1 after cloud restore: "+
          JSON.stringify(diagnostic));
      }
    }

    // Verify session termination and reauthentication don't discard a
    // server-confirmed SAT attempt. This exercises real UI login/logout.
    const logoutNetwork=[];
    student.on("response",response=>{
      if (/\/api\/(?:auth\/logout|workspace)/.test(response.url()))
        logoutNetwork.push(response.request().method()+" "+response.status()+
          " "+new URL(response.url()).pathname);
    });
    // The dedicated SAT examination hides ordinary account navigation.
    // Return to the authenticated workspace without discarding the attempt.
    await student.getByRole("button", { name: "Exit exam view" }).click();
    await student.getByRole("button", { name: "Return to workspace",exact:true }).click();
    await student.getByRole("button", { name: "Sign out" }).click();
    try {
      await student.getByRole("heading", { name: "Welcome back" })
        .waitFor({ timeout: 9000 });
    } catch {
      const errors=await student.locator(".notice,[role=alert],.toast").allTextContents();
      const status=await student.locator(".topbar").allTextContents();
      throw Error("SAT browser sign-out was blocked. Notices: "+
        JSON.stringify(errors.slice(0,5))+"; Status: "+
        JSON.stringify(status.slice(0,2))+"; Network: "+
        JSON.stringify(logoutNetwork.slice(-10)));
    }
    await student.getByLabel("Email address").fill(studentEmail);
    await student.getByLabel("Password",{exact:true}).fill(studentPassword);
    await student.getByRole("button", { name: "Sign in", exact: true }).click();
    await student.getByRole("button", { name: "Overview", exact: true }).waitFor();
    await openDigitalSatExams(student);
    await student.locator(".exam-active-header").waitFor();
    assert.ok((await student.locator(".exam-question .academy-choices .option").first()
      .getAttribute("class"))?.includes("selected"),
      "The same SAT exam answer should survive browser sign-out and re-login.");

    // Recovery actions stay behind a disclosure. A regular export must
    // exclude the active exam capability while the server preserves it.
    await student.getByRole("button",{name:"Exit exam view"}).click();
    await student.getByRole("button", { name: "Return to workspace", exact: true }).click();
    await openStudentSettings(student);
    const settings = student.locator("#workspace-main-content");
    await settings.getByRole("heading",{name:"Profile & Settings",exact:true}).waitFor();
    assert.equal(await settings.getByRole("button",{name:"Export JSON backup"}).count(),0);
    assert.equal(await settings.locator('input[accept=".json,application/json"]').count(),0);
    await settings.getByText("Data & recovery", { exact: true }).click();
    const downloadPending = student.waitForEvent("download");
    await settings.getByRole("button", { name: "Export JSON backup", exact: true }).click();
    const exportedBackup = await downloadPending;
    assert.equal(exportedBackup.suggestedFilename(), "sat-studio-backup.json");
    const exported = JSON.parse(await readFile(await exportedBackup.path(), "utf8"));
    assert.equal(Object.hasOwn(exported, "activeExam"), false);
    assert.ok(Array.isArray(exported.tests));
    const persistedExamId=()=>student.evaluate(async()=>{
      const response=await fetch("/api/workspace",{cache:"no-store"});
      const stored=await response.json();
      return stored.data?.activeExam?.accessToken ? stored.data.activeExam.id : null;
    });
    const savedExamId=await persistedExamId();
    assert.match(savedExamId??"",/^[a-f0-9-]{36}$/i);
    await switchStudentWorkspace(student, alternateMode);
    await openDigitalSatExams(student);
    await student.locator(".exam-active-header").waitFor();
    assert.equal(await persistedExamId(),savedExamId,alternateMode + " workspace resumes the same server exam attempt");
    assert.ok((await student.locator(".exam-question .academy-choices .option").first()
      .getAttribute("class"))?.includes("selected"), alternateMode + " workspace resumes the same saved exam answer");
    assert.equal(await student.getByRole("button", { name: "Switch workspace", exact: true }).isVisible(), false,
      "A focused exam should not expose workspace switching");
    if (process.env.SAT_TEST_ARTIFACT_DIR) {
      await student.locator(".toast-react").waitFor({ state: "hidden" });
      await student.screenshot({ path: join(process.env.SAT_TEST_ARTIFACT_DIR, `workspaces-exam-resumed-${alternateMode}.png`) });
    }

    // Disaster-recovery acceptance drill: use a completely different
    // learner with an original test score and task saved in private cloud.
    // Download their actual historical snapshot, make later changes, then
    // upload the snapshot through the normal Settings restore control.
    const restorePage=await openStudentViaLogin(
      restoreStudentEmail,restoreStudentPassword);
    await openStudentSettings(restorePage);
    await restorePage.getByText("Data & recovery", { exact: true }).click();
    await restorePage.getByRole("heading",{
      name:"Account recovery snapshots",
    }).waitFor();
    const historicalDownload=restorePage.waitForEvent("download");
    await restorePage.getByRole("button",{name:"Download snapshot"}).first().click();
    const historicalFile=await historicalDownload;
    assert.match(historicalFile.suggestedFilename(),/^sat-studio-snapshot-\d{4}-\d{2}-\d{2}\.json$/);
    const historicalBytes=await readFile(await historicalFile.path());
    const historical=JSON.parse(historicalBytes.toString("utf8"));
    assert.equal(historical.target,1350);
    assert.equal(historical.tests[0].id,"recovery-test-original");
    assert.equal(historical.tasks[0].id,"recovery-task-original");
    assert.equal(historical.activeExam,undefined);
    // A newer version is genuinely committed before restoration.
    await restorePage.getByLabel("Target SAT score").fill("1520");
    await restorePage.getByRole("button",{name:"Save profile"}).click();
    await restorePage.waitForFunction(async()=>{
      const response=await fetch("/api/workspace",{
        cache:"no-store",headers:{"X-SAT-Request":"1"},
      });
      if(!response.ok)return false;
      return (await response.json()).data?.target===1520;
    },null,{timeout:20000,polling:500});
    const preview = restorePage.getByRole("region", { name: "Backup restore preview" });
    await restorePage.getByRole("button", { name: "Preview backup" }).first().click();
    const apply = preview.getByRole("button", { name: "Restore this backup" });
    await apply.waitFor();
    assert.equal(await apply.isDisabled(), true);
    await preview.getByRole("textbox").fill("RESTORE");
    const snapshotResponse = restorePage.waitForResponse(response =>
      new URL(response.url()).pathname === "/api/workspace/backups" && response.request().method() === "POST");
    await apply.click();
    assert.equal((await snapshotResponse).status(), 200);
    await preview.waitFor({ state: "hidden" });
    assert.equal(await restorePage.getByLabel("Target SAT score").inputValue(), "1350");
    await restorePage.getByLabel("Target SAT score").fill("1490");
    const committed = restorePage.waitForResponse(response =>
      new URL(response.url()).pathname === "/api/workspace" && response.request().method() === "PUT" && response.ok());
    await restorePage.getByRole("button", { name: "Save profile" }).click();
    await committed;
    await restorePage.getByLabel("Import a JSON backup").waitFor();
    await restorePage.waitForFunction(() => document.querySelector('.student-recovery-settings input[type="file"]:enabled'));
    restorePage.once("dialog",dialog=>{void dialog.accept();});
    await restorePage.locator('input[accept=".json,application/json"]').setInputFiles({
      name:"sat-studio-historical-restore.json",
      mimeType:"application/json",
      buffer:historicalBytes,
    });
    await restorePage.waitForFunction(async()=>{
      const response=await fetch("/api/workspace",{
        cache:"no-store",headers:{"X-SAT-Request":"1"},
      });
      if(!response.ok)return false;
      const data=(await response.json()).data;
      return data?.target===1350 &&
        data.tests?.some(t=>t.id==="recovery-test-original") &&
        data.tasks?.some(t=>t.id==="recovery-task-original");
    },null,{timeout:20000,polling:500});
    // A GET can see the new record just before the writing tab has acknowledged it.
    await restorePage.locator(".hybrid-topbar-sync").getByText(/Cloud synced|Saved locally/).waitFor();
    await restorePage.reload({waitUntil:"domcontentloaded"});
    await openStudentSettings(restorePage);
    await restorePage.getByLabel("Target SAT score").waitFor();
    assert.equal(await restorePage.getByLabel("Target SAT score").inputValue(),
      "1350","The restored historical SAT target must survive a fresh login.");
    // A backup is never allowed to contain another user's grades.
    const restoredWorkspace=await restorePage.evaluate(async()=>{
      const response=await fetch("/api/workspace",{
        cache:"no-store",headers:{"X-SAT-Request":"1"},
      });
      return (await response.json()).data;
    });
    assert.equal(restoredWorkspace.tests.length,1);
    assert.equal(restoredWorkspace.tests[0].notes,
      "Important progress must survive recovery");
    assert.equal(restoredWorkspace.tasks[0].title,
      "Review evidence in original SAT passages");
    assert.equal(restoredWorkspace.practices[0].review[0].isCorrect,false);
    const recoveryMain = restorePage.locator("#workspace-main-content");
    await recoveryMain.getByText("Data & recovery", { exact: true }).click();
    const snapshots = recoveryMain.getByRole("region", { name: "Account recovery snapshots", exact: true });
    await snapshots.getByRole("button", { name: /^Preview backup for .+ UTC$/ }).first().click();
    const restorePreview = snapshots.getByRole("region", { name: "Backup restore preview", exact: true });
    assert.equal(await restorePreview.getByRole("button", { name: "Restore this backup", exact: true }).isEnabled(), false);
    await restorePreview.getByLabel("Type RESTORE to confirm replacement").fill("RESTORE");
    assert.equal(await restorePreview.getByRole("button", { name: "Restore this backup", exact: true }).isEnabled(), true);
    await restorePreview.getByRole("button", { name: "Close preview", exact: true }).click();
    await restorePreview.waitFor({ state: "hidden" });
    // The finished Practice Lab mistake now has a direct route to a matching
    // original lesson and to exact-question AI investigation. Neither requires
    // a model call or exposes unfinished exam answers.
    console.log("PASS: Snapshot preview, typed restore, JSON import and recovery after reload.");
    const restoreNav=restorePage.getByRole("navigation",{name:"Main navigation"});
    // Hybrid V2 exposes learning tools directly in grouped navigation.
    await restoreNav.getByRole("button",{name:"Mistake-to-Mastery",exact:true}).click();
    await restorePage.getByRole("heading",{name:"Mistake-to-Mastery",level:2}).waitFor();
    const notebook=restorePage.getByRole("region",{name:"Completed mistake review"});
    // Filters must not leak completed Practice Lab results into the SAT-exam view.
    const notebookSource=notebook.getByRole("combobox",{name:"Source"});
    const practiceQuestion=notebook.getByRole("article", { name: "Which word best fits the writer's intended meaning?", exact: true });
    await practiceQuestion.waitFor();
    await notebookSource.selectOption("sat-exam");
    assert.equal(await practiceQuestion.count(),0,
      "Only completed SAT exam questions may appear in the exam filter");
    await notebookSource.selectOption("practice");
    await practiceQuestion.waitFor();
    // Keyboard-friendly text search and one-step reset remain usable.
    await notebook.getByRole("searchbox",{name:"Search question"})
      .fill("a question that is not in the completed history");
    const filteredEmptyState=notebook.locator(".mastery-workspace__empty");
    await filteredEmptyState.getByRole("heading",{name:"No mistakes match your filters",exact:true}).waitFor();
    await filteredEmptyState.getByRole("button",{name:"Clear filters",exact:true}).click();
    await practiceQuestion.waitFor();
    await practiceQuestion.getByRole("button",{name:"Explain this mistake"}).click();
    assert.equal(await practiceQuestion.getByRole("button",{
      name:"Hide explanation",
    }).getAttribute("aria-expanded"),"true");
    await practiceQuestion.getByRole("button",{name:"Hide explanation"}).click();
    await practiceQuestion.getByText(/Practice session/).waitFor();
    await notebook.getByRole("button",{
      name:"Study lesson: Words in context",
    }).click();
    await restorePage.getByRole("heading",{name:"Words in context",exact:true}).waitFor();
    await restorePage.getByRole("button",{name:"Concept Library",exact:true}).waitFor();
    await restorePage.getByRole("heading",{name:"Worked example",exact:true}).waitFor();
    await restorePage.getByRole("button",{name:"Mistake-to-Mastery",exact:true}).click();
    await notebook.getByRole("button",{
      name:/Investigate this completed mistake with AI/,
    }).click();
    await restorePage.getByText(
      "Selected completed question: completed-practice-miss-1.",{exact:false},
    ).waitFor();
    // The agent prepares its exact-question goal in a React effect after
    // navigation; field existence alone is not proof the context has loaded.
    await restorePage.waitForFunction(()=>{
      const field=document.querySelector("#study-agent-goal");
      return field instanceof HTMLTextAreaElement &&
        field.value.includes("completed-practice-miss-1");
    },null,{timeout:15000,polling:150});
    assert.match(await restorePage.getByLabel("What would you like the agent to do?").inputValue(),
      /completed-practice-miss-1/,
      "Agent should investigate the exact reviewed mistake, not an unrelated score.");
    let bankRequests = 0;
    restorePage.on("request", request => {
      if (new URL(request.url()).pathname === "/api/questions") bankRequests += 1;
    });
    await restoreNav.getByRole("button",{name:"Question Bank",exact:true}).click();
    await restorePage.locator("#workspace-main-content").getByRole("heading",{name:"Question Bank",level:2,exact:true}).waitFor();
    const bankQuestions = restorePage.locator("[data-question-id]");
    assert.equal(await bankQuestions.count(),0);
    await restorePage.getByRole("button",{name:/Reading & Writing/}).click();
    await restorePage.getByRole("heading",{name:"Reading & Writing",exact:true}).waitFor();
    assert.equal(await bankQuestions.count(),0);
    assert.equal(bankRequests,0);
    await restorePage.getByRole("button",{name:/Craft & Structure/}).click();
    await bankQuestions.first().waitFor();
    const questionIds = await bankQuestions.evaluateAll(articles => articles.map(article => article.dataset.questionId));
    assert.ok(questionIds.length > 0);
    assert.equal(new Set(questionIds).size,questionIds.length);
    await bankQuestions.first().getByRole("button",{name:"Reveal answer",exact:true}).click();
    await bankQuestions.first().getByText("Solution & Explanation").waitFor();
    await bankQuestions.first().locator(".bank-drill__primary-actions button").last().click();
    await restorePage.locator(".bank-drill__position").getByText(/Question 2/).waitFor();
    const secondId=await bankQuestions.first().getAttribute("data-question-id");
    await restorePage.reload({waitUntil:"domcontentloaded"});
    await restorePage.locator(".bank-drill__position").getByText(/Question 2/).waitFor();
    assert.equal(await bankQuestions.first().getAttribute("data-question-id"),secondId);
    const difficulty=restorePage.locator("#question-bank-difficulty");
    const skill=restorePage.locator("#question-bank-skill");
    const search=restorePage.locator("#question-bank-search");
    await difficulty.selectOption("medium");
    await skill.selectOption("words-context");
    await search.fill("traced");
    await bankQuestions.first().getByText(/What does .traced. mean in context/).waitFor();
    await restoreNav.getByRole("button",{name:"Overview",exact:true}).click();
    await search.waitFor({state:"detached"});
    await restoreNav.getByRole("button",{name:"Question Bank",exact:true}).click();
    await bankQuestions.first().getByText(/What does .traced. mean in context/).waitFor();
    assert.equal(await difficulty.inputValue(),"medium");
    assert.equal(await skill.inputValue(),"words-context");
    assert.equal(await search.inputValue(),"traced");
    console.log("PASS: Question Bank position on reload and scoped search, difficulty and skill after navigation.");

    await openStudentSettings(restorePage);
    await restorePage.getByLabel("Location (optional)").fill("Cairo, Egypt");
    await restorePage.getByLabel("Target SAT score").fill("1510");
    const profileSaved = restorePage.waitForResponse(response =>
      new URL(response.url()).pathname === "/api/workspace" && response.request().method() === "PUT" && response.ok(),
    );
    await restorePage.getByRole("button",{name:"Save profile"}).click();
    await profileSaved;
    await restorePage.locator(".hybrid-topbar-sync").getByText(/Cloud synced|Saved locally/).waitFor();
    await restorePage.reload({waitUntil:"domcontentloaded"});
    await openStudentSettings(restorePage);
    assert.equal(await restorePage.getByLabel("Location (optional)").inputValue(),"Cairo, Egypt");
    assert.equal(await restorePage.getByLabel("Target SAT score").inputValue(),"1510");

    // Mobile viewport acceptance: a student must be able to reach settings,
    // use the menu, and view SAT sections without horizontal page overflow.
    await restorePage.setViewportSize({width:390,height:844});
    const mobileMenu=restorePage.getByRole("button",{name:"Open navigation"});
    await mobileMenu.waitFor();
    await mobileMenu.click();
    const mobileNav=restorePage.getByRole("navigation",{name:"Main navigation"});
    await mobileNav.getByRole("button",{name:"Overview",exact:true}).click();
    await mobileMenu.click();
    await mobileNav.getByRole("button",{name:"SAT Exams",exact:true}).click();
    await restorePage.getByRole("heading",{name:"SAT Exams",exact:true}).waitFor();
    assert.equal(await restorePage.getByRole("button",{
      name:"Open navigation",
    }).getAttribute("aria-expanded"),"false",
    "Navigation must close after the learner selects a page.");
    const widths=await restorePage.evaluate(()=>({
      viewport:window.innerWidth,
      document:document.documentElement.scrollWidth,
    }));
    assert.ok(widths.document<=widths.viewport+2,
      "Mobile SAT UI should not require horizontal page scrolling: "+
      JSON.stringify(widths));

    // Simulate a SAT Reading module running out of time while offline.
    // The first timed submission fails; the client must retry automatically,
    // without the learner pressing "Retry timed submission".
    const liveExam=await student.evaluate(async()=>{
      const response=await fetch("/api/workspace",{
        cache:"no-store",headers:{"X-SAT-Request":"1"},
      });
      return (await response.json()).data?.activeExam?.id;
    });
    assert.match(liveExam,/^[a-f0-9-]{36}$/i);
    let interruptedTimedSubmit=0;
    let clientClockExpired=false;
    const activeExamPath=`/api/exams/${liveExam}`;
    await student.route(url=>url.pathname===activeExamPath,async route=>{
      const request=route.request();
      if(request.method()==="GET" && !clientClockExpired){
        // Test the actual browser timeout/retry path without expiring the
        // persistent server session first. Otherwise GET may advance the
        // module before the client sends its timed submit, making this test
        // incorrectly report that automatic submission never happened.
        const serverResponse=await route.fetch();
        const view=await serverResponse.json();
        if(serverResponse.ok() && view?.module && view.moduleIndex===0){
          view.module.deadline=new Date(Date.now()-1500).toISOString();
          clientClockExpired=true;
          await route.fulfill({response:serverResponse,json:view});
          return;
        }
        await route.fulfill({response:serverResponse});
        return;
      }
      if(request.method()==="POST" &&
          request.postData()?.includes('"action":"submit"') &&
          interruptedTimedSubmit===0){
        interruptedTimedSubmit++;
        assert.equal(request.postDataJSON().auto, true);
        // The first POST never reaches the server. Expire the isolated
        // module now so retry happens after both clocks have elapsed.
        await expireCurrentSatModule(liveExam);
        await route.fulfill({
          status:503,contentType:"application/json",
          body:JSON.stringify({error:"Simulated interrupted connection"}),
        });
      }else await route.continue();
    });
    // The client receives a zero-second timer and must submit without a
    // button press; the first POST is interrupted and then retried.
    const confirmedTimedRetry=student.waitForResponse(response=>
      new URL(response.url()).pathname===activeExamPath &&
      response.request().method()==="POST" &&
      response.request().postData()?.includes('"action":"submit"') && response.ok(),
    );
    await student.reload({waitUntil:"domcontentloaded"});
    await openDigitalSatExams(student);
    const timedRetryResponse=await confirmedTimedRetry;
    assert.equal(clientClockExpired,true,"The browser must receive an expired deadline.");
    assert.equal(interruptedTimedSubmit,1,"The browser must retry after one interrupted automatic submission.");
    assert.equal((await timedRetryResponse.json()).moduleIndex,1,"The server confirms that the retry advances to Reading and Writing module 2.");
    // Still inside the distraction-free exam. The general sidebar is hidden;
    // the exam runner advances in place after the server confirms the retry.
    await student.locator(".exam-active-header").waitFor();
    try {
      await student.waitForFunction(()=>{
        const buttons=[...document.querySelectorAll("button")];
        return !buttons.some(button=>
          button.textContent?.trim().includes("Retry timed submission") &&
          button.getClientRects().length>0);
      },null,{timeout:10000,polling:200});
    }catch{
      const visibleExam=await student.locator(".exam-active-header").allTextContents();
      const prompts=await student.locator(".notice,[role=alert]").allTextContents();
      throw Error("SAT timeout submission reached server but browser did not render the next module. "+
        "Header: "+JSON.stringify(visibleExam.slice(0,2))+
        " Alerts: "+JSON.stringify(prompts.slice(0,5)));
    }

    const extend = student.getByRole("button",{name:"Extend practice time",exact:true});
    student.once("dialog", dialog => void dialog.accept());
    const extension = student.waitForResponse(response =>
      new URL(response.url()).pathname === activeExamPath &&
      response.request().method() === "POST" &&
      response.request().postDataJSON().action === "extend" && response.ok());
    await extend.click();
    const extended = await (await extension).json();
    assert.equal(extended.moduleIndex,1);
    assert.equal(extended.module.durationSeconds,32 * 60 * 1.5);
    await student.getByText("Extended practice time · 1.5×",{exact:true}).waitFor();
    assert.equal(await extend.count(),0);

    // Manual submission is a separate, explicit action. This verifies
    // that reviewing an unanswered module never submits prematurely, but
    // confirming it advances to the server-enforced SAT break.
    await student.getByRole("button",{name:"Submit module",exact:true}).click();
    const finalCheckpoint=student.getByRole("region",{name:"Review module before submission"});
    await finalCheckpoint.getByRole("heading",{name:"Review before submitting"}).waitFor();
    assert.match(await finalCheckpoint.innerText(),/unanswered/i);
    const confirmedSubmit=student.waitForResponse(response=>
      response.url().includes("/api/exams/") &&
      response.request().method()==="POST" &&
      response.request().postData()?.includes('"action":"submit"') &&
      response.status()===200,
    );
    await finalCheckpoint.getByRole("button",{name:"Confirm submit module"}).click();
    assert.equal((await confirmedSubmit).status(),200,
      "Explicit confirmation must submit the SAT module to the server.");
    await student.getByRole("region",{name:"Scheduled exam break"}).waitFor({timeout:20000});
    const breakScreen=student.getByRole("region",{name:"Scheduled exam break"});
    await breakScreen.getByRole("heading",{name:"10-minute break before Math"}).waitFor();
    await breakScreen.getByRole("timer",{name:"Break remaining"}).waitFor();
    assert.equal(await breakScreen.getByRole("button",{name:"Continue to Math",exact:true}).isDisabled(),true);
    assert.equal(await student.locator(".exam-session-clock").count(),0,"Break uses only one timer");
    assert.equal(await student.locator(".exam-question").count(),0,"No question surface during the break");
    await breakScreen.getByRole("heading",{name:"Math · Module 1",exact:true}).waitFor();
    if (process.env.SAT_TEST_ARTIFACT_DIR) {
      await student.locator(".toast-react").waitFor({ state: "hidden" });
      await student.screenshot({ path: join(process.env.SAT_TEST_ARTIFACT_DIR, `workspaces-exam-break-${alternateMode}.png`) });
    }

    // Expire only the isolated test fixture's break, then exercise both
    // full-length Math modules and the numeric-entry controls in Chromium.
    const fullLengthExamId=await student.evaluate(async()=>{
      const response=await fetch("/api/workspace",{
        cache:"no-store",headers:{"X-SAT-Request":"1"},
      });
      const active=(await response.json()).data?.activeExam;
      return active?.id;
    });
    assert.match(fullLengthExamId,/^[a-f0-9-]{36}$/i);
    await expireCurrentSatBreak(fullLengthExamId);
    await student.reload({waitUntil:"domcontentloaded"});
    await openDigitalSatExams(student);
    // This deliberate reload can interrupt the separate workspace autosave.
    // Resolve its protected copy before testing later persisted study actions.
    await resolveProtectedCloudCopy(student);
    await student.getByRole("region",{name:"Scheduled exam break"}).waitFor();
    await student.getByRole("heading",{name:"Your break is complete",exact:true}).waitFor();
    await student.getByRole("button",{name:"Continue to Math",exact:true}).click();

    const readActiveMathModule=async()=>student.evaluate(async()=>{
      const workspaceResponse=await fetch("/api/workspace",{
        cache:"no-store",headers:{"X-SAT-Request":"1"},
      });
      const active=(await workspaceResponse.json()).data?.activeExam;
      if(!active?.id||!active.accessToken)throw Error("Active SAT exam credentials are unavailable.");
      const response=await fetch("/api/exams/"+encodeURIComponent(active.id),{
        cache:"no-store",headers:{"X-SAT-Request":"1","X-Exam-Token":active.accessToken},
      });
      const view=await response.json();
      if(!response.ok||!view.module)throw Error("The Math module could not be loaded.");
      return {moduleIndex:view.moduleIndex,questions:view.module.questions.map(q=>({
        id:q.id,answerType:q.answerType,
      }))};
    });
    const waitForActiveMathModule=async(expectedIndex)=>{
      await waitForPageData(student, async expectedIndex=>{
        const workspaceResponse=await fetch("/api/workspace",{
          cache:"no-store",headers:{"X-SAT-Request":"1"},
        });
        if(!workspaceResponse.ok)return false;
        const active=(await workspaceResponse.json()).data?.activeExam;
        if(!active?.id||!active.accessToken)return false;
        const response=await fetch("/api/exams/"+encodeURIComponent(active.id),{
          cache:"no-store",headers:{"X-SAT-Request":"1","X-Exam-Token":active.accessToken},
        });
        if(!response.ok)return false;
        const view=await response.json();
        return view.moduleIndex===expectedIndex&&view.module?.section==="math"&&
          view.module.questions.length===22;
      },expectedIndex,`The saved SAT exam must advance to Math module ${expectedIndex-1}.`);
      return readActiveMathModule();
    };
    await waitForActiveMathModule(2);
    const answerOneNumericQuestion=async(value)=>{
      const module=await readActiveMathModule();
      assert.equal(module.questions.length,22);
      const numericIndex=module.questions.findIndex(question=>question.answerType==="numeric");
      assert.ok(numericIndex>=0,"Every full-length Math module must include numeric-entry questions.");
      const questionMapToggle=student.getByRole("button",{name:"Question map",exact:true});
      if(await questionMapToggle.getAttribute("aria-expanded")!=="true")
        await questionMapToggle.click();
      await student.getByRole("button",{name:new RegExp("^Question "+(numericIndex+1)+",")}).click();
      const saved=student.waitForResponse(response=>
        response.url().includes("/api/exams/")&&
        response.request().method()==="POST"&&
        response.request().postData()?.includes('"action":"save-one"')&&
        response.status()===200,
      );
      await student.getByLabel("Math student-produced response").fill(value);
      await saved;
      await student.getByRole("status",{name:"Exam answer save status"})
        .getByText("Saved",{exact:true}).waitFor();
      return module;
    };
    const firstFullMath=await readActiveMathModule();
    assert.equal(firstFullMath.moduleIndex,2);
    assert.equal(firstFullMath.questions.filter(question=>question.answerType==="numeric").length,6);
    await answerOneNumericQuestion("1/4");
    const submitFullLengthModule=async(finalModule=false)=>{
      await student.getByRole("button",{
        name:finalModule?"Finish exam":"Submit module",exact:true,
      }).click();
      const checkpoint=student.getByRole("region",{name:"Review module before submission"});
      await checkpoint.waitFor();
      await checkpoint.getByRole("button",{
        name:finalModule?"Confirm finish exam":"Confirm submit module",exact:true,
      }).click();
    };
    await submitFullLengthModule();
    const secondFullMath=await waitForActiveMathModule(3);
    assert.equal(secondFullMath.moduleIndex,3);
    assert.equal(secondFullMath.questions.length,22);
    assert.equal(secondFullMath.questions.filter(question=>question.answerType==="numeric").length,6);
    await answerOneNumericQuestion("3/4");
    await submitFullLengthModule(true);
    await student.getByRole("heading",{name:"Your exam results",exact:true}).waitFor();
    await student.getByRole("heading",{name:"Section performance",exact:true}).waitFor();
    assert.match(await student.locator(".exam-results-metric").first().innerText(),/\/98/);
    await student.getByText(/Student-produced Math responses:\s*\d+\/12 correct/).waitFor();
    await student.getByText("Submission receipt · SAT-" + liveExam,{exact:true}).waitFor();
    console.log("PASS: Chromium full-length 98-question SAT journey, break recovery, numeric Math and completed results.");

    // Continue with a compact exam to cover the shorter flow, Math tools,
    // results navigation and learning handoffs.
    await student.getByRole("button",{name:"Back to exam catalog",exact:true}).click();
    await student.getByRole("button",{name:"Open practice tests",exact:true}).click();
    const startCompact=student.getByRole("button",{name:"Start timed mock",exact:true});
    await startCompact.waitFor();
    await startCompact.click();
    await student.getByRole("heading",{name:"Before you begin",exact:true}).waitFor();
    await student.getByRole("button",{name:"Continue to directions",exact:true}).click();
    await student.getByRole("button",{name:"Continue to confirmation",exact:true}).click();
    const beginCompact=student.getByRole("button",{name:"Begin timed exam",exact:true});
    await student.getByRole("checkbox",{
      name:/I understand that the timer starts immediately/,
    }).check();
    await beginCompact.click();
    await student.locator(".exam-active-header").waitFor();

    const submitCompactModule=async(finalModule=false)=>{
      await student.getByRole("button",{
        name:finalModule?"Finish exam":"Submit module",exact:true,
      }).click();
      const checkpoint=student.getByRole("region",{name:"Review module before submission"});
      await checkpoint.waitFor();
      await checkpoint.getByRole("button",{
        name:finalModule?"Confirm finish exam":"Confirm submit module",exact:true,
      }).click();
    };
    await submitCompactModule();
    await student.locator(".exam-session-identity").getByText("Module 2 of 2",{exact:true}).waitFor();
    await submitCompactModule();
    await student.getByRole("button",{name:"Calculator",exact:true}).waitFor();

    // Exercise the in-exam calculator, graph and reference sheet.
    const { checkCalculators } = await import("./test-desmos-browser.mjs");
    const mathTools=student.getByRole("dialog",{name:"SAT Studio Math tools"});
    const openCalculator = () => student.getByRole("button",{name:"Calculator",exact:true}).click();
    await checkCalculators(student, mathTools, openCalculator);
    await mathTools.getByLabel("Calculate an expression").fill("2+2");
    assert.match(await mathTools.locator(".exam-calculation-result").innerText(),/4/);
    await mathTools.getByRole("button",{name:"Calculator",exact:true}).click();
    await mathTools.getByLabel("Graph y = f(x)").fill("x^2");
    await mathTools.getByRole("img",{name:"Graph of y = x^2"}).waitFor();
    await mathTools.getByRole("button",{name:"Reference",exact:true}).click();
    await mathTools.getByRole("heading",{name:"Common Math formulas",exact:true}).waitFor();
    await mathTools.getByRole("button",{name:"Close Math tools"}).click();
    await openCalculator();
    assert.equal(await mathTools.getByLabel("Calculate an expression").inputValue(), "2+2");
    await student.keyboard.press("Escape");
    await mathTools.waitFor({state:"hidden"});

    await submitCompactModule();
    await student.getByRole("button",{name:"Finish exam",exact:true}).waitFor();
    await submitCompactModule(true);
    await student.getByRole("heading",{name:"Your exam results",exact:true}).waitFor();
    await student.getByRole("heading",{name:"Section performance",exact:true}).waitFor();
    assert.match(await student.locator(".exam-results-section-breakdown").innerText(),/Reading & Writing/);
    assert.match(await student.locator(".exam-results-section-breakdown").innerText(),/Math/);
    console.log("PASS: Chromium compact SAT journey, calculator, graphing, formula reference and completed results.");

    // The result can return to the catalog without showing a stale empty session.
    await student.getByRole("button",{name:"Back to exam catalog",exact:true}).click();
    await student.getByRole("button",{name:"Open practice tests",exact:true}).waitFor();
    await switchStudentWorkspace(student, "ai");

    const openLatestResult=async()=>{
      await openDigitalSatExams(student);
      await student.getByRole("button",{name:/Review results/}).first().click();
      await student.getByRole("heading",{name:"Section performance",exact:true}).waitFor();
    };
    await openLatestResult();
    const addStudyTask=student.getByRole("button",{name:"Add to study plan",exact:true}).first();
    await addStudyTask.waitFor();
    const examTaskSaved=student.waitForResponse(response=>
      new URL(response.url()).pathname==="/api/workspace" && response.request().method()==="PUT" &&
      response.request().postData()?.includes("after SAT exam") && response.ok());
    await addStudyTask.click();
    await student.getByRole("heading",{name:/^study planner$/i,level:2}).waitFor();
    assert.equal(await student.getByRole("combobox", { name: "Study task filter" }).inputValue(), "unscheduled");
    await student.getByRole("region", { name: "Study tasks", exact: true }).getByText(/Review .* after SAT exam/).waitFor();
    await examTaskSaved;

    await openLatestResult();
    await student.getByRole("button",{name:"Practice this skill",exact:true}).first().click();
    await student.getByRole("heading",{name:"Choose your next practice set",exact:true}).waitFor();

    await openLatestResult();
    await student.getByRole("button",{name:"Ask SAT Study Tutor",exact:true}).click();
    await student.getByRole("heading",{name:"Ask the AI Study Tutor",exact:true}).waitFor();

    // Route-level acceptance for every remaining student destination. These
    // checks exercise the actual sidebar navigation and require each route to
    // render its contextual workspace header, not merely exist in the menu.
    const studentRouteSmoke = [
      ["LEARNING", "Question Bank"],
      ["LEARNING", "Lessons"],
      ["LEARNING", "Vocabulary"],
      ["LEARNING", "SAT Resources"],
      ["MY PROGRESS", "Mistake-to-Mastery"],
      ["MY PROGRESS", "Analytics"],
      ["MY PROGRESS", "Score Progress"],
      ["MY PROGRESS", "Study Planner"],
      ["MY PROGRESS", "Calendar"],
      ["MY PROGRESS", "Saved Questions"],
      ["MY CLASSROOM", "My Teachers"],
      ["PERSONAL", "AI Study Agent"],
      ["PERSONAL", "Parent Connections"],
      ["PERSONAL", "Plans & Billing"],
      ["PERSONAL", "Profile & Settings"],
    ];
    for (const [groupName, destination] of studentRouteSmoke) {
      const group = student.getByRole("button", { name: groupName, exact: true });
      if (await group.getAttribute("aria-expanded") === "false") await group.click();
      await studentNav.getByRole("button", { name: destination, exact: true }).click();
      const pageHeadings = student.locator("#workspace-main-content").locator("h1:visible, h2:visible, h3:visible");
      assert.ok(await pageHeadings.count() > 0,
        destination + " must render its own meaningful page heading.");
      assert.equal(await student.locator("#workspace-main-content").isVisible(), true,
        destination + " must render inside the student workspace.");
      const routeWidth = await student.evaluate(() => ({
        viewport: window.innerWidth,
        document: document.documentElement.scrollWidth,
      }));
      assert.ok(routeWidth.document <= routeWidth.viewport + 2,
        destination + " must not create horizontal page overflow: " + JSON.stringify(routeWidth));
    }
    // Re-open the consent screen after the route sweep so its privacy
    // controls are checked while that screen is actually active.
    const finalPersonalGroup = student.getByRole("button", { name: "PERSONAL", exact: true });
    if (await finalPersonalGroup.getAttribute("aria-expanded") === "false") await finalPersonalGroup.click();
    await studentNav.getByRole("button", { name: "Parent Connections", exact: true }).click();
    await student.locator(".role-operation-page .role-operation-header").waitFor({ state: "visible" });
    await student.locator("#workspace-main-content").getByRole("heading", { name: "Parent Connections", exact: true }).waitFor();
    await student.getByText(/parent/i).first().waitFor();
    await studentNav.getByRole("button", { name: "Profile & Settings", exact: true }).click();
    await student.getByRole("heading", { name: "Profile & Settings", level: 2, exact: true }).waitFor();

    assert.deepEqual(issues, [], "Browser console must not contain uncaught JS errors");
    console.log("PASS: Chromium classroom workflows, full-length SAT Math numeric entry, compact exam tools, recovery and learning handoffs.");
  } catch (error) {
    const directory = process.env.SAT_TEST_ARTIFACT_DIR;
    if (directory) await mkdir(directory, { recursive: true });
    for (const [index, context] of contexts.entries()) {
      const page = context.pages().at(-1);
      if (!page || page.isClosed()) continue;
      const path = new URL(page.url()).pathname;
      const headings = await page.locator("h1:visible,h2:visible,h3:visible,[role=alert]").allTextContents().catch(() => []);
      console.error("Browser failure context", index, path, JSON.stringify(headings.slice(0, 14)));
      if (directory) await page.screenshot({ path: join(directory, `baseline-failure-${index}.png`), fullPage: true }).catch(() => {});
    }
    throw error;
  } finally {
    for (const context of contexts) await context.close().catch(() => {});
    await browser.close();
  }
}
