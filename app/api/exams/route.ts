import { entitlementFailure, requireFeature } from "@/lib/server/entitlements/http";
import { NextRequest } from "next/server";
import { requestAddress } from "@/lib/server/request-address";
import { loggedInAccount } from "@/lib/cloud";
import { accountContextConflict,body, fail, json, sameOrigin } from "@/lib/http";
import { startMockExam, isMockExamStartLimited } from "@/lib/server/mock-exams";
import { findPublishedSatForm } from "@/lib/server/published-sat-forms";
import { isMiniExam } from "@/lib/domain/mock-exams";
import { isSatFormModuleIndex } from "@/lib/domain/published-sat-forms";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to start SAT exams.", 401);
    const conflict=accountContextConflict(req,user.id);
    if(conflict)return conflict;
    if (user.role !== "student") return fail("Student access required.", 403);
    const input = await body(req);
    if (input.action !== "start") return fail("Unknown exam action.");
    if (input.format !== undefined && !isMiniExam(input.format) && input.format !== "compact" && input.format !== "sat-practice" && input.format !== "adaptive-practice" && input.format !== "sat-adaptive")
      return fail("Unknown exam format.", 400);
    if(input.formId!==undefined&&(typeof input.formId!=="string"||input.format!=="sat-practice"))
      return fail("Invalid SAT form selection.",400);
    if(input.formModuleIndex!==undefined&&(input.formId===undefined||!isSatFormModuleIndex(input.formModuleIndex)))
      return fail("Invalid SAT module selection.",400);
    const form=typeof input.formId==="string"?findPublishedSatForm(input.formId):undefined;
    if(input.formId!==undefined&&!form)return fail("This SAT form is not published.",404);
    const formModuleIndex=isSatFormModuleIndex(input.formModuleIndex)?input.formModuleIndex:undefined;
    const section=input.formSection;
    if(form?.id.startsWith("studio-sections-") && section===undefined)return fail("Choose a complete subject section.",400);
    if(section!==undefined&&(!form||formModuleIndex!==undefined||(section!=="rw"&&section!=="math")))
      return fail("Invalid SAT section selection.",400);
    const address = requestAddress(req);
    if (await isMockExamStartLimited(address, user.id))
      return fail("Mock exam start limit reached. Try again in an hour.", 429);
    const full = section===undefined && formModuleIndex === undefined &&
      (input.format === "sat-adaptive" || input.format === "sat-practice");
    const format = input.format ?? "compact";
    const feature = full ? "exams.full" : "practice.sets";
    // Check access first. A learner without enough evidence should never
    // spend a limited practice attempt on an unavailable mini exam.
    await requireFeature(user, feature, !isMiniExam(format));
    const started = await startMockExam(format, user.id, form, formModuleIndex, section,
      () => requireFeature(user, feature, true));
    return json({...started,exam:{...started.exam,canExtend:user.extendedPracticeTime===true}},201);
  } catch (error) {
    return entitlementFailure(error) ?? fail(
      error instanceof Error ? error.message : "Mock exam is unavailable.",
      503,
    );
  }
}
