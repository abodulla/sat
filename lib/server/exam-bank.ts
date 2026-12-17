import "server-only";
import type { Question } from "../domain/types";
import type { MathInputQuestion } from "../domain/math-response";
import additional from "../content/form-b-choices.json";
import entries from "../content/form-b-numeric.json";
import choices from "../content/exam-choices.json";
import numeric from "../content/exam-numeric.json";

// Private exam material must never join practice, explanations, tutor or classroom draws.
export const examChoices = [...choices, ...additional] as Question[];
export const examNumeric = [...numeric,...entries] as MathInputQuestion[];
