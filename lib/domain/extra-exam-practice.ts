import { EXTRA_QUESTIONS_V2 } from "./extra-exam-bank-2026.ts";
/**
 * Independently authored short EST I and enhanced ACT practice.
 * These are formative mini-drills, NOT official exam questions, full-length
 * test simulations, calibrated score predictions or college admissions advice.
 */
export type ExtraExam = "est-i" | "act";
export type ExtraSection = "literacy" | "math" | "english" | "reading" | "science";
export type ExtraQuestion = {
  id: string;
  exam: ExtraExam;
  section: ExtraSection;
  skill: string;
  passage: string;
  prompt: string;
  options: readonly [string, string, string, string];
  correct: number;
  explanation: string;
};
export type ExtraAnswer = { id:string; selected:number };
export type ExtraReview = Omit<ExtraQuestion,"correct"> & {
  selected:number;
  correct:number;
  isCorrect:boolean;
};
export type ExtraAttempt = {
  id:string;
  exam:ExtraExam;
  section:ExtraSection;
  date:string;
  correct:number;
  total:number;
  seconds:number;
};
export const EXTRA_SECTIONS:Record<ExtraExam,readonly ExtraSection[]> = {
  "est-i":["literacy","math"],
  "act":["english","math","reading","science"],
};
export const EXTRA_LABELS:Record<ExtraSection,string> = {
  literacy:"Literacy",math:"Math",english:"English",reading:"Reading",science:"Science (optional)",
};
const q = (
  id:string,exam:ExtraExam,section:ExtraSection,skill:string,
  passage:string,prompt:string,
  options:[string,string,string,string],correct:number,explanation:string,
):ExtraQuestion=>({id,exam,section,skill,passage,prompt,options,correct,explanation});

