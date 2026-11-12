/** Public section plans for original short timed practice only.
 * No questions, answer keys, or scoring logic belong in this module.
 * These scaled limits apply to NEW attempts; active attempts pin limits.
 */
export const EXAM_TRACK_BLUEPRINT={
  "est-i":{
    title:"EST I",
    sections:[
      {key:"literacy",label:"Literacy",minutes:10,officialQuestions:85,officialMinutes:90},
      {key:"math",label:"Math",minutes:12,officialQuestions:50,officialMinutes:75},
    ],
  },
  act:{
    title:"Enhanced ACT",
    sections:[
      {key:"english",label:"English",minutes:6,officialQuestions:50,officialMinutes:35},
      {key:"math",label:"Math",minutes:10,officialQuestions:45,officialMinutes:50},
      {key:"reading",label:"Reading",minutes:10,officialQuestions:36,officialMinutes:40},
      {key:"science",label:"Science (optional)",minutes:8,officialQuestions:40,officialMinutes:40},
    ],
  },
} as const;
