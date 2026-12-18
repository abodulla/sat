import { learnerDeadline } from "@/lib/domain/classroom-attempt-timing";
import {loggedInAccount} from "@/lib/cloud";
import {getRoomForUser,userClassrooms} from "@/lib/classrooms";
import {buildStudentClassroomTodos,type StudentTodoRoom} from "@/lib/domain/classroom-todos";
import {fail,json} from "@/lib/http";
export const runtime="nodejs";
export const dynamic="force-dynamic";

/** Read-only summary of this student's approved classes; never return questions
 * or instructor-only gradebook information to the student dashboard.
 */
export async function GET(){
  try{
    const user=await loggedInAccount();
    if(!user)return fail("Sign in required.",401);
    if(user.role!=="student")return fail("Student access required.",403);
    const summaries=await userClassrooms(user);
    const approved=summaries.filter(summary=>summary.role==="student"&&summary.status==="approved");
    const rooms=(await Promise.all(approved.map(async summary=>{
      try{
        const {room,role}=await getRoomForUser(summary.id,user);
        if(role!=="student")return null;
        return {id:room.id,name:room.name,teacherName:room.teacherName,
          assignments:room.assignments.map(a=>({
            id:a.id,title:a.title,kind:a.kind,dueAt:learnerDeadline(a,user.id),
            count:a.questionIds.length+a.customQuestions.length,
          })),
          submissions:room.submissions.filter(item=>item.studentId===user.id)
            .map(item=>({assignmentId:item.assignmentId})),
        } satisfies StudentTodoRoom;
      }catch{return null;} // Membership may have changed after listing.
    }))).flatMap(room=>room===null?[]:[room]);
    const snapshot=buildStudentClassroomTodos(rooms,new Date().toISOString());
    return json({todos:snapshot.todos.slice(0,8),
      openCount:snapshot.openCount,closedCount:snapshot.closedCount,
      enrolledCount:rooms.length,
      pendingEnrollmentCount:summaries.filter(room=>room.status==="pending").length});
  }catch{return fail("Could not load your classroom assignments.",503);}
}
