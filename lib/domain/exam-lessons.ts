import {
  EXTRA_QUESTIONS,EXTRA_SECTIONS,type ExtraExam,type ExtraSection,
} from "./extra-exam-practice.ts";

/** Original formative micro-lessons aligned to the current short question bank.
 * These are not copyrighted official test-prep explanations or AI-generated content.
 */
export type ExamLesson={
  id:string;
  exam:ExtraExam;
  section:ExtraSection;
  skill:string;
  title:string;
  principle:string;
  workedExample:string;
  steps:readonly [string,string];
  check:{prompt:string;choices:readonly [string,string];correct:0|1;feedback:string};
};
const lesson=(id:string,exam:ExtraExam,section:ExtraSection,skill:string,
  title:string,principle:string,workedExample:string,
  steps:[string,string],prompt:string,choices:[string,string],
  correct:0|1,feedback:string):ExamLesson=>({
  id,exam,section,skill,title,principle,workedExample,steps,
  check:{prompt,choices,correct,feedback},
});
export const EXAM_LESSONS:readonly ExamLesson[]=[
  lesson("est-lit-transitions","est-i","literacy","Transitions","Connect ideas with logic",
    "Identify the relationship between two statements before choosing a transition.",
    "The roof leaked. Therefore, the family repaired it. The second sentence follows as a result.",
    ["Label the relationship: cause, contrast, addition or example.","Read the sentences again with the chosen word."],
    "A study was small. ___, its findings were useful.",
    ["Nevertheless,","For example,"],0,"The second sentence contrasts with the first."),
  lesson("est-lit-main","est-i","literacy","Main idea","Find what the entire passage says",
    "A main idea includes the central subject and what the writer says about it—not a single detail.",
    "If a paragraph discusses trees providing shade, cleaner air and habitats, the main idea is that trees benefit cities.",
    ["State the subject in a few words.","Choose the answer broad enough to cover all supporting details."],
    "A paragraph describes three ways libraries help communities. What is the main idea?",
    ["Libraries offer several community benefits.","One library has a long opening schedule."],0,"The first option covers all the examples."),
  lesson("est-lit-structure","est-i","literacy","Sentence structure","Join complete clauses correctly",
    "Two independent clauses joined with a coordinating conjunction generally require a comma before the conjunction.",
    "The test ended, and the students checked their answers. Each half can stand on its own.",
    ["Check whether both sides have a subject and complete verb.","Use a correct connector and punctuation pattern."],
    "Which punctuation works for two independent clauses joined by 'but'?",
    ["A comma before but","No punctuation ever"],0,"A comma before a coordinating conjunction connects these independent clauses."),
  lesson("est-lit-vocab","est-i","literacy","Vocabulary in context","Use nearby clues",
    "A word's meaning depends on how it functions in its sentence, not just its most familiar definition.",
    "An innovative design was unlike earlier models. 'Innovative' means new or original here.",
    ["Read the sentence without the unfamiliar word.","Use nearby contrasts and examples to choose a meaning."],
    "'Her cautious approach avoided unnecessary risk.' Cautious means:",
    ["Careful","Hasty"],0,"Avoiding risk is evidence of a careful approach."),
  lesson("est-math-linear","est-i","math","Linear equations","Keep equations balanced",
    "Undo addition or subtraction, then multiplication or division, doing the same operation on both sides.",
    "If 3x + 5 = 17, subtract 5 and divide by 3 to find x = 4.",
    ["Isolate the term containing the variable.","Substitute the result to confirm both sides agree."],
    "If 2x + 6 = 14, x equals:",["4","10"],0,"Subtract 6 to obtain 2x = 8, then divide by 2."),
  lesson("est-math-percent","est-i","math","Percentages","Apply the right multiplier",
    "A percentage is a fraction of 100. For discounts, subtract the discount amount from the original value.",
    "A 20% discount on 50 leaves 50 × 0.80 = 40.",
    ["Convert the percentage to a decimal.","Multiply by the remaining percentage for discounts."],
    "A 10% discount on 80 gives a final price of:",["72","88"],0,"90% of 80 is 72."),
  lesson("est-math-functions","est-i","math","Functions","Substitute the input",
    "Function notation f(a) asks for the output after substituting a for the variable.",
    "For f(x) = 2x + 7, f(3) = 2(3) + 7 = 13.",
    ["Replace every variable with the specified input.","Follow the order of operations."],
    "For f(x) = x + 9, f(4) is:",["13","9"],0,"Substituting 4 yields 4 + 9."),
  lesson("est-math-geometry","est-i","math","Geometry","Match the shape and formula",
    "Area measures a two-dimensional region; perimeter measures the distance around it.",
    "A rectangle with sides 5 cm and 3 cm has area 15 cm², not 16 cm².",
    ["Sketch and label the shape.","Select the formula for the requested quantity and use matching units."],
    "A rectangle's area is found with:",["Length × width","2(length + width)"],0,"The second expression computes perimeter."),
  lesson("act-eng-punctuation","act","english","Punctuation","Punctuate the actual sentence",
    "Do not insert punctuation that separates a subject from its verb unless another rule demands it.",
    "The collection of maps is valuable. There is no comma between 'maps' and 'is'.",
    ["Identify the subject and main verb.","Remove punctuation that interrupts their connection."],
    "Which is correctly punctuated?",["The display opens today.","The display, opens today."],0,"The subject and verb should remain connected."),
  lesson("act-eng-agreement","act","english","Subject-verb agreement","Locate the true subject",
    "Prepositional phrases after a subject do not change whether that subject is singular or plural.",
    "The box of letters is heavy. The subject is the singular 'box'.",
    ["Cross out modifying phrases temporarily.","Match the verb to the main subject."],
    "The set of books ___ on the shelf.",["is","are"],0,"The singular noun 'set' controls the verb."),
  lesson("act-eng-concise","act","english","Conciseness","Keep meaning without extra words",
    "The best revision conveys all necessary information clearly and removes repetition.",
    "'Made the decision to leave' can become 'decided to leave'.",
    ["Identify the essential action.","Reject options that add repetition or remove a key idea."],
    "Which is more concise?",["She decided to study.","She made a decision about studying."],0,"'Decided' conveys the action directly."),
  lesson("act-eng-transitions","act","english","Transitions","Choose the logical connection",
    "A transition should reflect the relationship between ideas rather than merely sound formal.",
    "The route was long. However, the travelers arrived early. 'However' signals contrast.",
    ["Name the relationship between sentences.","Check that the transition preserves the intended meaning."],
    "'The project succeeded. ___, it received additional funding.'",["Consequently,","In contrast,"],0,"Funding is presented as a consequence."),
  lesson("act-math-linear","act","math","Linear equations","Undo operations in reverse",
    "Isolate the variable without changing the equality of the two sides.",
    "For 5x − 3 = 22, add 3, then divide by 5; x = 5.",
    ["Undo constants first.","Divide by the variable's coefficient and check."],
    "Solve 4x + 2 = 18.",["x = 4","x = 5"],0,"Subtract 2 and divide 16 by 4."),
  lesson("act-math-probability","act","math","Probability","Count favorable outcomes",
    "For equally likely outcomes, probability equals favorable outcomes divided by all possible outcomes.",
    "With 2 red and 6 blue cards, P(red) = 2/8 = 1/4.",
    ["Identify the event being asked about.","Count all possible outcomes without leaving any out."],
    "One green card among five equal cards has probability:",["1/5","1/4"],0,"There is one favorable result out of five."),
  lesson("act-math-mean","act","math","Mean","Divide the sum by the count",
    "The arithmetic mean is the total of all values divided by how many values there are.",
    "The mean of 2, 6 and 10 is (2 + 6 + 10)/3 = 6.",
    ["Add all the given values.","Divide by the number of values, not the largest value."],
    "The mean of 4 and 8 is:",["6","12"],0,"(4 + 8)/2 = 6."),
  lesson("act-math-slope","act","math","Slope","Find rise over run",
    "For two distinct x-values, slope equals change in y divided by change in x.",
    "From (1, 2) to (3, 8), slope is (8 − 2)/(3 − 1) = 3.",
    ["Subtract coordinates in the same order.","Divide vertical change by horizontal change."],
    "Points (0, 1) and (2, 5) have slope:",["2","4"],0,"Rise 4 divided by run 2 equals 2."),
  lesson("act-read-central","act","reading","Central idea","Summarize the author's focus",
    "A central idea explains the passage's overall message; individual examples provide evidence.",
    "A passage on river restoration discussing fish, water quality and banks is chiefly about restoring river ecosystems.",
    ["Identify the repeated subject and claim.","Choose an answer encompassing most paragraphs."],
    "A passage lists several outcomes of restoring wetlands. Best central idea?",
    ["Restoration benefits wetland ecosystems.","One bird nest was found."],0,"One example cannot summarize all the outcomes."),
  lesson("act-read-inference","act","reading","Inference","Infer only what evidence supports",
    "An inference goes beyond the explicit words but must be justified by details in the passage.",
    "A traveler packs both a coat and umbrella; the reader can infer preparation for uncertain weather.",
    ["Underline the details supporting the conclusion.","Reject dramatic claims that go beyond those details."],
    "A student rereads instructions twice. Best inference?",
    ["The student wants to understand them.","The student dislikes the teacher."],0,"Rereading supports careful understanding, not dislike."),
  lesson("act-read-word","act","reading","Word meaning","Choose the contextual sense",
    "Replace the word with each proposed meaning and check the sentence's logic.",
    "'A tentative date may change' means the date is provisional.",
    ["Find clues before and after the word.","Test the substitute meaning in the same sentence."],
    "'Her response was brief' most nearly means:",["Short","Hostile"],0,"Brief describes length, not attitude."),
  lesson("act-read-evidence","act","reading","Supporting evidence","Match each claim to text",
    "Strong evidence directly supports the claim rather than offering merely related details.",
    "For the claim 'attendance increased,' the strongest evidence is a documented rise in visitors.",
    ["Restate exactly what the claim asserts.","Locate the sentence or data that proves that specific assertion."],
    "Best evidence that attendance grew?",["Visitors rose from 80 to 120.","The building was repainted."],0,"The figures directly compare attendance."),
  lesson("act-science-data","act","science","Data interpretation","Read labels before trends",
    "Axis titles, units and legends tell you which measurements the data show.",
    "If temperature rises from 15°C to 20°C, the change is 5°C, not 5%.",
    ["Identify units, variables and intervals.","Calculate only the difference or ratio requested."],
    "A value increases from 12 to 17. The absolute increase is:",["5","29"],0,"Subtract the original value from the new value."),
  lesson("act-science-design","act","science","Experimental design","Change one variable at a time",
    "A fair comparison isolates the independent variable while keeping other relevant factors controlled.",
    "To test light effects on plants, keep water and soil conditions comparable.",
    ["Identify what researchers deliberately change.","Identify what they measure and which conditions stay constant."],
    "To test fertilizer effect, which should be controlled?",["Water amount","Fertilizer type"],0,"Fertilizer is the test variable; water should be held comparable."),
  lesson("act-science-reasoning","act","science","Scientific reasoning","Separate evidence from explanation",
    "A hypothesis suggests a possible explanation; an observation documents what was measured or seen.",
    "'Growth increased by 3 cm' is an observation, while 'extra light caused growth' is a proposed explanation.",
    ["Identify the claim and the measured evidence.","Check whether evidence actually distinguishes competing explanations."],
    "Which is an observation?",["The solution turned blue.","It changed because of a hidden cause."],0,"The color is directly recorded; the proposed cause needs testing."),
  lesson("act-science-table","act","science","Reading a table","Track rows and columns accurately",
    "A table cell is interpreted by matching its row label, column heading and unit.",
    "In a table with time rows and distance columns, a distance at 5 seconds comes from the 5-second row.",
    ["Locate the correct row and column headings.","Check the units and any missing-value notes."],
    "To find rainfall in April, use:",["April's row and rainfall column","The first number anywhere"],0,"Matching both labels avoids using the wrong data."),
];
export function lessonsForExam(exam:ExtraExam,section?:ExtraSection) {
  return EXAM_LESSONS.filter(item=>item.exam===exam&&
    (section===undefined||item.section===section));
}
export function lessonForQuestion(exam:ExtraExam,section:ExtraSection,skill:string) {
  return EXAM_LESSONS.find(item=>item.exam===exam&&
    item.section===section&&item.skill===skill)??null;
}
export function lessonById(exam:ExtraExam,id:unknown) {
  if(typeof id!=="string")return null;
  return EXAM_LESSONS.find(item=>item.exam===exam&&item.id===id)??null;
}
/** Optional data-quality check used by tests; no question key is exposed to UI. */
export function missingLessonCoverage() {
  return EXTRA_QUESTIONS.filter(question=>
    !lessonForQuestion(question.exam,question.section,question.skill));
}
export function lessonsBelongToExam(exam:ExtraExam,section:ExtraSection) {
  return EXTRA_SECTIONS[exam].includes(section)&&lessonsForExam(exam,section).length>0;
}
