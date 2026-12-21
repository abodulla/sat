import type { Category, Section } from "./types.ts";
import type { SatSkill } from "./sat-skills.ts";
import { workshops } from "../content/workshops.ts";
import { phase3Lessons } from "../content/sat-lessons.ts";

export type ConceptCheck = {
  prompt: string;
  options: readonly [string, string, string, string];
  correct: 0 | 1 | 2 | 3;
  explanation: string;
};

export type ConceptLesson = {
  id: string;
  section: Section;
  category: Category;
  skill?: SatSkill;
  title: string;
  summary: string;
  rule: string;
  example: string;
  tips: readonly string[];
  checks: readonly [ConceptCheck, ConceptCheck];
};

/** Independently written learning material, not official College Board test content. */
export const CONCEPT_LESSONS: readonly ConceptLesson[] = [
  {
    id:"grammar-subject-verb",section:"rw",category:"Standard English Conventions",
    title:"Subject–verb agreement",summary:"Match the verb to the sentence's actual subject.",
    rule:"Find the main subject and ignore interrupting phrases such as 'along with the reports'. Singular subjects take singular present-tense verbs; plural subjects take plural verbs.",
    example:"The collection of essays is on the shelf. The subject is 'collection', not 'essays'.",
    tips:["Cross out prepositional phrases to identify the subject.","With 'each' and 'every', check for a singular subject."],
    checks:[
      {prompt:"The series of experiments ___ a surprising result.",options:["reveal","reveals","have reveal","are revealing"],correct:1,explanation:"'Series' is the singular subject; 'of experiments' doesn't change its number."},
      {prompt:"The scientists who study marine life ___ their findings each year.",options:["publishes","has published","publish","publishing"],correct:2,explanation:"'Scientists' is the plural subject; 'publish' agrees with it."}
    ]
  },
  {
    id:"grammar-boundaries",section:"rw",category:"Standard English Conventions",
    title:"Complete sentences and boundaries",summary:"Recognize independent clauses and avoid run-ons.",
    rule:"An independent clause has a subject and a finite verb and can stand alone. Join two independent clauses with a period, semicolon, or comma plus a coordinating conjunction.",
    example:"The data were incomplete; the team repeated the trial.",
    tips:["A comma alone cannot join two complete sentences.","'Although' turns a clause into a dependent one."],
    checks:[
      {prompt:"Which correctly joins two independent clauses?",options:["The window closed, the room grew quiet.","The window closed; the room grew quiet.","The window closed the room grew quiet.","The window closed, the room growing quiet."],correct:1,explanation:"The semicolon correctly separates two related independent clauses."},
      {prompt:"Which is a complete independent clause?",options:["Because the study ended.","When the results arrived.","Although it was raining.","The committee approved the plan."],correct:3,explanation:"This sentence has a subject, a complete verb and a finished thought."}
    ]
  },
  {
    id:"grammar-modifiers",section:"rw",category:"Standard English Conventions",
    title:"Misplaced and dangling modifiers",summary:"Put descriptions next to what they describe.",
    rule:"An introductory modifying phrase should logically describe the subject that immediately follows it. Avoid making an object perform an action it cannot do.",
    example:"Walking through the gallery, Maya noticed a painting. Maya is the person walking.",
    tips:["Ask: who is doing the action in the opening phrase?","Move descriptive phrases beside the word they modify."],
    checks:[
      {prompt:"Choose the sentence with a correctly placed modifier.",options:["Running for the bus, the bag slipped.","Running for the bus, Leo dropped his bag.","Running for the bus, the street felt long.","Running for the bus, the rain started."],correct:1,explanation:"Leo is the person running, so the modifier describes the correct subject."},
      {prompt:"Choose the clearest sentence.",options:["Covered in dust, the archaeologist opened the box.","The archaeologist opened the box covered in dust.","The archaeologist opened the dust-covered box.","Opening the box, it was dusty."],correct:2,explanation:"'Dust-covered' directly modifies 'box' without ambiguity."}
    ]
  },
  {
    id:"grammar-punctuation",section:"rw",category:"Standard English Conventions",
    title:"Semicolons, colons and commas",summary:"Choose punctuation based on clause structure.",
    rule:"A semicolon can join independent clauses. A colon introduces an explanation or list after a complete clause. Commas separate nonessential information but should not split a subject from its verb.",
    example:"She packed three tools: a ruler, a compass, and a notebook.",
    tips:["Check that the words before a colon form a complete sentence.","A semicolon functions much like a period between independent clauses."],
    checks:[
      {prompt:"The laboratory used two methods___ observation and simulation.",options:[",","; ",":","— because"],correct:2,explanation:"A complete clause precedes the colon, which introduces the two methods."},
      {prompt:"Choose the correct punctuation.",options:["The novel was short; its impact was lasting.","The novel was short, its impact was lasting.","The novel was short: and its impact was lasting.","The novel; was short its impact was lasting."],correct:0,explanation:"Two independent clauses are correctly joined by a semicolon."}
    ]
  },
  {
    id:"grammar-apostrophes",section:"rw",category:"Standard English Conventions",
    title:"Possessives and apostrophes",summary:"Distinguish ownership from plurals and contractions.",
    rule:"Use 's for a singular possessor (the author's book), s' for a regular plural possessor (the students' work), and no apostrophe for an ordinary plural. 'Its' is possessive; 'it's' means 'it is'.",
    example:"The students' projects were displayed, and each project had its own label.",
    tips:["Expand 'it's' to 'it is' to test the contraction.","Do not add apostrophes to make plurals."],
    checks:[
      {prompt:"Choose the correct phrase for reports written by several teachers.",options:["teacher's reports","teachers reports","teachers' reports","teacher reports'"],correct:2,explanation:"The regular plural 'teachers' takes an apostrophe after the s to show possession."},
      {prompt:"The robot adjusted ___ position after the test.",options:["it's","its","its'","it"],correct:1,explanation:"'Its' shows possession; 'it's' means 'it is'."}
    ]
  },
  {
    id:"grammar-parallel",section:"rw",category:"Standard English Conventions",
    title:"Parallel structure",summary:"Keep equivalent ideas grammatically consistent.",
    rule:"Items in a list or comparison should use matching grammatical forms. After 'both ... and' or 'not only ... but also', use parallel constructions.",
    example:"The program teaches students to code, to test, and to debug.",
    tips:["Look for lists that mix nouns and verbs.","Match each grammatical unit after paired conjunctions."],
    checks:[
      {prompt:"Which sentence is parallel?",options:["Mina enjoys reading, sketching, and to swim.","Mina enjoys to read, sketching, and swimming.","Mina enjoys reading, sketching, and swimming.","Mina enjoys reading, sketch, and swimming."],correct:2,explanation:"All three activities use the -ing form."},
      {prompt:"The course aims to improve accuracy and ___ confidence.",options:["strengthening","to strengthen","strengthen","strengthened"],correct:2,explanation:"'Improve' and 'strengthen' are parallel base verbs after 'to'."}
    ]
  },
  {
    id:"grammar-transitions",section:"rw",category:"Expression of Ideas",
    title:"Transitions and relationships",summary:"Use the logic between sentences to select a transition.",
    rule:"A transition can signal addition, contrast, cause and effect, or an example. Decide the relationship before checking answer choices.",
    example:"The first method was slow. However, it produced more accurate results.",
    tips:["'However' signals contrast; 'therefore' signals a result.","Read both sentences before choosing a transition."],
    checks:[
      {prompt:"The material is inexpensive. ___, it is widely available.",options:["Nevertheless","In addition","On the contrary","Despite"],correct:1,explanation:"‘In addition’ introduces a second advantage."},
      {prompt:"The sample was contaminated. ___, the researchers repeated the experiment.",options:["For example","In contrast","Consequently","Likewise"],correct:2,explanation:"Repeating the experiment is a consequence of contamination."}
    ]
  },
  {
    id:"grammar-concision",section:"rw",category:"Expression of Ideas",
    title:"Precision and concision",summary:"Choose clear wording without redundant information.",
    rule:"Keep the meaning and required detail, but remove unnecessary repetition and wordiness. On the SAT, concise is not automatically correct: clarity and grammatical logic come first.",
    example:"'At this point in time' can usually become 'now'.",
    tips:["Check whether two phrases repeat the same information.","Avoid replacing precise words with vague ones just to shorten a sentence."],
    checks:[
      {prompt:"Which is the clearest, most concise sentence?",options:["The final outcome was a result that was unexpected.","The outcome turned out to be an unexpected result.","The unexpected outcome surprised the team.","The team was surprised due to the unexpected nature of the outcome."],correct:2,explanation:"It expresses the idea directly without unnecessary repetition."},
      {prompt:"Choose the best revision: 'The reason was because the road flooded.'",options:["Because the road flooded was the reason.","The reason resulted because the road was flooded.","The road was flooded for the reason because.","The road flooded."],correct:3,explanation:"'The road flooded' removes the redundant 'reason was because' construction."}
    ]
  },
  {
    id:"reading-evidence",section:"rw",category:"Information & Ideas",
    title:"Evidence and inferences",summary:"Select claims actually supported by the passage.",
    rule:"A supported inference must follow from the evidence, not from outside assumptions. For evidence questions, identify the claim and choose the detail that directly supports it.",
    example:"If the passage says several plants grew faster in shade, it does not establish that all plants prefer shade.",
    tips:["Avoid extreme answers that go beyond the text.","Identify the evidence before interpreting it."],
    checks:[
      {prompt:"A study reports that 8 of 10 seedlings grew taller under blue light than under red light. Which claim is best supported?",options:["All plants require blue light.","In this study, most seedlings grew taller under blue light.","Blue light always doubles plant growth.","Red light prevents seedling growth."],correct:1,explanation:"Only the result for the studied seedlings is supported."},
      {prompt:"A writer claims that a library's weekend hours increased usage. Which evidence best supports that claim?",options:["The library opened in 1920.","Its collection includes maps.","Weekend visitor counts rose after hours expanded.","A nearby museum also opens on weekends."],correct:2,explanation:"The before-and-after visitor counts relate directly to increased use."}
    ]
  },
  {
    id:"reading-words-context",section:"rw",category:"Craft & Structure",
    title:"Words in context",summary:"Determine a word's meaning from its role in a passage.",
    rule:"Substitute each candidate meaning into the sentence and check the author's intended sense. Familiar words can have different meanings in academic contexts.",
    example:"In 'The results were striking,' striking means noticeable, not physically hitting.",
    tips:["Read the surrounding sentence for tone and logic.","Avoid selecting a familiar meaning without checking context."],
    checks:[
      {prompt:"In 'The researcher maintained that the pattern was consistent,' maintained most nearly means...",options:["repaired","argued","stored","cleaned"],correct:1,explanation:"'Maintained that' means asserted or argued a position."},
      {prompt:"In 'The committee adopted a novel approach,' novel most nearly means...",options:["fictional","lengthy","new","ordinary"],correct:2,explanation:"'Novel' describes the approach as new or original."}
    ]
  },
  {
    id:"math-linear",section:"math",category:"Algebra",
    title:"Linear equations",summary:"Isolate the variable with inverse operations.",
    rule:"To solve ax + b = c, first subtract b from both sides, then divide by a when a is nonzero. Check by substitution.",
    example:"3x + 5 = 20 → 3x = 15 → x = 5.",
    tips:["Whatever you do to one side, do to the other.","Distribute before combining like terms."],
    checks:[
      {prompt:"Solve: 4x - 7 = 21.",options:["5","6","7","8"],correct:2,explanation:"Add 7: 4x = 28. Divide by 4: x = 7."},
      {prompt:"Solve: 2(x + 3) = 18.",options:["6","9","12","15"],correct:0,explanation:"Divide by 2: x + 3 = 9, so x = 6."}
    ]
  },
  {
    id:"math-slope",section:"math",category:"Algebra",
    title:"Slope and intercepts",summary:"Understand the line y = mx + b.",
    rule:"The slope m is change in y divided by change in x. The y-intercept b is the y-value when x = 0.",
    example:"Through (1, 2) and (3, 8), m = (8 - 2)/(3 - 1) = 3.",
    tips:["Keep subtraction order consistent in both numerator and denominator.","A negative slope means y falls as x rises."],
    checks:[
      {prompt:"What is the slope through (2, 4) and (6, 12)?",options:["1","2","4","8"],correct:1,explanation:"(12 - 4)/(6 - 2) = 8/4 = 2."},
      {prompt:"What is the y-intercept of y = -3x + 7?",options:["-3","0","3","7"],correct:3,explanation:"At x = 0, y = 7."}
    ]
  },
  {
    id:"math-systems",section:"math",category:"Algebra",
    title:"Systems of equations",summary:"Find values satisfying both equations.",
    rule:"Use substitution or elimination. For elimination, add or subtract equations so one variable cancels.",
    example:"x + y = 7 and x - y = 1 → 2x = 8 → x = 4, y = 3.",
    tips:["Always check both original equations.","No solution occurs when distinct parallel lines never meet."],
    checks:[
      {prompt:"If x + y = 10 and x - y = 4, what is x?",options:["3","5","7","14"],correct:2,explanation:"Adding the equations gives 2x = 14, so x = 7."},
      {prompt:"What is the solution to y = x + 1 and y = 2x - 2?",options:["(3, 4)","(2, 3)","(1, 2)","(4, 3)"],correct:0,explanation:"x + 1 = 2x - 2 gives x = 3 and y = 4."}
    ]
  },
  {
    id:"math-quadratic",section:"math",category:"Advanced Math",
    title:"Quadratics and factoring",summary:"Find roots and use quadratic structure.",
    rule:"To solve (x-a)(x-b)=0, set each factor equal to zero. A quadratic y = ax² + bx + c has axis x = -b/(2a).",
    example:"x² - 5x + 6 = (x - 2)(x - 3), so x = 2 or x = 3.",
    tips:["Use the zero-product property only when the product equals zero.","The vertex's x-coordinate is -b/(2a)."],
    checks:[
      {prompt:"What are the roots of x² - 9 = 0?",options:["0 and 9","-9 and 9","-3 and 3","3 only"],correct:2,explanation:"x² = 9, so x = ±3."},
      {prompt:"What is the axis of symmetry of y = x² - 6x + 2?",options:["x = -6","x = -3","x = 6","x = 3"],correct:3,explanation:"x = -b/(2a) = 6/2 = 3."}
    ]
  },
  {
    id:"math-exponents",section:"math",category:"Advanced Math",
    title:"Exponent rules",summary:"Use exponents to simplify expressions.",
    rule:"When multiplying powers with the same nonzero base, add exponents. When dividing, subtract exponents. Raising a power to a power multiplies exponents.",
    example:"x³ × x⁴ = x⁷, and (x²)³ = x⁶.",
    tips:["Exponent rules require checking that bases match.","x⁰ = 1 for x ≠ 0."],
    checks:[
      {prompt:"Simplify a³ × a⁵.",options:["a⁸","a¹⁵","a²","2a⁸"],correct:0,explanation:"Add exponents with the same base: 3 + 5 = 8."},
      {prompt:"Simplify (x³)².",options:["x⁵","x⁶","x⁹","2x³"],correct:1,explanation:"Multiply exponents: 3 × 2 = 6."}
    ]
  },
  {
    id:"math-functions",section:"math",category:"Advanced Math",
    title:"Function notation",summary:"Read and evaluate f(x).",
    rule:"f(a) means evaluate the rule at input a. Substitute the input into the expression; f(a) is an output, not multiplication.",
    example:"If f(x) = 2x² - 1, then f(3) = 2(9) - 1 = 17.",
    tips:["Use parentheses when substituting a negative number.","A function assigns one output to each allowed input."],
    checks:[
      {prompt:"If f(x) = 3x - 2, what is f(5)?",options:["8","10","13","15"],correct:2,explanation:"3(5) - 2 = 13."},
      {prompt:"If g(x) = x² + 4, what is g(-2)?",options:["0","4","6","8"],correct:3,explanation:"(-2)² + 4 = 4 + 4 = 8."}
    ]
  },
  {
    id:"math-percent",section:"math",category:"Problem Solving & Data Analysis",
    title:"Percent changes",summary:"Calculate increases and decreases correctly.",
    rule:"New value = original × (1 + percent/100) for increases, or original × (1 - percent/100) for decreases. Sequential changes use the new base each time.",
    example:"An $80 item with 25% off costs 80 × 0.75 = $60.",
    tips:["Identify what the percentage is taken of.","Two successive 10% increases are not a single 20% increase."],
    checks:[
      {prompt:"A $200 item is discounted by 15%. What is the price?",options:["$170","$175","$185","$230"],correct:0,explanation:"200 × (1 - 0.15) = 170."},
      {prompt:"A population rises from 50 to 60. What is the percent increase?",options:["10%","20%","25%","50%"],correct:1,explanation:"The increase is 10, and 10/50 = 20%."}
    ]
  },
  {
    id:"math-circles",section:"math",category:"Geometry & Trigonometry",
    title:"Circles and area",summary:"Use radius, diameter, circumference and area.",
    rule:"For radius r, diameter d = 2r, circumference C = 2πr, and area A = πr². Always square the radius, not π.",
    example:"A circle with radius 4 has area 16π and circumference 8π.",
    tips:["Distinguish square units (area) from linear units (circumference).","The diameter is twice the radius."],
    checks:[
      {prompt:"What is the area of a circle with radius 3?",options:["6π","9π","12π","18π"],correct:1,explanation:"A = π(3²) = 9π."},
      {prompt:"What is the circumference of a circle with diameter 10?",options:["5π","20π","100π","10π"],correct:3,explanation:"C = πd = 10π."}
    ]
  },
  {
    id:"math-pythagorean",section:"math",category:"Geometry & Trigonometry",
    title:"Right triangles",summary:"Solve for missing sides with the Pythagorean theorem.",
    rule:"In a right triangle, a² + b² = c², where c is the hypotenuse opposite the right angle. The rule does not apply to arbitrary triangles.",
    example:"Legs 5 and 12 give a hypotenuse √(25 + 144) = 13.",
    tips:["Check that the triangle has a 90° angle.","The hypotenuse is always the longest side."],
    checks:[
      {prompt:"A right triangle has legs 9 and 12. What is its hypotenuse?",options:["15","18","21","25"],correct:0,explanation:"c² = 81 + 144 = 225, so c = 15."},
      {prompt:"A right triangle's hypotenuse is 41 and one leg is 9. Find the other leg.",options:["30","32","36","40"],correct:3,explanation:"The unknown leg squared is 41² − 9² = 1,600, so the leg is 40."}
    ]
  },
  ...phase3Lessons,
];

