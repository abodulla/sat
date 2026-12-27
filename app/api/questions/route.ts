import { firstExposureTimes } from "@/lib/domain/learning-evidence";
import { withMiniHolds } from "@/lib/server/active-mini-exams";
import { catalogExclusions } from "@/lib/server/catalog-review";
import { entitlementFailure, requireFeature } from "@/lib/server/entitlements/http";
import { NextRequest } from "next/server";
import {getWorkspaceVersioned,getWorkspace} from "@/lib/server/workspaces";
import {availableRecovery, claimRecovery, matchesDraw} from "@/lib/server/practice-draw";
import {masteryRecoveryCycles, recoveryPool} from "@/lib/domain/mastery-cycle";
import { activeQuestions, studyQuestions, masteryQuestions,publicQuestion,listQuestions, selectDiagnosticQuestions, selectQuestions } from "@/lib/questions";
import { RW_CATEGORIES, MATH_CATEGORIES } from "@/lib/core";
import { DIAGNOSTIC_QUESTION_COUNT } from "@/lib/domain/diagnostic";
import { satSkills } from "@/lib/domain/sat-skills";
import { loggedInAccount } from "@/lib/cloud";
import { accountContextConflict, fail, json, sameOrigin } from "@/lib/http";
export async function POST(req: NextRequest) {
  if (!sameOrigin(req) || !req.headers.get("x-sat-account"))
    return fail("Reopen your workspace to download practice.", 403);
  if (req.nextUrl.searchParams.get("view") !== "offline" || req.nextUrl.searchParams.get("freshOnly") === "1")
    return fail("Choose a regular practice set to download.");
  return questionsForAccount(req);
}

export async function GET(req: NextRequest) {
  if (req.nextUrl.searchParams.get("view") === "offline") return fail("Use POST to prepare a set.", 405);
  return questionsForAccount(req);
}

async function questionsForAccount(req: NextRequest) {
  const view = req.nextUrl.searchParams.get("view");
  try {
    const account = await loggedInAccount();
    if (!account) return fail("Sign in to use practice or the Question Bank.", 401);
    const stale = accountContextConflict(req, account.id);
    if (stale) return stale;
    await requireFeature(account, view === "bank" ? "questions.bank" : "practice.sets");
    const holds=view==="resume"?new Set<string>():await withMiniHolds(account.id,await catalogExclusions());
    if(view==="resume" || req.nextUrl.searchParams.get("freshOnly")==="1") {
      if(view==="resume") {
        const {data}=await getWorkspaceVersioned(account.id);
        const draft=data.activePractice;
        if(!draft || draft.id!==req.nextUrl.searchParams.get("id")) return fail("Reload your saved practice before resuming.",409);
        if(draft.questionIds.some(id=>id.startsWith("mastery-")) && !await matchesDraw(account.id,draft.id,draft.questionIds))
          return fail("The saved check has expired. Start a fresh check.",409);
        const questions=draft.questionIds.flatMap(id=>{
          const q=studyQuestions.find(item=>item.id===id);
          return q?[publicQuestion(q)]:[];
        });
        if(questions.length!==draft.questionIds.length) return fail("Some saved practice questions are no longer available.",409);
        return json({questions,savedDraft:draft});
      }
      const data=await getWorkspace(account.id);
      const seen=Array.from(firstExposureTimes(data).keys());
      const skill=req.nextUrl.searchParams.get("skill");
      if (skill && skill!=="all" && !view) {
        const cycle=masteryRecoveryCycles(data).find(c=>c.skill===skill && c.status!=="verified");
        if(cycle && req.nextUrl.searchParams.get("category")===cycle.category &&
           req.nextUrl.searchParams.get("section")===cycle.section) {
          await requireFeature(account, "mastery.recovery");
          const requested=Number(req.nextUrl.searchParams.get("count")??5);
          if(!Number.isInteger(requested)||requested<1||requested>27)return fail("Invalid question count.");
          const used=new Set([...seen,...(req.nextUrl.searchParams.get("exclude")??"").split(",")]);
          const delayed=!!cycle.checkAfter && Date.now()>=Date.parse(cycle.checkAfter);
          const sessionId=req.nextUrl.searchParams.get("sessionId")??crypto.randomUUID();
          if(!/^[a-f0-9-]{36}$/i.test(sessionId))return fail("Invalid practice session.");
          const token="personal:"+sessionId;
          if (data.activePractice?.id !== sessionId)
            for (const id of data.activePractice?.questionIds ?? []) used.add(id);
          const available=await availableRecovery(account.id,recoveryPool(masteryQuestions,cycle).filter(q=>!used.has(q.id)&&!holds.has("question:"+q.id)),token);
          if(cycle.newCorrect >= cycle.required && cycle.checkAfter && !delayed)
            return fail("Independent check opens 48 hours after the first correct answer.",409);
          const count = Math.min(requested,Math.max(1,cycle.required-cycle.newCorrect));
          // Mistakes and hints can use up the initial recovery items. Prefer
          // unseen same-skill practice over unlocking the delayed reserve early.
          const draw = available.slice(0,count).map(publicQuestion);
          if (draw.length < count) {
            // A fallback item is still a check. Use stable order for retries and
            // honor earlier claims even if the student abandoned the last set.
            const fallback = activeQuestions.filter(q => q.skill === skill &&
              q.section === cycle.section && q.category === cycle.category &&
              !used.has(q.id) && !holds.has("question:" + q.id));
            for (let i = 0; draw.length < count && i < fallback.length; i += 8) {
              const eligible = await availableRecovery(account.id, fallback.slice(i, i + 8), token);
              draw.push(...eligible.slice(0, count - draw.length).map(publicQuestion));
            }
          }
          if(draw.length && !await matchesDraw(account.id,sessionId,draw.map(q=>q.id),true))
            return fail("This practice session is already assigned. Reload it before continuing.",409);
          for(const q of draw)if(!await claimRecovery(account.id,q.id,token))
            return fail("A check opened elsewhere. Start a new practice session.",409);
          return json({sessionId,questions:draw});
        }
      }
      return readQuestions(req, view, holds, seen);
    }
    if (view === "offline" && account.role !== "student") return fail("Student access required.", 403);
    return await readQuestions(req, view, holds, [], account.id);
  } catch (error) {
    return entitlementFailure(error) ?? fail("Questions are temporarily unavailable.", 503);
  }
}

