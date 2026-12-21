import type { Data } from "./types.ts";
import type { ActiveMockExam, MockExamView } from "./exam-types.ts";

/**
 * Cloud restore should never make a server-confirmed exam answer disappear
 * merely because the general workspace snapshot was a revision behind.
 *
 * The verification endpoint requires the saved exam's capability token
 * and current authenticated student. Never promote a browser-only answer
 * to verified without the independent exam server confirming it.
 */
export function reconcileVerifiedExam(
  workspace: Data,
  browserExam: ActiveMockExam | undefined,
  verified: Pick<MockExamView,"id"|"moduleIndex"|"module"|"result">,
): Data {
  const checkpoint = workspace.activeExam ?? browserExam;
  if (!checkpoint || checkpoint.id !== verified.id || verified.result) return workspace;
  const unchangedModule = (checkpoint.moduleIndex ?? 0) === verified.moduleIndex;
  return {
    ...workspace,
    activeExam: {
      ...checkpoint,
      moduleIndex: verified.moduleIndex,
      answers: {...(verified.module?.answers ?? {})},
      questionIndex: unchangedModule ? checkpoint.questionIndex : 0,
      flaggedQuestionIds: unchangedModule ? checkpoint.flaggedQuestionIds ?? [] : [],
    },
  };
}
