import { entitlementFailure, requireFeature } from "@/lib/server/entitlements/http";
import { NextRequest } from "next/server";
import {getWorkspaceVersioned,getWorkspace} from "@/lib/server/workspaces";
import { activeQuestions,publicQuestion,listQuestions, selectDiagnosticQuestions, selectQuestions } from "@/lib/questions";
import { RW_CATEGORIES, MATH_CATEGORIES } from "@/lib/core";
import { DIAGNOSTIC_QUESTION_COUNT } from "@/lib/domain/diagnostic";
import { satSkills } from "@/lib/domain/sat-skills";
import { loggedInAccount } from "@/lib/cloud";
import { accountContextConflict, fail, json } from "@/lib/http";
export async function GET(req: NextRequest) {
  const view = req.nextUrl.searchParams.get("view");
  try {
    const account = await loggedInAccount();
    if (!account) return fail("Sign in to use practice or the Question Bank.", 401);
    const stale = accountContextConflict(req, account.id);
    if (stale) return stale;
    await requireFeature(account, view === "bank" ? "questions.bank" : "practice.sets");
    if(view==="resume" || req.nextUrl.searchParams.get("freshOnly")==="1") {
      if(view==="resume") {
        const {data}=await getWorkspaceVersioned(account.id);
        const draft=data.activePractice;
        if(!draft || draft.id!==req.nextUrl.searchParams.get("id")) return fail("Reload your saved practice before resuming.",409);
        const questions=draft.questionIds.flatMap(id=>{
          const q=activeQuestions.find(item=>item.id===id);
          return q?[publicQuestion(q)]:[];
        });
        if(questions.length!==draft.questionIds.length) return fail("Some saved practice questions are no longer available.",409);
        return json({questions});
      }
      const data=await getWorkspace(account.id);
      return readQuestions(req,view,[
        ...data.practices.flatMap(p=>[...(p.questionIds??[]),...(p.review??[]).map(q=>q.id)]),
        ...(data.mockExams??[]).flatMap(exam=>exam.modules.flatMap(m=>m.review.map(q=>q.id))),
      ]);
    }
    return readQuestions(req, view);
  } catch (error) {
    return entitlementFailure(error) ?? fail("Questions are temporarily unavailable.", 503);
  }
}

function readQuestions(req: NextRequest, view: string | null, seen:string[]=[]) {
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
    const questions = selectDiagnosticQuestions(excludedIds);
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
    return json(listQuestions(section, category, difficulty, skill, search, offset, count));
  }
  return json({
    questions: selectQuestions(section, category, count, difficulty,
      excludedIds, freshOnly === "1", skill),
  });
}
