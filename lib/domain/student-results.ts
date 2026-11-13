import { latestClassroomSubmissions } from "./classroom-submission-index.ts";

/** Only the signed-in student gets these summaries. No answer keys or
 * other student submissions enter this projection.
 */
export type ResultAssignment={id:string;title:string;kind:"assignment"|"quiz"|"exam"};
export type PrivateStudentSubmission={
  id?:string;
  assignmentId:string;studentId:string;submittedAt:string;correct:number;total:number;
  teacherFeedback?:string;teacherRubric?:{total:number;maximum:number;comment:string};
};
export type PrivateStudentResultRoom={
  id:string;name:string;assignments:readonly ResultAssignment[];
  submissions:readonly PrivateStudentSubmission[];
};
export type StudentResultSummary={
  roomId:string;roomName:string;assignmentId:string;title:string;
  kind:ResultAssignment["kind"];submittedAt:string;correct:number;total:number;
  teacherFeedback:string|null;rubric:{total:number;maximum:number;comment:string}|null;
};
export function buildStudentResults(rooms:readonly PrivateStudentResultRoom[],studentId:string){
  const results:StudentResultSummary[]=rooms.flatMap(room=>{
    const assigned=new Map(room.assignments.map(a=>[a.id,a]));
    // Reuse the instructor gradebook's latest-valid-submission rule, while
    // scoping approved membership to exactly the signed-in learner.
    const current=[...latestClassroomSubmissions({
      members:[{id:studentId}],
      assignments:room.assignments,
      submissions:room.submissions,
    }).values()];
    return current.flatMap(s=>{
      const assignment=assigned.get(s.assignmentId);
      if(!assignment)return [];
      return [{
        roomId:room.id,roomName:room.name,assignmentId:s.assignmentId,
        title:assignment.title,kind:assignment.kind,submittedAt:s.submittedAt,
        correct:s.correct,total:s.total,teacherFeedback:s.teacherFeedback?.trim()||null,
        rubric:s.teacherRubric?{
          total:s.teacherRubric.total,maximum:s.teacherRubric.maximum,
          comment:s.teacherRubric.comment,
        }:null,
      }];
    });
  });
  results.sort((a,b)=>
    Date.parse(b.submittedAt)-Date.parse(a.submittedAt) ||
    a.title.localeCompare(b.title) ||
    a.roomId.localeCompare(b.roomId) ||
    a.assignmentId.localeCompare(b.assignmentId));
  return {results,count:results.length,withFeedback:results.filter(r=>r.teacherFeedback!==null||r.rubric!==null).length};
}