const existingLessonSkills: Record<string, SatSkill> = {
  "grammar-subject-verb": "form-structure-sense",
  "grammar-boundaries": "boundaries",
  "grammar-modifiers": "form-structure-sense",
  "grammar-punctuation": "boundaries",
  "grammar-apostrophes": "form-structure-sense",
  "grammar-parallel": "form-structure-sense",
  "grammar-transitions": "transitions",
  "grammar-concision": "rhetorical-synthesis",
  "reading-evidence": "textual-evidence",
  "reading-words-context": "words-context",
  "math-linear": "linear-one",
  "math-slope": "linear-two",
  "math-systems": "linear-systems",
  "math-quadratic": "nonlinear-equations",
  "math-exponents": "equivalent-expressions",
  "math-functions": "nonlinear-functions",
  "math-percent": "percentages",
  "math-circles": "circles",
  "math-pythagorean": "right-triangles-trig",
};

export function conceptLessonSkill(lesson: ConceptLesson): SatSkill | undefined {
  return lesson.skill ?? existingLessonSkills[lesson.id];
}

export type ConceptProgress = {
  lessonId: string;
  attempts: number;
  bestScore: number;
  lastAttemptAt: string;
  completedAt?: string;
};

export function gradeConceptLesson(lesson: ConceptLesson, selections: readonly number[]): {
  score: number;
  correct: readonly boolean[];
} {
  if (selections.length !== lesson.checks.length ||
      selections.some(answer => !Number.isInteger(answer) || answer < 0 || answer > 3))
    throw new Error("Answer both checks before submitting.");
  const correct = lesson.checks.map((check, i) => check.correct === selections[i]);
  return { score: correct.filter(Boolean).length, correct };
}

