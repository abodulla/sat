import "server-only";
import { hashToken } from "./auth/credentials";
import { kvGet, kvSet } from "./storage";
import { questions, masteryQuestions } from "../questions";
import { coachFollowupReport, type CoachFollowupRecord } from "../domain/agent-followup";
import { validateCoachCategory } from "../domain/agent-lesson";
import type { Data } from "../domain/types";

const FOLLOWUP_TTL_SECONDS = 60 * 60 * 24 * 30;
const key = (userId: string) => "study-coach-followup:" + hashToken(userId);

export async function saveUserCoachFollowup(userId:string,record:CoachFollowupRecord) {
  validateCoachCategory(record.category);
  await kvSet(key(userId),record,FOLLOWUP_TTL_SECONDS);
}

export async function getUserCoachFollowup(userId:string,workspace:Data) {
  const record=await kvGet<CoachFollowupRecord>(key(userId));
  if(!record)return null;
  validateCoachCategory(record.category);
  return coachFollowupReport(record,workspace,[...questions, ...masteryQuestions]);
}
