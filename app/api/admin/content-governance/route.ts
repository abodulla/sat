import { duplicateAudit } from "@/lib/domain/duplicate-audit";
import {examChoices as originalChoices,examNumeric as originalNumeric,sectionChoices,sectionNumeric} from "@/lib/server/exam-bank";
import {satExamMathInputQuestions} from "@/lib/domain/math-response";
import { loggedInAccount } from "@/lib/cloud";
import { handleCatalog } from "@/lib/server/catalog-review";
import type { NextRequest } from "next/server";
import { fail, json, sameOrigin } from "@/lib/http";
import { publishedForms,sectionPairs } from "@/lib/server/published-sat-forms";
import { workshops } from "@/lib/content/workshops";
import { stat } from "node:fs/promises";
import {betaInventory,betaContentTargets} from "@/lib/domain/beta-content";
import { activeQuestions, questions, diagnosticQuestions,masteryQuestions } from "@/lib/questions";
import { activeMathResponseQuestions } from "@/lib/server/sat-math-content";
import { SAT_SKILLS } from "@/lib/domain/sat-skills";
import { summarizeContentGovernance } from "@/lib/domain/content-governance";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Default report remains aggregate-only. The review desk is account-bound. */
export async function GET(req:NextRequest) {
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (actor.role !== "admin") return fail("Administrator access required.", 403);

    if(req.nextUrl.searchParams.get("view")==="review")return handleCatalog(req,actor);
    const examChoices=[...originalChoices,...sectionChoices],examNumeric=[...originalNumeric,...sectionNumeric];
    const available=new Set<string>();
    await Promise.all(workshops.map(async ({skill})=>{
      const video=await stat(process.cwd()+"/lib/content/lessons/"+skill+".webm").catch(()=>null);
      if(video?.isFile()&&video.size>0)available.add(skill);
    }));
    return json({
      duplicates:duplicateAudit({practice:[...activeQuestions,...activeMathResponseQuestions],mastery:masteryQuestions,diagnostic:diagnosticQuestions,protected:[...examChoices,...examNumeric]}),
      inventory:betaInventory(activeQuestions,diagnosticQuestions,examChoices,examNumeric,publishedForms(),available,sectionPairs()),
      source: "platform-sat-practice-bank",
      generatedAt: new Date().toISOString(),
      summary: summarizeContentGovernance([...questions,...masteryQuestions,...diagnosticQuestions,...activeMathResponseQuestions,...satExamMathInputQuestions,...examChoices,...examNumeric]),
      targets:betaContentTargets(activeQuestions,diagnosticQuestions,masteryQuestions,examChoices,examNumeric),
      active: {
        diagnostic:diagnosticQuestions.length, mastery:masteryQuestions.length,
        examQuestions:examChoices.length+examNumeric.length,
        choiceQuestions: activeQuestions.length,
        numericQuestions: activeMathResponseQuestions.length,
        legacyChoiceQuestions: questions.length - activeQuestions.length,
        skillsWithPractice: SAT_SKILLS.filter(skill =>
          activeQuestions.some(question => question.skill === skill.id),
        ).length,
      },
      limitations: [
        "Totals include practice, diagnostic, mastery, protected exam and legacy items. Checks detect duplicate text and invalid keys. Subject experts must confirm answer accuracy.",
        "Legacy choices are retained for compatibility and excluded from new sessions.",
        "A rights declaration is not proof of ownership or a valid license.",
        "No question text, answer keys, explanations, or learner data are returned.",
      ],
    });
  } catch {
    return fail("Content governance report temporarily unavailable.", 503);
  }
}

export async function POST(req:NextRequest){
 if(!sameOrigin(req))return fail("Request verification failed.",403);
 const actor=await loggedInAccount();
 if(!actor)return fail("Sign in required.",401);
 if(actor.role!=="admin")return fail("Administrator access required.",403);
 return handleCatalog(req,actor);
}