export function updateConceptProgress(
  previous: readonly ConceptProgress[],
  lessonId: string,
  score: number,
  at: string = new Date().toISOString(),
): ConceptProgress[] {
  const lesson = CONCEPT_LESSONS.find(item => item.id === lessonId);
  if (!lesson || !Number.isInteger(score) || score < 0 || score > lesson.checks.length ||
      !Number.isFinite(Date.parse(at)))
    throw new Error("Invalid lesson result.");
  const current = previous.find(entry => entry.lessonId === lessonId);
  const record: ConceptProgress = {
    lessonId,
    attempts: Math.min(10000, (current?.attempts ?? 0) + 1),
    bestScore: Math.max(current?.bestScore ?? 0, score),
    lastAttemptAt: new Date(at).toISOString(),
    ...((current?.completedAt || score === lesson.checks.length)
      ? { completedAt: current?.completedAt ?? new Date(at).toISOString() } : {}),
  };
  return [...previous.filter(entry => entry.lessonId !== lessonId), record];
}

export type LessonResume = {
  lessonId: string;
  index: number;
  answers: readonly [number, number];
};
export type VideoResume = {
  skill: SatSkill;
  seconds: number;
};
type LessonRecords = {
  conceptProgress?: ConceptProgress[];
  lessonResume?: LessonResume;
  videoResume?: VideoResume;
};