export const EXTRA_QUESTIONS:readonly ExtraQuestion[] = [
  q("est-lit-01","est-i","literacy","Transitions",
    "The town library extended its weekend hours. Attendance rose during the following month.",
    "Which transition best connects these two statements?",
    ["However,","As a result,","For example,","In contrast,"],1,
    "The rise in attendance is a result of the longer hours."),
  q("est-lit-02","est-i","literacy","Main idea",
    "Urban trees can lower temperatures by providing shade and releasing water vapor. They can also improve air quality.",
    "Which statement best expresses the central idea?",
    ["Trees require daily watering.","City trees offer several environmental benefits.","Cities have no room for trees.","Shade is useful only in summer."],1,
    "Both sentences describe benefits of trees in urban areas."),
  q("est-lit-03","est-i","literacy","Sentence structure",
    "The scientist repeated the experiment three times, ____ the results remained consistent.",
    "Which choice correctly completes the sentence?",
    ["and","because of","although of","despite of"],0,
    "The coordinating conjunction 'and' connects two independent clauses after the comma."),
  q("est-lit-04","est-i","literacy","Vocabulary in context",
    "Despite limited resources, the team developed an innovative solution.",
    "What does 'innovative' most nearly mean here?",
    ["traditional","inventive","expensive","temporary"],1,
    "An innovative solution uses a new or inventive approach."),
  q("est-math-01","est-i","math","Linear equations","","If 4x - 7 = 21, what is x?",
    ["5","6","7","8"],2,"Add 7 to both sides, then divide 28 by 4."),
  q("est-math-02","est-i","math","Percentages","","A notebook costs 80 pounds. A 25% discount is applied. What is the new price?",
    ["20 pounds","55 pounds","60 pounds","75 pounds"],2,
    "25% of 80 is 20; subtract the discount from the original price."),
  q("est-math-03","est-i","math","Functions","","For f(x) = 3x + 2, what is f(5)?",
    ["10","15","17","20"],2,"Substitute 5 for x: 3 × 5 + 2 = 17."),
  q("est-math-04","est-i","math","Geometry","","A rectangle has length 9 cm and width 4 cm. What is its area?",
    ["13 cm²","26 cm²","36 cm²","72 cm²"],2,"Area equals length multiplied by width."),
  q("act-eng-01","act","english","Punctuation",
    "The museum's new exhibition ____ will open on Monday.",
    "Which choice makes the sentence grammatically correct?",
    ["about ocean life","about ocean life,","about ocean life;","about ocean life:"],0,
    "No punctuation is needed between the subject phrase and the verb."),
  q("act-eng-02","act","english","Subject-verb agreement",
    "The collection of rare photographs ____ stored in a climate-controlled room.",
    "Which word correctly completes the sentence?",
    ["are","were","is","have"],2,
    "The singular subject is 'collection', so it takes 'is'."),
  q("act-eng-03","act","english","Conciseness",
    "The scientist made a decision to begin the trial.",
    "Which revision is the most concise without changing the meaning?",
    ["The scientist decided to begin the trial.","The scientist made a decision that began the trial.","A trial was the decision made by the scientist.","The scientist began with a decision about the trial."],0,
    "The verb 'decided' replaces the unnecessary phrase 'made a decision'."),
  q("act-eng-04","act","english","Transitions",
    "A rainstorm interrupted the match. ____ the players returned when the skies cleared.",
    "Which transition best fits?",
    ["In contrast,","Later,","For instance,","Therefore not,"],1,
    "The second sentence describes a later event in time."),
  q("act-math-01","act","math","Linear equations","","Solve for x: 5x + 4 = 29.",
    ["3","4","5","6"],2,"Subtract 4, then divide 25 by 5."),
  q("act-math-02","act","math","Probability","","A box contains three red cards and seven blue cards. What is the probability of selecting a red card?",
    ["3/7","3/10","7/10","1/3"],1,"Three of the ten equally likely cards are red."),
  q("act-math-03","act","math","Mean","","The values 2, 4, 6, and 8 have what mean?",
    ["4","5","6","7"],1,"The sum is 20 and there are four values."),
  q("act-math-04","act","math","Slope","","A line passes through (1, 3) and (3, 7). What is its slope?",
    ["1","2","3","4"],1,"Slope is change in y divided by change in x: 4/2 = 2."),
  q("act-read-01","act","reading","Central idea",
    "Every autumn, migrating birds stop at the lake to rest and feed. Conservation volunteers protect the surrounding wetlands to preserve this habitat.",
    "What is the main purpose of protecting the wetlands?",
    ["To build more houses","To support migrating birds","To increase boat traffic","To prevent all seasonal change"],1,
    "The wetlands provide a resting and feeding habitat for migrating birds."),
  q("act-read-02","act","reading","Inference",
    "Mara checked the weather twice before packing a light jacket and an umbrella for the hike.",
    "Which inference is best supported?",
    ["Mara expects weather that may change.","Mara dislikes hiking.","Mara knows the hike will be canceled.","Mara is traveling abroad."],0,
    "Both a jacket and umbrella suggest preparation for varied conditions."),
  q("act-read-03","act","reading","Word meaning",
    "The committee's initial proposal was tentative; members planned to revise it after feedback.",
    "In context, 'tentative' means",
    ["permanent","provisional","secret","expensive"],1,
    "The plan was provisional because it could change after feedback."),
  q("act-read-04","act","reading","Supporting evidence",
    "The community garden produced 120 kilograms of vegetables this year, compared with 80 last year.",
    "Which conclusion is directly supported?",
    ["Production increased by 40 kilograms.","Every resident ate more vegetables.","The garden doubled in area.","The new crop required less water."],0,
    "Subtract 80 from 120; the other claims are not given."),
  q("act-science-01","act","science","Data interpretation",
    "A seedling grew 2 cm in week 1, 4 cm in week 2, and 5 cm in week 3.",
    "Between which weeks was the increase in recorded growth greatest?",
    ["Weeks 1 and 2","Weeks 2 and 3","The increase was the same","There was no increase"],0,
    "The difference from week 1 to 2 is 2 cm; from 2 to 3 it is 1 cm."),
  q("act-science-02","act","science","Experimental design",
    "Two identical plants receive the same water and sunlight. One receives fertilizer and the other does not.",
    "What is the independent variable?",
    ["Amount of sunlight","Plant height","Fertilizer use","Type of pot"],2,
    "The only deliberately changed condition is fertilizer use."),
  q("act-science-03","act","science","Scientific reasoning",
    "In three trials, a metal rod expanded as its temperature increased.",
    "Which conclusion is best supported by the trials?",
    ["Heating caused the rod to shorten.","The rod expanded with increasing temperature.","All metals expand equally.","The rod never cooled."],1,
    "The observations support only expansion of this rod as temperature rose."),
  q("act-science-04","act","science","Reading a table",
    "At 10°C a solution dissolved 12 g of salt. At 20°C it dissolved 18 g. At 30°C it dissolved 23 g.",
    "How much more salt dissolved at 30°C than at 10°C?",
    ["5 g","6 g","11 g","35 g"],2,
    "Find the difference: 23 g minus 12 g is 11 g."),
  ...EXTRA_QUESTIONS_V2,
] as const;

