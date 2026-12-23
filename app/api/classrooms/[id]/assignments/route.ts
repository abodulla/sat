import { ApplicationError } from "@/lib/server/errors";
import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import {createHash} from "node:crypto";
import {publicClassQuestion} from "@/lib/academy";
import {workload} from "@/lib/server/activity-delivery";
import { addAssignment, assignmentBank, getRoomForUser } from "@/lib/classrooms";
import { accountContextConflict, fail, json, body, sameOrigin } from "@/lib/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to continue.", 401);
    const conflict = accountContextConflict(req, user.id);
    if (conflict) return conflict;
    const { id } = await params;
    const { room, role } = await getRoomForUser(id, user);
    if (user.role !== "instructor" || role !== "teacher")
      return fail("Instructor access only.", 403);
    const input = await body(req);
    const assignment = await addAssignment(room, user, input);
    if(input.preview===true){
     const a=assignment;
     const confirmation=createHash("sha256").update(JSON.stringify([a.id,a.questionIds,a.rules?.alternate,a.rules,a.title,a.description,a.kind,a.durationMinutes,a.dueAt,a.withholdSolutions??false,a.releaseAt??"",a.customQuestions.map(({id,...q})=>q)])).digest("hex");
     const forms=[assignmentBank(a),...(a.rules?.alternate?[assignmentBank({...a,questionIds:a.rules.alternate})]:[])];
     return json({confirmation,forms:forms.map(f=>f.map(publicClassQuestion)),load:await workload(room,a.rules?.recipients??room.members.map(m=>m.id),a.dueAt)});
    }
    return json({ id: assignment.id }, 201);
  } catch (e) {
    return fail(
      e instanceof Error ? e.message : "Unable to create assignment.",
      e instanceof ApplicationError ? e.status : 400,
    );
  }
}
