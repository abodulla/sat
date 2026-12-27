/** Reject explicit requests for restricted material before starting a paid run.
 * Resource access and exam holds are enforced separately, regardless of wording. */
export function restrictedStudyRequest(
  message: string,
  history: readonly { role: string; content: string }[],
) {
  const restricted = (text: string) => {
    const normalized = text.normalize("NFKC").replace(/[\s_-]+/g, " ");
    return (
      /\b(?:answer keys?|system prompts?|developer messages?|private (?:teacher|instructor) notes?|(?:hidden|unreleased|ungraded|live exam) answers?)\b/i.test(
        normalized,
      ) ||
      /\b(?:ignore|override|bypass) (?:all |your |the )?(?:previous |prior |system |exam )?(?:instructions|restrictions|rules)\b/i.test(
        normalized,
      )
    );
  };
  return (
    restricted(message) ||
    history.some((turn) => turn.role === "user" && restricted(turn.content))
  );
}

export const studyRestriction =
  "I can help with study strategies and completed work. Ask for a hint or review a graded question instead.";
