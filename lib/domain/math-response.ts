import type { Category } from "./types.ts";
import type { SatSkill } from "./sat-skills.ts";

export interface MathInputQuestion {
  id: string;
  category: Category;
  skill?: SatSkill;
  rights?: "original" | "authorized";
  source?: string;
  prompt: string;
  answer: number;
  explanation: string;
  tolerance?: number;
  /** Optional independent-practice difficulty; legacy grid-in items default to medium. */
  difficulty?: "easy" | "medium" | "hard";
}
/** Independent, original numeric-entry practice. No official item content. */
export const mathInputQuestions: readonly MathInputQuestion[] = [
  {id:"grid-01", category:"Algebra",prompt:"Solve for x: 3x + 7 = 34.",answer:9,explanation:"Subtract 7, then divide 27 by 3."},
  {id:"grid-02", category:"Advanced Math",prompt:"If f(x) = x² - 5x + 6, what is f(4)?",answer:2,explanation:"16 - 20 + 6 = 2."},
  {id:"grid-03", category:"Problem Solving & Data Analysis",prompt:"A class has 18 girls and 12 boys. What percent of the class are girls? Enter the number only.",answer:60,explanation:"18 out of 30 is 0.6, or 60%."},
  {id:"grid-04", category:"Geometry & Trigonometry",prompt:"A rectangle has area 84 and width 7. What is its length?",answer:12,explanation:"Area = length × width, so length = 84/7 = 12."},
  {id:"grid-05", category:"Algebra",prompt:"A line passes through (1, 4) and (3, 10). What is the slope?",answer:3,explanation:"Slope = (10 - 4)/(3 - 1) = 6/2 = 3."},
  {id:"grid-06", category:"Advanced Math",prompt:"What is the positive solution of x² = 49?",answer:7,explanation:"The positive square root of 49 is 7."},
  {id:"grid-07", category:"Problem Solving & Data Analysis",prompt:"The values are 4, 6, 8, 10, and 12. What is their mean?",answer:8,explanation:"Their sum is 40; 40/5 = 8."},
  {id:"grid-08", category:"Geometry & Trigonometry",prompt:"A right triangle has legs 6 and 8. What is its hypotenuse?",answer:10,explanation:"By the Pythagorean theorem, c = √(36 + 64) = 10."},
  {id:"grid-09", category:"Algebra",prompt:"If 2(x - 3) = 11, what is x?",answer:8.5,explanation:"Divide by 2: x - 3 = 5.5, so x = 8.5."},
  {id:"grid-10", category:"Problem Solving & Data Analysis",prompt:"A jar contains 3 red and 9 blue marbles. What is the probability of drawing red? Enter a fraction or decimal.",answer:0.25,explanation:"3/12 = 1/4 = 0.25."},
  {id:"grid-11", category:"Advanced Math",prompt:"What is the y-coordinate of the vertex of y = (x - 2)² - 5?",answer:-5,explanation:"In vertex form y = (x-h)² + k, the vertex y-value is k = -5."},
  {id:"grid-12", category:"Geometry & Trigonometry",prompt:"A circle has radius 5. What is its diameter?",answer:10,explanation:"Diameter is twice the radius: 2 × 5 = 10."},
];


/**
 * Additional independently written Math response items for adaptive SAT-style
 * exams. The existing twelve-item standalone grid-in drill is unchanged.
 * Routing draws from this expanded bank so a learner's Math Module 1
 * performance can affect numeric-entry items as well as multiple-choice items.
 */