export function validateExtraExam(exam:unknown,section:unknown):{exam:ExtraExam;section:ExtraSection} {
  if (exam !== "est-i" && exam !== "act") throw Error("Choose EST I or ACT.");
  if (typeof section !== "string" ||
    !EXTRA_SECTIONS[exam].includes(section as ExtraSection))
    throw Error("Choose an available practice section.");
  return {exam:exam as ExtraExam,section:section as ExtraSection};
}
export function publicExtraQuestions(exam:ExtraExam,section:ExtraSection) {
  return EXTRA_QUESTIONS.filter(item=>item.exam===exam && item.section===section)
    .map(({correct:_correct,explanation:_explanation,...safe})=>safe);
}
export function gradeExtraPractice(
  exam:ExtraExam,section:ExtraSection,answers:unknown,
):{correct:number;total:number;review:ExtraReview[]} {
  if (!answers || typeof answers!=="object" || Array.isArray(answers))
    throw Error("Submit valid practice answers.");
  const submitted=answers as Record<string,unknown>;
  const originals=EXTRA_QUESTIONS.filter(q=>q.exam===exam && q.section===section);
  if (Object.keys(submitted).length>originals.length ||
      Object.keys(submitted).some(id=>!originals.some(q=>q.id===id)))
    throw Error("Invalid question selection.");
  const review=originals.map(q=>{
    const answer=submitted[q.id];
    if (answer!==undefined && (!Number.isInteger(answer) ||
        (answer as number)<0 || (answer as number)>=q.options.length))
      throw Error("Choose a valid answer option.");
    const selected=typeof answer==="number"?answer:-1;
    const {correct, ...rest}=q;
    return {...rest,correct,selected,isCorrect:selected===correct};
  });
  return {correct:review.filter(q=>q.isCorrect).length,total:review.length,review};
}


/** Verified proposal to open one original mini-drill, never an auto-start. */
export type ExtraDrillProposal = {
  exam:ExtraExam;
  section:ExtraSection;
  available:number;
  rationale:string;
};
export function validateExtraDrillProposal(value:unknown):ExtraDrillProposal {
  if(!value||typeof value!=="object"||Array.isArray(value))
    throw Error("Invalid extra exam drill proposal.");
  const input=value as Record<string,unknown>;
  const {exam,section}=validateExtraExam(input.exam,input.section);
  const available=EXTRA_QUESTIONS.filter(q=>q.exam===exam&&q.section===section).length;
  if(input.available!==available || available<1 ||
    typeof input.rationale!=="string" || !input.rationale.trim() ||
    input.rationale.length>240)
    throw Error("Invalid extra exam practice availability.");
  return {exam,section,available,rationale:input.rationale};
}
/** Choose the least-practiced available section, then a measured focus area.
 * Only evidence from the signed-in learner may influence the recommendation.
 */
export function recommendExtraExamDrill(
  attempts:readonly ExtraAttempt[],
  requestedExam:unknown,
  requestedSection?:unknown,
):ExtraDrillProposal {
  if(requestedExam!=="est-i" && requestedExam!=="act")
    throw Error("Choose EST I or ACT.");
  const exam=requestedExam as ExtraExam;
  if(requestedSection!==undefined)
    validateExtraExam(exam,requestedSection);
  const options=EXTRA_SECTIONS[exam].filter(section=>
    EXTRA_QUESTIONS.some(q=>q.exam===exam&&q.section===section));
  if(!options.length) throw Error("No original questions available.");
  const section=requestedSection as ExtraSection|undefined ??
    [...options].sort((a,b)=>{
      const stat=(section:ExtraSection)=>{
        const valid=attempts.filter(r=>r.exam===exam && r.section===section &&
          Number.isInteger(r.total)&&r.total>0 &&
          Number.isInteger(r.correct)&&r.correct>=0&&r.correct<=r.total);
        const total=valid.reduce((sum,item)=>sum+item.total,0);
        const correct=valid.reduce((sum,item)=>sum+item.correct,0);
        return {attempts:valid.length,accuracy:total?correct/total:1};
      };
      const x=stat(a),y=stat(b);
      return x.attempts-y.attempts || x.accuracy-y.accuracy;
    })[0];
  const count=attempts.filter(r=>r.exam===exam&&r.section===section).length;
  const rationale=count===0
    ?"You have no saved attempts for this section. Start with a short original baseline."
    :"Your saved results suggest another independent short drill in this section.";
  return validateExtraDrillProposal({
    exam,section,rationale,
    available:EXTRA_QUESTIONS.filter(q=>q.exam===exam&&q.section===section).length,
  });
}
