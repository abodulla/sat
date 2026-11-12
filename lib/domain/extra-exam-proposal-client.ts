import { EXTRA_SECTIONS,type ExtraExam,type ExtraSection } from "./extra-exam-metadata.ts";

/** Browser-only shape checking for a server-verified drill recommendation.
 * Actual question availability and proposed action authorization are validated
 * server-side against the private bank. Do not import grading data into UI.
 */
export type PublicExtraDrillProposal={
  exam:ExtraExam;
  section:ExtraSection;
  available:number;
  rationale:string;
};
export function parsePublicExtraDrillProposal(value:unknown):PublicExtraDrillProposal {
  if(!value||typeof value!=="object"||Array.isArray(value))
    throw Error("Invalid exam drill recommendation.");
  const input=value as Record<string,unknown>;
  const exam=input.exam;
  if(exam!=="est-i"&&exam!=="act")
    throw Error("Choose EST I or ACT.");
  const section=input.section;
  if(typeof section!=="string"||!EXTRA_SECTIONS[exam].includes(section as ExtraSection))
    throw Error("Choose a section from that exam.");
  if(!Number.isInteger(input.available)||(input.available as number)<1||
    (input.available as number)>1000)
    throw Error("Invalid available question count.");
  if(typeof input.rationale!=="string"||!input.rationale.trim()||
    input.rationale.length>240)
    throw Error("Invalid exam study recommendation.");
  return {
    exam,section:section as ExtraSection,
    available:input.available as number,
    rationale:input.rationale,
  };
}
