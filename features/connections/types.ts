import type {ConsentKind} from "@/lib/domain/consent-links";
export type ConsentLink={
  id:string;email:string;name?:string;status:string;requestedAt:string;
  progress?:{
    target:number;latestScore:{score:number;date:string}|null;recordedTests:number;
    practiceSessions:number;questionsAttempted:number;practiceAccuracy:number|null;
    minutesPracticed:number;weakestTopic:{category:string;accuracy:number;attempted:number}|null;
    tasksOpen:number;tasksCompleted:number;
    calendar:{day:string;scheduled:number;completed:number}[];
  };
  classrooms?:{
    id:string;name:string;instructorId:string;instructorName:string;
    students:number;assignments:number;submissions:number;
    events:{id:string;title:string;startsAt:string;kind:string}[];
  }[];
};
export type ConsentResponse={
  kind:ConsentKind;view:"incoming"|"outgoing";links:ConsentLink[];
};
