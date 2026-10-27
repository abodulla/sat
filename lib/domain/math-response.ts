import type { Category } from "./types.ts";

export interface MathInputQuestion {
  id: string;
  category: Category;
  prompt: string;
  answer: number;
  explanation: string;
  tolerance?: number;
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
