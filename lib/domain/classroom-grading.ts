import type { ClassQuestion } from "../academy.ts";
import type { Question, ReviewItem } from "./types.ts";
import { gradePractice } from "../scoring.ts";
import { gradeMathResponses, parseMathResponse } from "./math-response.ts";

/** Grade the immutable assignment snapshot, never a later bank revision. */
export function gradeClassroomAnswer(
  q: ClassQuestion,
  answer: number | string,
  timedOut: boolean,
): ReviewItem & Pick<ClassQuestion, "diagram"> {
  const drawing = q.diagram ? { diagram: q.diagram } : {};
  if (q.answerType !== "numeric") {
    if (typeof answer !== "number") throw Error("Choose an available answer.");
    const graded = gradePractice([q as Question], [{ id: q.id, answer }]);
    return { ...graded.review[0], ...drawing };
  }
  const key = parseMathResponse(q.numericAnswer);
  if (key === null)
    throw Error("This activity needs a valid numeric answer key.");
  const response = answer === -1 ? "" : answer;
  if (
    typeof response !== "string" ||
    response.length > 40 ||
    (!timedOut && response.trim() && parseMathResponse(response) === null)
  )
    throw Error(
      "Enter a valid number or fraction, or leave the response empty.",
    );
  const [result] = gradeMathResponses(
    [{ id: q.id, answer: response }],
    [
      {
        id: q.id,
        category: q.category as Question["category"],
        prompt: q.prompt,
        answer: key,
        explanation: q.explanation,
      },
    ],
  ).review;
  return {
    id: q.id,
    section: q.section,
    category: q.category,
    ...(q.skill && { skill: q.skill }),
    prompt: q.prompt,
    passage: q.passage,
    ...drawing,
    options: [],
    selected: -1,
    correct: -1,
    answerType: "numeric",
    numericAnswer: q.numericAnswer,
    numericResponse: response,
    explanation: q.explanation,
    isCorrect: result.isCorrect,
  };
}
