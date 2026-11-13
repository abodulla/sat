import {loggedInAccount} from "@/lib/cloud";
import {getRoomForUser,userClassrooms} from "@/lib/classrooms";
import {buildStudentResults,type PrivateStudentResultRoom} from "@/lib/domain/student-results";
import {fail,json} from "@/lib/http";
export const runtime="nodejs";
export const dynamic="force-dynamic";

/** Return only the authenticated learner's already-graded classroom work.
 * Review/answer records and other classmates never leave this endpoint.
 */
export async function GET(){
  try{
    const user=await loggedInAccount();
    if(!user)return fail("Sign in required.",401);
    if(user.role!=="student")return fail("Student access required.",403);
    const summaries=await userClassrooms(user);
    const approved=summaries.filter(r=>r.role==="student"&&r.status==="approved");
    const rooms=(await Promise.all(approved.map(async summary=>{
      try{
        const {room,role}=await getRoomForUser(summary.id,user);
        if(role!=="student")return null;
        return {
          id:room.id,name:room.name,
          assignments:room.assignments.map(a=>({id:a.id,title:a.title,kind:a.kind})),
          submissions:room.submissions.filter(s=>s.studentId===user.id)
            .map(s=>({
              id:s.id,assignmentId:s.assignmentId,studentId:s.studentId,
              submittedAt:s.submittedAt,correct:s.correct,total:s.total,
              teacherFeedback:s.teacherFeedback,
              teacherRubric:s.teacherRubric?{
                total:s.teacherRubric.total,maximum:s.teacherRubric.maximum,
                comment:s.teacherRubric.comment,
              }:undefined,
            })),
        } satisfies PrivateStudentResultRoom;
      }catch{return null;} // In-flight membership changes revoke access.
    }))).flatMap(room=>room===null?[]:[room]);
    const summary=buildStudentResults(rooms,user.id);
    return json({results:summary.results.slice(0,8),count:summary.count,withFeedback:summary.withFeedback});
  }catch{return fail("Could not load your classroom results.",503);}
}
