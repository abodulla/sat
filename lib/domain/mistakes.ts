/** Learner-selected reflection, never an AI claim about what caused an answer. */
export const MISTAKE_REASONS = ["unknown","concept","evidence","calculation","timing","careless"] as const;
export type MistakeReason = (typeof MISTAKE_REASONS)[number];
export function normalizeMistakeReasons(input: Record<string, unknown>): {
 mistakeReasons?: Record<string,MistakeReason>
} {
 const source=input.mistakeReasons;
 if (!source || typeof source !== "object" || Array.isArray(source)) return {};
 const safe:Record<string,MistakeReason>={};
 for (const [key,value] of Object.entries(source).slice(0,500)) {
   if (!["__proto__","constructor","prototype"].includes(key) && /^[\w-]{1,120}$/.test(key) &&
       typeof value === "string" &&
       (MISTAKE_REASONS as readonly string[]).includes(value))
       safe[key]=value as MistakeReason;
 }
 return {mistakeReasons:safe};
}
