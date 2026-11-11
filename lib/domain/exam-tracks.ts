import {
  EXTRA_QUESTIONS, EXTRA_SECTIONS, type ExtraExam, type ExtraSection,
  type ExtraReview,
} from "./extra-exam-practice.ts";

/** These are scaled short original-question simulations, not full official exams.
 * Once original licensed banks reach official lengths, the track blueprint can
 * be versioned without overwriting any earlier SAT/EST/ACT attempt history.
 */
export const EXAM_TRACK_BLUEPRINT = {
  "est-i": {
    title: "EST I",
    sections: [
      { key:"literacy", label:"Literacy", minutes:5, officialQuestions:85, officialMinutes:90 },
      { key:"math", label:"Math", minutes:6, officialQuestions:50, officialMinutes:75 },
    ],
  },
  act: {
    title: "Enhanced ACT",
    sections: [
      { key:"english", label:"English", minutes:3, officialQuestions:50, officialMinutes:35 },
      { key:"math", label:"Math", minutes:5, officialQuestions:45, officialMinutes:50 },
      { key:"reading", label:"Reading", minutes:5, officialQuestions:36, officialMinutes:40 },
      { key:"science", label:"Science (optional)", minutes:4, officialQuestions:40, officialMinutes:40 },
    ],
  },
} as const;

export type ExamTrackSection = {
  section:ExtraSection;
  startedAt:string;
  answers:Record<string,number>;
  submittedAt?:string;
  correct?:number;
  total?:number;
  review?:ExtraReview[];
};
export type ExamTrackSession = {
  id:string;
  exam:ExtraExam;
  createdAt:string;
  sectionIndex:number;
  sections:ExamTrackSection[];
  completedAt?:string;
};
export type ExamTrackSummary = {
  id:string;exam:ExtraExam;createdAt:string;completedAt:string;
  sections:{section:ExtraSection;correct:number;total:number}[];
  correct:number;total:number;
};
export type SavedTrackResult = {
  summary:ExamTrackSummary;
  reviews:{section:ExtraSection;items:ExtraReview[]}[];
};

export function trackSections(exam:ExtraExam,includeScience=false) {
  const blueprint=EXAM_TRACK_BLUEPRINT[exam];
  return blueprint.sections.filter(item=>
    exam!=="act" || item.key!=="science" || includeScience);
}
export function validTrackExam(input:unknown):input is ExtraExam {
  return input==="est-i"||input==="act";
}
export function sectionQuestions(exam:ExtraExam,section:ExtraSection) {
  if(!EXTRA_SECTIONS[exam].includes(section))
    throw Error("This section does not belong to the requested exam.");
  return EXTRA_QUESTIONS.filter(item=>item.exam===exam&&item.section===section);
}
export function publicTrackSession(session:ExamTrackSession) {
  const current=session.sections[session.sectionIndex];
  const blueprint=EXAM_TRACK_BLUEPRINT[session.exam];
  const sectionPlan=trackSections(session.exam,
    session.sections.some(item=>item.section==="science"));
  return {
    id:session.id,exam:session.exam,createdAt:session.createdAt,
    sectionIndex:session.sectionIndex,
    sections:sectionPlan.map((section,index)=>({
      section:section.key,label:section.label,minutes:section.minutes,
      officialQuestions:section.officialQuestions,
      officialMinutes:section.officialMinutes,
      practiceQuestions:sectionQuestions(session.exam,section.key).length,
      completed:index<session.sectionIndex,
    })),
    active: current ? {
      section:current.section,
      startedAt:current.startedAt,
      answers:current.answers,
      questions:sectionQuestions(session.exam,current.section).map(
        ({correct:_correct,explanation:_explanation,...publicQuestion})=>publicQuestion),
    }:null,
  };
}

export function timedTrackAnswer(
  session:ExamTrackSession,sectionIndex:unknown,
  questionId:unknown,answer:unknown,now=Date.now(),
):{questionId:string;answer:number}{
  if(session.completedAt || sectionIndex!==session.sectionIndex)
    throw Error("This exam section is no longer accepting answers.");
  const current=session.sections[session.sectionIndex];
  if(!current || current.submittedAt)
    throw Error("This exam section is already finished.");
  const minutes=trackSections(session.exam,
    session.sections.some(x=>x.section==="science"))[session.sectionIndex].minutes;
  if(now>=Date.parse(current.startedAt)+minutes*60_000)
    throw Error("Time expired. Only answers saved before the deadline count.");
  const questions=sectionQuestions(session.exam,current.section);
  if(typeof questionId!=="string"||!questions.some(q=>q.id===questionId))
    throw Error("Choose a question from this exam section.");
  if(!Number.isInteger(answer)||Number(answer)<-1||Number(answer)>=4)
    throw Error("Choose a valid option or skip (-1).");
  return {questionId,answer:answer as number};
}

export function gradeTrackSection(
  session:ExamTrackSession,now=new Date(),
):{next:ExamTrackSession;finished:boolean}{
  if(session.completedAt)throw Error("This practice exam is already completed.");
  const current=session.sections[session.sectionIndex];
  if(!current || current.submittedAt)
    throw Error("This section is already submitted.");
  const questions=sectionQuestions(session.exam,current.section);
  const review=questions.map(question=>{
    const selected=current.answers[question.id]??-1;
    const {correct,...publicQuestion}=question;
    return {...publicQuestion,correct,selected,isCorrect:selected===correct};
  });
  const submitted={
    ...current,submittedAt:now.toISOString(),
    correct:review.filter(q=>q.isCorrect).length,total:review.length,review,
  };
  const finished=session.sectionIndex===session.sections.length-1;
  return {
    next:{
      ...session,
      sectionIndex:finished?session.sectionIndex:session.sectionIndex+1,
      completedAt:finished?now.toISOString():undefined,
      sections:session.sections.map((section,index)=>
        index===session.sectionIndex?submitted:
        index===session.sectionIndex+1?{...section,startedAt:now.toISOString()}:
        section),
    },finished,
  };
}
export function completedTrackResult(session:ExamTrackSession):SavedTrackResult {
  if(!session.completedAt||session.sections.some(x=>!x.submittedAt||!x.review))
    throw Error("This exam has not finished.");
  const sections=session.sections.map(x=>({
    section:x.section,correct:x.correct??0,total:x.total??0,
  }));
  return {
    summary:{
      id:session.id,exam:session.exam,createdAt:session.createdAt,
      completedAt:session.completedAt,sections,
      correct:sections.reduce((sum,x)=>sum+x.correct,0),
      total:sections.reduce((sum,x)=>sum+x.total,0),
    },
    reviews:session.sections.map(x=>({section:x.section,items:x.review??[]})),
  };
}
