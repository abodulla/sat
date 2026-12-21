import "server-only";
import raw from "../content/sat-numeric.json";
import type { MathInputQuestion } from "../domain/math-response";
import { MATH_CATEGORIES } from "../domain/types";

export const activeMathResponseQuestions = raw as MathInputQuestion[];

export const mathResponseDrill = MATH_CATEGORIES.flatMap((domain) =>
  activeMathResponseQuestions
    .filter((question) => question.category === domain)
    .slice(0, 3),
);
