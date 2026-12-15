import { entitlementFailure, requireFeature } from "@/lib/server/entitlements/http";
import {loggedInAccount} from "@/lib/cloud";
import {getRoomForUser,userClassrooms} from "@/lib/classrooms";
import {submissionsAwaitingFeedback} from "@/lib/domain/instructor-review";
import {latestClassroomSubmissions} from "@/lib/domain/classroom-submission-index";
import {fail,json} from "@/lib/http";
export const runtime="nodejs";
export const dynamic="force-dynamic";
/** Only the owning instructor may see the number of submitted assignments
 * awaiting individualized feedback. No student grades or identifying details
 * are included in this read-only dashboard response.
 */
export async function GET(){
  try{
    const user=await loggedInAccount();
    if(!user)return fail("Sign in required.",401);
    if(user.role!=="instructor")return fail("Instructor access required.",403);
    await requireFeature(user, "analytics.advanced");
    const summaries=await userClassrooms(user);
    const ownerRooms=summaries.filter(s=>s.role==="teacher");
    const rooms=(await Promise.all(ownerRooms.map(async summary=>{
      try{
        const {room,role}=await getRoomForUser(summary.id,user);
        if(role!=="teacher")return null;
        const submissions=[...latestClassroomSubmissions(room).values()];
        return {id:room.id,name:room.name,
          submissions:submissions.length,
          awaitingFeedback:submissionsAwaitingFeedback(submissions)};
      }catch{return null;}
    }))).filter((r):r is {id:string;name:string;submissions:number;awaitingFeedback:number}=>r!==null);
    rooms.sort((a,b)=>b.awaitingFeedback-a.awaitingFeedback||a.name.localeCompare(b.name));
    return json({rooms:rooms.slice(0,8),
      awaitingFeedback:rooms.reduce((sum,r)=>sum+r.awaitingFeedback,0),
      submittedTotal:rooms.reduce((sum,r)=>sum+r.submissions,0)});
  }catch(error){return entitlementFailure(error) ?? fail("Could not load instructor feedback summary.",503);}
}