async function readQuestions(req: NextRequest, view: string | null, holds:ReadonlySet<string>, seen:string[]=[], owner?:string) {
  const section = req.nextUrl.searchParams.get("section") || "rw";
  const category = req.nextUrl.searchParams.get("category") || "all";
  const count = Number(req.nextUrl.searchParams.get("count") || 8);
  const difficulty = req.nextUrl.searchParams.get("difficulty") || "all";
  const skill = req.nextUrl.searchParams.get("skill") || "all";
  const excluded = req.nextUrl.searchParams.get("exclude") || "";
  const freshOnly = req.nextUrl.searchParams.get("freshOnly") || "0";
  if (excluded.length > 6000 || (excluded && excluded.split(",").length > 300))
    return fail("Too many excluded questions.");
  const excludedIds = new Set([...seen,...excluded.split(",").filter(Boolean)]);
  if (view === "diagnostic") {
    const questions = selectDiagnosticQuestions(excludedIds,holds);
    if (questions.length !== DIAGNOSTIC_QUESTION_COUNT)
      return fail("The diagnostic is temporarily unavailable. Try again later.", 503);
    return json({ questions });
  }
  if (!["0", "1"].includes(freshOnly)) return fail("Invalid practice mode.");
  if (!["rw", "math", "all"].includes(section)) return fail("Invalid section.");
  if (
    category !== "all" &&
    ![...RW_CATEGORIES, ...MATH_CATEGORIES].includes(category as never)
  )
    return fail("Invalid category.");
  if (!Number.isInteger(count) || count < 1 || count > 27)
    return fail("Choose 1–27 questions.");
  if (!["all", "easy", "medium", "hard"].includes(difficulty))
    return fail("Invalid difficulty.");
  if (skill !== "all" && !satSkills(section, category).some(item => item.id === skill))
    return fail("Invalid skill for the selected section and domain.");
  if (view === "bank") {
    const search = req.nextUrl.searchParams.get("q") ?? "";
    const offset = Number(req.nextUrl.searchParams.get("offset") ?? 0);
    if (search.length > 150 || !Number.isInteger(offset) || offset < 0)
      return fail("Invalid question-bank search or page.");
    return json(listQuestions(section, category, difficulty, skill, search, offset, count, holds));
  }
  const questions = selectQuestions(section, category, count, difficulty,
    excludedIds, freshOnly === "1", skill, holds);
  if (view === "offline" && owner && questions.length) {
    const sessionId = crypto.randomUUID();
    if (!await matchesDraw(owner, sessionId, questions.map(q=>q.id), true, "offline"))
      return fail("Could not prepare practice. Try again.", 503);
    return json({sessionId, questions});
  }
  return json({questions});
}