export function normalizeConceptData(input: Record<string, unknown>): LessonRecords {
  const resume:LessonRecords = {};
  const lesson = input.lessonResume as LessonResume | undefined;
  const video = input.videoResume as VideoResume | undefined;
  if (lesson && CONCEPT_LESSONS.some(item=>item.id===lesson.lessonId) &&
      [0,1].includes(lesson.index) && Array.isArray(lesson.answers) && lesson.answers.length===2 &&
      lesson.answers.every(n=>Number.isInteger(n) && n>=-1 && n<=3)) {
    resume.lessonResume = {lessonId:lesson.lessonId,index:lesson.index,answers:[lesson.answers[0],lesson.answers[1]]};
  }
  if (video && workshops.some(item=>item.skill===video.skill) &&
      Number.isInteger(video.seconds) && video.seconds>=0 && video.seconds<=3600) {
    resume.videoResume = {skill:video.skill,seconds:video.seconds};
  }
  if (!Array.isArray(input.conceptProgress)) return resume;
  if (input.conceptProgress.length > CONCEPT_LESSONS.length + 5)
    throw new Error("Lesson progress contains too many entries.");
  const seen = new Set<string>();
  return {
    ...resume,
    conceptProgress: input.conceptProgress.flatMap((value): ConceptProgress[] => {
      if (!value || typeof value !== "object") return [];
      const raw = value as Record<string, unknown>;
      if (typeof raw.lessonId !== "string" || seen.has(raw.lessonId) ||
          !CONCEPT_LESSONS.some(lesson => lesson.id === raw.lessonId) ||
          !Number.isInteger(raw.attempts) || Number(raw.attempts) < 1 || Number(raw.attempts) > 10000 ||
          !Number.isInteger(raw.bestScore) || Number(raw.bestScore) < 0 || Number(raw.bestScore) > 2 ||
          typeof raw.lastAttemptAt !== "string" ||
          !Number.isFinite(Date.parse(raw.lastAttemptAt)) ||
          (raw.completedAt !== undefined && (typeof raw.completedAt !== "string" ||
            !Number.isFinite(Date.parse(raw.completedAt)) || Number(raw.bestScore) !== 2)))
        return [];
      seen.add(raw.lessonId);
      return [{
        lessonId: raw.lessonId,
        attempts: Number(raw.attempts),
        bestScore: Number(raw.bestScore),
        lastAttemptAt: new Date(raw.lastAttemptAt).toISOString(),
        ...(raw.completedAt ? {completedAt: new Date(raw.completedAt).toISOString()} : {}),
      }];
    })
  };
}