export const satExamMathInputQuestions: readonly MathInputQuestion[] = [
  ...mathInputQuestions,
  {
    id: "grid-13", category: "Algebra", difficulty: "hard",
    prompt: "Solve for x: (x - 1)/(x + 2) = 3/5.",
    answer: 5.5,
    explanation: "Cross-multiply: 5(x - 1) = 3(x + 2). Therefore 2x = 11, so x = 11/2 or 5.5.",
  },
  {
    id: "grid-14", category: "Advanced Math", difficulty: "hard",
    prompt: "What is the smaller solution of 2x² - 7x + 3 = 0?",
    answer: 0.5,
    explanation: "Factor as (2x - 1)(x - 3) = 0. The solutions are 1/2 and 3; the smaller is 1/2.",
  },
  {
    id: "grid-15", category: "Advanced Math", difficulty: "hard",
    prompt: "If 4^(x - 1) = 64, what is x?",
    answer: 4,
    explanation: "Since 64 = 4³, the exponents are equal: x - 1 = 3, so x = 4.",
  },
  {
    id: "grid-16", category: "Problem Solving & Data Analysis", difficulty: "hard",
    prompt: "Five scores have a mean of 12. Three other scores have a mean of 18. What is the mean of all eight scores?",
    answer: 14.25,
    explanation: "The total is 5(12) + 3(18) = 114. Divide by eight to get 14.25.",
  },
  {
    id: "grid-17", category: "Advanced Math", difficulty: "hard",
    prompt: "The graphs y = (x - 3)² - 7 and y = 2 intersect at two points. What is the greater x-coordinate?",
    answer: 6,
    explanation: "Set (x - 3)² - 7 = 2. Then (x - 3)² = 9, so x = 0 or 6.",
  },
  {
    id: "grid-18", category: "Geometry & Trigonometry", difficulty: "hard",
    prompt: "A square is inscribed in a circle of radius 5. What is the area of the square?",
    answer: 50,
    explanation: "The square's diagonal equals the circle's diameter, 10. Area is diagonal squared divided by two: 100/2 = 50.",
  },
  {
    id: "grid-19", category: "Problem Solving & Data Analysis", difficulty: "hard",
    prompt: "A bag contains 4 red and 6 blue marbles. Two are drawn without replacement. What is the probability both are red? Enter a fraction or decimal.",
    answer: 2 / 15,
    explanation: "Multiply 4/10 by 3/9. The result is 12/90 = 2/15.",
  },
  {
    id: "grid-20", category: "Advanced Math", difficulty: "hard",
    prompt: "Find the positive solution of 1/x + 1/(x + 2) = 3/4.",
    answer: 2,
    explanation: "Multiply by 4x(x + 2) to obtain 4(x + 2) + 4x = 3x(x + 2). Rearranging gives 3x² - 2x - 8 = 0 = (3x + 4)(x - 2), so the positive solution is 2.",
  },
  {
    id: "grid-21", category: "Advanced Math", difficulty: "hard",
    prompt: "Let g(x) = 3x - 4. If g(g(x)) = 20, what is x?",
    answer: 4,
    explanation: "g(g(x)) = 3(3x - 4) - 4 = 9x - 16. Solve 9x - 16 = 20 to obtain x = 4.",
  },
  {
    id: "grid-22", category: "Geometry & Trigonometry", difficulty: "hard",
    prompt: "A trapezoid has parallel sides of lengths 8 and 14 and an area of 99. What is its height?",
    answer: 9,
    explanation: "Area = (8 + 14)h/2 = 11h. Then 99 = 11h, so h = 9.",
  },
  {
    id: "grid-23", category: "Geometry & Trigonometry", difficulty: "hard",
    prompt: "The circle (x - 2)² + (y + 3)² = 49 intersects the horizontal line y = -3 at two points. What is the larger x-coordinate?",
    answer: 9,
    explanation: "Substitute y = -3: (x - 2)² = 49, so x - 2 = ±7. The larger x-coordinate is 9.",
  },
  {
    id: "grid-24", category: "Advanced Math", difficulty: "hard",
    prompt: "For what value of c does the quadratic equation x² - 10x + c = 0 have exactly one real solution?",
    answer: 25,
    explanation: "Exactly one real solution requires a zero discriminant: (-10)² - 4c = 0, giving c = 25.",
  },
];

export function parseMathResponse(input: unknown): number | null {
  if (typeof input !== "string" || input.length > 40) return null;
  const value = input.trim();
  const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
  let result: number;
  if (decimal.test(value)) result = Number(value);
  else {
    const fraction = /^([+-]?\d+)\s*\/\s*([+-]?\d+)$/.exec(value);
    if (!fraction) return null;
    const denominator = Number(fraction[2]);
    if (denominator === 0) return null;
    result = Number(fraction[1]) / denominator;
  }
  return Number.isFinite(result) && Math.abs(result) <= 1_000_000 ? result : null;
}

export function gradeMathResponses(
  responses: readonly {id:string;answer:string}[],
  bank: readonly MathInputQuestion[] = mathInputQuestions,
) {
  if (!Array.isArray(responses) || responses.length !== bank.length) throw Error("Submit one answer for every numeric-entry question.");
  const seen = new Set<string>();
  const review = responses.map(entry => {
    if (!entry || typeof entry.id !== "string" || typeof entry.answer !== "string" ||
        seen.has(entry.id)) throw Error("Invalid or duplicate response.");
    const item = bank.find(q => q.id === entry.id);
    if (!item) throw Error("Unknown numeric-entry question.");
    seen.add(entry.id);
    const parsed = entry.answer.trim() ? parseMathResponse(entry.answer) : null;
    const isCorrect = parsed !== null && Math.abs(parsed - item.answer) <= (item.tolerance ?? 1e-8);
    return {id:item.id,category:item.category,prompt:item.prompt,response:entry.answer,correct:item.answer,isCorrect,explanation:item.explanation};
  });
  return {correct:review.filter(q => q.isCorrect).length,total:review.length,review};
}
