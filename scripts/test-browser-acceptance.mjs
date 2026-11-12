/**
 * Real Chromium acceptance checks against the same isolated Redis fixture
 * used by scripts/test-integration.mjs. No live accounts or production URLs.
 */
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { readFile } from "node:fs/promises";

export async function runSatBrowserAcceptance({
  base, studentEmail, studentPassword, restoreStudentEmail, restoreStudentPassword,
  teacherCookie, adminCookie, studentName, roomName, joinCode, quizTitle,
  timedQuizTitle,expireClassroomAttempt,expireCurrentSatModule,
}) {
  const browser = await chromium.launch({ headless: true });
  const contexts = [];
  const issues = [];
  const openAccount = async (cookie, role="student") => {
    assert.match(cookie ?? "", /^sat_session_next=/);
    const [name, value] = cookie.split(";")[0].split("=");
    const context = await browser.newContext({
      baseURL: base, viewport: { width: 1440, height: 900 },
    });
    contexts.push(context);
    await context.addCookies([{ name, value, url: base, httpOnly: true, sameSite: "Lax" }]);
    const page = await context.newPage();
    page.on("pageerror", error => issues.push(error.message));
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: role==="admin" ? "Manage accounts" : "Classrooms", exact: true }).first().waitFor();
    return page;
  };
  const openStudentViaLogin = async (email=studentEmail,password=studentPassword) => {
    const context = await browser.newContext({
      baseURL: base, viewport: { width: 1440, height: 900 },
    });
    contexts.push(context);
    const page = await context.newPage();
    page.on("pageerror", error => issues.push(error.message));
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "Welcome back" }).waitFor();
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in to your workspace" }).click();
    await page.getByRole("button", { name: "Classrooms", exact: true }).waitFor();
    return page;
  };
  const enterExam=async(page,exam)=>{
    const title=exam==="sat"?"Digital SAT":exam==="est-i"?"EST I":"Enhanced ACT";
    const entry=page.getByRole("button",{name:"Enter "+title,exact:false});
    if(!(await entry.isVisible()))
      await page.getByRole("button",{name:"Switch Exam",exact:true}).click();
    await entry.click();
  };
  const resolveProtectedCloudCopy=async page=>{
    const banner=page.getByRole("alert",{name:"Cloud save requires attention"});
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
    await banner.getByRole("button",{name:"Load latest cloud version"}).click();
    assert.ok(await banner.isVisible(),
      "Declining recovery must preserve the unsynced browser copy.");
    page.once("dialog",dialog=>{void dialog.accept();});
    await banner.getByRole("button",{name:"Load latest cloud version"}).click();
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
    await page.getByRole("button", { name: "Classrooms", exact: true }).click();
    await page.getByPlaceholder("A1B2C3D4E5").or(
      page.getByRole("heading", { name: "Instructor Classrooms" }),
    ).waitFor();
  };
  const openRoom = async page => {
    const room = page.getByRole("button", { name: "Open " + roomName });
    await room.waitFor();
    await room.click();
    await page.getByRole("heading", { name: "Assignments, quizzes & exams" }).waitFor();
  };

  try {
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
    const teacher = await openAccount(teacherCookie);
    const admin = await openAccount(adminCookie,"admin");
    await student.getByText("STUDENT / DIGITAL SAT",{exact:true}).waitFor();
    await teacher.getByText("INSTRUCTOR / SAT STUDIO",{exact:true}).waitFor();
    await admin.getByRole("heading",{name:"Platform control center"}).waitFor();
    const studentNav=student.getByRole("navigation",{name:"Main navigation"});
    const teacherNav=teacher.getByRole("navigation",{name:"Main navigation"});
    const adminNav=admin.getByRole("navigation",{name:"Main navigation"});
    assert.equal(await studentNav.getByRole("button",{name:"Manage accounts"}).count(),0);
    assert.equal(await teacherNav.getByRole("button",{name:"Manage accounts"}).count(),0);
    assert.equal(await adminNav.getByRole("button",{name:"Classrooms"}).count(),0);
    await adminNav.getByRole("button",{name:"Manage accounts"}).click();
    await admin.getByRole("heading",{name:"Registered accounts"}).waitFor();
    await admin.getByLabel("Registered email").fill("teacher@example.test");
    await admin.getByRole("button",{name:"Find user"}).click();
    await admin.getByText("Role: student → instructor").waitFor();

    // A student first requests to join; only the owner can approve them.
    await navigateToClassrooms(student);
    await student.getByPlaceholder("A1B2C3D4E5").fill(joinCode);
    await student.getByRole("button", { name: "Request to join" }).click();
    await student.getByText("Approval pending").first().waitFor();

    await navigateToClassrooms(teacher);
    await openRoom(teacher);
    await teacher.getByRole("button", { name: "Approve " + studentName }).click();
    await teacher.getByText("No pending requests.").waitFor();

    await student.getByRole("button", { name: "Refresh", exact: true }).click();
    await openRoom(student);

    // Student takes an assigned SAT quiz, saves an answer, and reloads.
    const quiz = student.locator(".academy-activity").filter({ hasText: quizTitle });
    await quiz.getByRole("button", { name: /Start quiz/i }).click();
    const firstChoice = student.locator(".academy-question .academy-choices .option").first();
    await firstChoice.waitFor();
    const saved = student.waitForResponse(response =>
      response.url().includes("/attempt") &&
      response.request().method() === "POST" &&
      response.request().postData()?.includes('"action":"save"'),
    );
    await firstChoice.click();
    const savedResponse = await saved;
    assert.equal(savedResponse.status(), 200, "Quiz answer autosave must succeed");

    await student.reload({ waitUntil: "domcontentloaded" });
    await navigateToClassrooms(student);
    await openRoom(student);
    await student.locator(".academy-activity").filter({ hasText: quizTitle })
      .getByRole("button", { name: /Start quiz/i }).click();
    const restored = student.locator(".academy-question .academy-choices .option").first();
    await restored.waitFor();
    assert.ok((await restored.getAttribute("class"))?.includes("selected"),
      "The browser must show the server-restored choice after reloading.");
    await student.getByRole("button", { name: "Submit answers" }).click();
    await student.getByRole("heading", { name: "Graded submission" }).waitFor();
    // Confirm a different browser session can recover the completed work.
    // A PUT response alone doesn't guarantee the correct revision was saved.
    await student.waitForFunction(async quizTitle => {
      const response = await fetch("/api/workspace", {
        cache: "no-store", headers: { "X-SAT-Request": "1" },
      });
      if (!response.ok) return false;
      const stored = await response.json();
      return stored.data?.practices?.some(item =>
        item.category === "Classroom · " + quizTitle);
    }, quizTitle, { timeout: 20_000, polling: 500 });

    // Teacher sees the submission, gives feedback, and the learner reads it.
    await teacher.getByRole("button", { name: "Refresh", exact: true }).click();
    const feedback = teacher.locator('[aria-label="Instructor feedback"]')
      .locator(".academy-question").filter({ hasText: quizTitle });
    await feedback.waitFor();
    await feedback.getByRole("button", { name: /Write feedback/i }).click();
    await feedback.getByRole("textbox", { name: "Feedback to student" })
      .fill("Good effort on the original SAT quiz. Review the explanation.");
    await feedback.getByRole("button", { name: "Save feedback" }).click();
    await feedback.getByText("Saved feedback: Good effort on the original SAT quiz.", { exact: false }).waitFor();

    await student.reload({ waitUntil: "domcontentloaded" });
    await navigateToClassrooms(student);
    await openRoom(student);
    await student.locator(".academy-activity").filter({ hasText: quizTitle })
      .getByRole("button", { name: /Review answers/i }).click();
    await student.getByText("Good effort on the original SAT quiz.", { exact: false }).waitFor();

    // Timed classroom acceptance: after one answer is saved, the clock
    // expires. The first automatic submission fails, but the browser must
    // retry within the one-minute grace window without a manual click.
    await student.locator(".academy-activity").filter({hasText:timedQuizTitle})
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
    await student.locator(".academy-activity").filter({hasText:timedQuizTitle})
      .getByRole("button",{name:/Start quiz/i}).click();
    await student.getByRole("heading",{name:"Graded submission"})
      .waitFor({timeout:20000});
    assert.equal(timedSubmitFailures,1,
      "Timed classroom submission must retry after the network outage.");
    await student.unrouteAll({behavior:"ignoreErrors"});

    // Enter the independent SAT workspace before starting a full-length exam.
    await enterExam(student,"sat");
    await student.getByRole("button", { name: "SAT Exams", exact: true }).click();
    await student.getByRole("button", { name: "Start 98-question practice" }).click();
    await student.locator(".exam-active-header").waitFor();
    await student.waitForFunction(async () => {
      const response = await fetch("/api/workspace", {
        cache: "no-store", headers: { "X-SAT-Request": "1" },
      });
      if (!response.ok) return false;
      const stored = await response.json();
      return typeof stored.data?.activeExam?.id === "string" &&
        stored.data.activeExam.id.length > 0;
    }, null, { timeout: 20_000, polling: 500 });
    const examOption = student.locator(".exam-question .academy-choices .option").first();
    await examOption.waitFor();
    const examSaved = student.waitForResponse(response =>
      response.url().includes("/api/exams/") &&
      response.request().method() === "POST" &&
      response.request().postData()?.includes('"action":"save-one"'),
    );
    await examOption.click();
    assert.equal((await examSaved).status(), 200, "SAT exam autosave must succeed");
    await student.reload({ waitUntil: "domcontentloaded" });
    await enterExam(student,"sat");
    await student.getByRole("button", { name: "SAT Exams", exact: true }).click();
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
      await enterExam(student,"sat");
      await student.getByRole("button",{name:"SAT Exams",exact:true}).click();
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
      assert.ok((await student.locator(".exam-question .academy-choices .option").first()
        .getAttribute("class"))?.includes("selected"),
        "Refreshing the cloud workspace must not erase server-confirmed exam answers.");
    }

    // Verify session termination and reauthentication don't discard a
    // server-confirmed SAT attempt. This exercises real UI login/logout.
    const logoutNetwork=[];
    student.on("response",response=>{
      if (/\/api\/(?:auth\/logout|workspace)/.test(response.url()))
        logoutNetwork.push(response.request().method()+" "+response.status()+
          " "+new URL(response.url()).pathname);
    });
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
    await student.getByLabel("Password").fill(studentPassword);
    await student.getByRole("button", { name: "Sign in to your workspace" }).click();
    await student.getByRole("button", { name: "Switch Exam", exact: true }).waitFor();
    await enterExam(student,"sat");
    await student.getByRole("button", { name: "SAT Exams", exact: true }).click();
    await student.locator(".exam-active-header").waitFor();
    assert.ok((await student.locator(".exam-question .academy-choices .option").first()
      .getAttribute("class"))?.includes("selected"),
      "The same SAT exam answer should survive browser sign-out and re-login.");

    // A normal JSON backup is safe to share privately and cannot transfer a
    // live unfinished-exam capability. The actual server exam stays resumable.
    await student.getByRole("button",{name:"Settings",exact:true}).click();
    const backupDownload=student.waitForEvent("download");
    await student.getByRole("button",{name:"Export JSON backup"}).click();
    const safeDownload=await backupDownload;
    assert.equal(safeDownload.suggestedFilename(),"sat-studio-backup.json");
    const savedBackup=JSON.parse(await readFile(await safeDownload.path(),"utf8"));
    assert.equal(savedBackup.activeExam,undefined,
      "Manual progress exports must not leak temporary exam access tokens.");
    assert.ok(Array.isArray(savedBackup.tests));
    const serverStillHasExam=await student.evaluate(async()=>{
      const response=await fetch("/api/workspace",{
        cache:"no-store",headers:{"X-SAT-Request":"1"},
      });
      const stored=await response.json();
      return Boolean(stored.data?.activeExam?.id &&
        stored.data.activeExam.accessToken);
    });
    assert.equal(serverStillHasExam,true,
      "A sanitized backup must not remove the active server exam.");

    // Disaster-recovery acceptance drill: use a completely different
    // learner with an original test score and task saved in private cloud.
    // Download their actual historical snapshot, make later changes, then
    // upload the snapshot through the normal Settings restore control.
    const restorePage=await openStudentViaLogin(
      restoreStudentEmail,restoreStudentPassword);
    await restorePage.getByRole("button",{name:"Settings",exact:true}).click();
    await restorePage.getByRole("heading",{
      name:"Private cloud recovery snapshots",
    }).waitFor();
    const historicalDownload=restorePage.waitForEvent("download");
    await restorePage.getByRole("button",{name:"Download snapshot"}).first().click();
    const historicalFile=await historicalDownload;
    assert.match(historicalFile.suggestedFilename(),/^sat-studio-cloud-\d{4}-\d{2}-\d{2}\.json$/);
    const historicalBytes=await readFile(await historicalFile.path());
    const historical=JSON.parse(historicalBytes.toString("utf8"));
    assert.equal(historical.target,1350);
    assert.equal(historical.tests[0].id,"recovery-test-original");
    assert.equal(historical.tasks[0].id,"recovery-task-original");
    assert.equal(historical.activeExam,undefined);
    // A newer version is genuinely committed before restoration.
    await restorePage.getByLabel("Your target SAT score").fill("1520");
    await restorePage.getByRole("button",{name:"Save profile"}).click();
    await restorePage.waitForFunction(async()=>{
      const response=await fetch("/api/workspace",{
        cache:"no-store",headers:{"X-SAT-Request":"1"},
      });
      if(!response.ok)return false;
      return (await response.json()).data?.target===1520;
    },null,{timeout:20000,polling:500});
    restorePage.once("dialog",dialog=>{void dialog.accept();});
    await restorePage.locator('.upload-label input[type="file"]').setInputFiles({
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
    await restorePage.reload({waitUntil:"domcontentloaded"});
    await restorePage.getByRole("button",{name:"Settings",exact:true}).click();
    await restorePage.getByLabel("Your target SAT score").waitFor();
    assert.equal(await restorePage.getByLabel("Your target SAT score").inputValue(),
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

    // Mobile viewport acceptance: a student must be able to reach settings,
    // use the menu, and view SAT sections without horizontal page overflow.
    await restorePage.setViewportSize({width:390,height:844});
    const mobileMenu=restorePage.getByRole("button",{name:"Open navigation"});
    await mobileMenu.waitFor();
    await mobileMenu.click();
    const mobileNav=restorePage.getByRole("navigation",{name:"Main navigation"});
    await mobileNav.getByRole("button",{name:"Switch Exam"}).click();
    await enterExam(restorePage,"sat");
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

    // EST I and enhanced ACT must be separate account-scoped exam routes,
    // not tabs that can overwrite each other's active session or result data.
    await restorePage.setViewportSize({width:1440,height:900});
    await enterExam(restorePage,"est-i");
    await restorePage.getByRole("tab",{name:"Timed exam"}).click();
    await restorePage.getByRole("heading",{
      name:"EST I · Exam workspace",
    }).waitFor();
    await restorePage.getByRole("button",{
      name:"Start timed EST I practice",
    }).click();
    await restorePage.getByText("Section 1/2",{exact:false}).waitFor();
    const estSave=restorePage.waitForResponse(response=>
      response.url().includes("/api/exam-tracks")&&
      response.request().method()==="POST"&&
      response.request().postData()?.includes('"action":"save"'),{
        timeout:15000,
      });
    await restorePage.locator(".exam-question .option").first().click();
    assert.equal((await estSave).status(),200);
    const estSessionId=await restorePage.evaluate(async()=>{
      const result=await fetch("/api/exam-tracks?exam=est-i",{
        headers:{"X-SAT-Request":"1"},cache:"no-store",
      });
      return (await result.json()).active?.id;
    });
    assert.match(estSessionId,/^[a-f0-9-]{36}$/i);
    await restorePage.reload({waitUntil:"domcontentloaded"});
    await enterExam(restorePage,"est-i");
    await restorePage.getByRole("tab",{name:"Timed exam"}).click();
    await restorePage.getByText("Section 1/2",{exact:false}).waitFor();
    assert.ok((await restorePage.locator(".exam-question .option").first()
      .getAttribute("class"))?.includes("selected"),
      "EST I answers must resume after reload.");
    await restorePage.getByRole("button",{
      name:"Submit section & continue",
    }).click();
    await restorePage.getByText("Section 2/2",{exact:false}).waitFor();
    await restorePage.getByRole("button",{
      name:"Submit section & continue",
    }).click();
    await restorePage.getByRole("heading",{
      name:"Completed EST I exam review",
    }).waitFor();
    // Timed exam results must feed the independent EST I dashboard and review.
    await restorePage.getByRole("tab",{name:"Analytics"}).click();
    await restorePage.getByRole("heading",{name:"EST I section analytics"}).waitFor();
    await restorePage.getByText("1 recent timed sections",{exact:false}).first().waitFor();
    await restorePage.getByRole("tab",{name:"Mistakes & review"}).click();
    await restorePage.getByRole("button",{name:"Review timed exam"}).first().click();
    await restorePage.getByRole("region",{name:/Timed exam/}).waitFor();
    // A missed timed-exam skill opens the corresponding original lesson.
    // The review details start collapsed, just as they do for real students.
    const firstMistake=restorePage.getByRole("region",{name:/Timed exam/}).locator("details").first();
    await firstMistake.locator("summary").click();
    await firstMistake.getByRole("button",{name:"Study this skill"}).click();
    const estLessons=restorePage.getByRole("region",{name:"EST I lessons"});
    await estLessons.getByRole("heading",{name:"Skill lessons"}).waitFor();
    const markReviewed=estLessons.getByRole("button",{name:"Mark lesson reviewed"});
    assert.ok(await markReviewed.isDisabled(),
      "A lesson must be checked correctly before marking reviewed.");
    await estLessons.locator(".option").first().click();
    const lessonSaved=restorePage.waitForResponse(response=>
      response.url().includes("/api/exam-study")&&
      response.request().method()==="POST"&&
      response.request().postData()?.includes('"action":"lesson-complete"'));
    await markReviewed.click();
    assert.equal((await lessonSaved).status(),200);
    await restorePage.waitForFunction(async()=>{
      const response=await fetch("/api/exam-study?exam=est-i",{
        headers:{"X-SAT-Request":"1"},cache:"no-store",
      });
      if(!response.ok)return false;
      const data=await response.json();
      return Object.keys(data.study?.lessons??{}).length===1;
    },null,{timeout:15000,polling:400});
    // A verified saved mistake can open a model-backed explanation with
    // no active exam answer keys or browser-supplied scoring accepted.
    await restorePage.getByRole("tab",{name:"Mistakes & review"}).click();
    const previousReview=restorePage.getByRole("region",{name:/Timed exam/});
    await previousReview.waitFor();
    await previousReview.locator("details").first().locator("summary").click();
    await previousReview.getByRole("button",{name:"Ask AI about this mistake"}).first().click();
    const tutorPanel=restorePage.getByRole("region",{name:"EST I AI tutor"});
    await tutorPanel.waitFor();
    await tutorPanel.getByRole("button",{name:"Ask AI tutor"}).click();
    await tutorPanel.getByRole("status",{name:"AI tutor explanation"}).waitFor();
    await tutorPanel.getByText("original skill",{exact:false}).waitFor();
    await restorePage.getByRole("tab",{name:"Study plan"}).click();
    await restorePage.getByLabel("Weekly study time").selectOption("180");
    await restorePage.waitForFunction(async()=>{
      const response=await fetch("/api/exam-study?exam=est-i",{
        headers:{"X-SAT-Request":"1"},cache:"no-store",
      });
      return response.ok&&(await response.json()).study?.weeklyMinutes===180;
    },null,{timeout:15000,polling:400});
    await enterExam(restorePage,"act");
    await restorePage.getByRole("tab",{name:"Timed exam"}).click();
    await restorePage.getByRole("heading",{
      name:"Enhanced ACT · Exam workspace",
    }).waitFor();
    await restorePage.getByLabel("Include optional ACT Science section").check();
    await restorePage.getByRole("button",{
      name:"Start timed Enhanced ACT practice",
    }).click();
    await restorePage.getByText("Section 1/4",{exact:false}).waitFor();
    const actSessionId=await restorePage.evaluate(async()=>{
      const result=await fetch("/api/exam-tracks?exam=act",{
        headers:{"X-SAT-Request":"1"},cache:"no-store",
      });
      return (await result.json()).active?.id;
    });
    assert.match(actSessionId,/^[a-f0-9-]{36}$/i);
    assert.notEqual(actSessionId,estSessionId);
    assert.equal(await restorePage.evaluate(async()=>{
      const result=await fetch("/api/exam-tracks?exam=est-i",{
        headers:{"X-SAT-Request":"1"},cache:"no-store",
      });
      return (await result.json()).history.length;
    }),1,"ACT activity must not change EST I history.");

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
    await student.route(url=>url.pathname.startsWith("/api/exams/") &&
      /^[a-f0-9-]{36}$/i.test(url.pathname.slice("/api/exams/".length)),async route=>{
      const request=route.request();
      if(request.method()==="POST" &&
          request.postData()?.includes('"action":"submit"') &&
          interruptedTimedSubmit===0){
        interruptedTimedSubmit++;
        await route.fulfill({
          status:503,contentType:"application/json",
          body:JSON.stringify({error:"Simulated interrupted connection"}),
        });
      }else await route.continue();
    });
    // Install the interceptor before expiring the section. The browser may
    // submit immediately as the saved deadline passes; no race is permitted.
    await expireCurrentSatModule(liveExam);
    await student.getByRole("button",{name:"SAT Exams",exact:true}).click();
    await student.reload({waitUntil:"domcontentloaded"});
    await enterExam(student,"sat");
    await student.getByRole("button",{name:"SAT Exams",exact:true}).click();
    // The expired module is submitted on the exam server after the automatic
    // retry. A failure must not cause the timer to remain stuck at zero.
    await student.waitForFunction(async()=>{
      const response=await fetch("/api/workspace",{
        cache:"no-store",headers:{"X-SAT-Request":"1"},
      });
      if(!response.ok)return false;
      const exam=(await response.json()).data?.activeExam;
      return exam?.moduleIndex===1;
    },null,{timeout:20000,polling:500});
    assert.equal(interruptedTimedSubmit,1,
      "The first automatic timed submission must be interrupted once.");
    await student.getByRole("button",{name:"SAT Exams",exact:true}).click();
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

    assert.deepEqual(issues, [], "Browser console must not contain uncaught JS errors");
    console.log("PASS: Chromium student request, instructor approval, SAT quiz answer recovery, grading, feedback, and SAT-length exam reload.");
  } finally {
    for (const context of contexts) await context.close().catch(() => {});
    await browser.close();
  }
}
