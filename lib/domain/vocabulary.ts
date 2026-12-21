import { academicWords } from "../content/academic-words.ts";
import { isDateKey, localDateKey } from "./study.ts";

export type ReviewRating = "again" | "hard" | "good" | "easy";

export type VocabularyCard = {
  id: string;
  term: string;
  definition: string;
  example: string;
  deck?: string;
  source: "starter" | "custom";
  createdAt: string;
  dueOn: string;
  level: number;
  reviews: number;
  successfulReviews: number;
  lastReviewedAt?: string;
};

export const MAX_VOCABULARY_CARDS = 500;
export const MAX_VOCABULARY_BYTES = 320 * 1024;

const STARTER_WORDS = [
  ["ambivalent", "Having mixed or conflicting feelings about something.", "She felt ambivalent about leaving her hometown."],
  ["bolster", "To support or strengthen an argument, confidence, or action.", "The new evidence helped bolster the scientist's claim."],
  ["candid", "Truthful and direct, even when the truth is uncomfortable.", "The reviewer offered a candid assessment of the novel."],
  ["concede", "To admit that a point is true, often reluctantly.", "The researcher conceded that the sample was too small."],
  ["corroborate", "To confirm a statement with additional evidence.", "The second document helped corroborate the timeline."],
  ["disparity", "A noticeable difference or inequality.", "The report examined the disparity between the two outcomes."],
  ["elicit", "To draw out a response, idea, or reaction.", "The question was designed to elicit thoughtful answers."],
  ["empirical", "Based on observation or experimental evidence.", "The theory gained support from empirical results."],
  ["equivocal", "Open to more than one interpretation; unclear.", "The witness gave an equivocal response."],
  ["exacerbate", "To make a difficult situation worse.", "A lack of planning could exacerbate the problem."],
  ["feasible", "Possible and practical to carry out.", "The team proposed a feasible solution."],
  ["implicit", "Suggested without being stated directly.", "The writer's criticism was implicit in her description."],
  ["inadvertent", "Unintentional or accidental.", "The omission was an inadvertent editing mistake."],
  ["mitigate", "To reduce the severity of something.", "New safeguards may mitigate the risk."],
  ["nuance", "A subtle difference in meaning, tone, or feeling.", "The translation captured the nuance of the original."],
  ["pragmatic", "Focused on practical results.", "The committee took a pragmatic approach."],
  ["provisional", "Temporary or subject to change.", "The school published a provisional timetable."],
  ["refute", "To demonstrate that a claim is false.", "The measurements helped refute the earlier theory."],
  ["scrutinize", "To examine something very carefully.", "The editor will scrutinize each citation."],
  ["substantiate", "To support a claim with evidence.", "The author used data to substantiate the conclusion."],
  ["attenuate", "To reduce the strength or effect of something.", "A belt of trees attenuated the sound of highway traffic."],
  ["augment", "To make something larger or greater by adding to it.", "The researchers augmented the survey with interviews."],
  ["capricious", "Changing suddenly and unpredictably.", "The island's capricious winds made sailing difficult."],
  ["coherent", "Organized and consistent enough to be understood as a whole.", "The revised essay presented a coherent argument."],
  ["conflate", "To treat two distinct things as though they were the same.", "The article conflates a rise in sales with a rise in profits."],
  ["contentious", "Likely to cause disagreement or debate.", "The proposal to move the market remained contentious."],
  ["delineate", "To describe or mark the limits of something precisely.", "The report delineates the areas most exposed to flooding."],
  ["discern", "To recognize or distinguish something that is difficult to notice.", "From the faint marks, the conservator could discern an earlier design."],
  ["disseminate", "To spread information widely.", "The museum used short videos to disseminate its research."],
  ["divergent", "Moving apart or becoming increasingly different.", "The two models produced divergent forecasts after the first year."],
  ["elucidate", "To make a complicated idea clearer.", "The diagram helped elucidate how the mechanism worked."],
  ["engender", "To cause a feeling, condition, or situation to develop.", "The changes engendered trust between the two teams."],
  ["facilitate", "To make an action or process easier.", "The new bridge facilitated trade between the towns."],
  ["incongruous", "Out of place among surrounding things or circumstances.", "The bright modern chair looked incongruous in the restored hall."],
  ["pervasive", "Present or noticeable throughout an area or group.", "A pervasive sense of uncertainty shaped the characters' decisions."],
  ["plausible", "Seeming reasonable or likely to be true.", "The authors offered a plausible explanation for the unexpected result."],
  ["reconcile", "To find a way for two different ideas or accounts to agree.", "The historian tried to reconcile two conflicting accounts of the event."],
  ["salient", "Especially noticeable or relevant.", "The summary highlighted the most salient finding."],
  ["tentative", "Open to revision because certainty or agreement is limited.", "The researchers drew a tentative conclusion from the early data."],
  ["undermine", "To weaken something gradually or indirectly.", "The missing records undermined confidence in the estimate."],
  ...academicWords,
] as const;

export function lookupStudyWord(term:string){
  return STARTER_WORDS.find(([word])=>word===term.toLowerCase());
}

export function todayVocabularyKey(now = new Date()): string {
  return localDateKey(now);
}

export function addVocabularyDays(day: string, days: number): string {
  if (!isDateKey(day) || !Number.isInteger(days) || days < 0 || days > 3650)
    throw new Error("Invalid vocabulary review date.");
  const [y, m, d] = day.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + days));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-${String(next.getUTCDate()).padStart(2, "0")}`;
}

function requireText(value: string, max: number, label: string): string {
  const text = value.trim();
  if (!text || text.length > max)
    throw new Error(`${label} must contain 1–${max} characters.`);
  return text;
}

export function createVocabularyCard(
  term: string,
  definition: string,
  example: string,
  id: string,
  day = todayVocabularyKey(),
  source: VocabularyCard["source"] = "custom",
  deck?: string,
): VocabularyCard {
  if (!isDateKey(day)) throw new Error("Invalid review date.");
  const cleanId = requireText(id, 100, "Card ID");
  return {
    id: cleanId,
    term: requireText(term, 70, "Word"),
    definition: requireText(definition, 350, "Definition"),
    example: example.trim().slice(0, 300),
    ...(deck?.trim()?{deck:requireText(deck,50,"Deck")}:{}),
    source,
    createdAt: day,
    dueOn: day,
    level: 0,
    reviews: 0,
    successfulReviews: 0,
  };
}

function wordKey(term:string){
  return term.normalize("NFKC").trim().replace(/\s+/g," ").toLocaleLowerCase("en-US");
}

export function addVocabularyCard(existing:readonly VocabularyCard[],card:VocabularyCard) {
  if(existing.some(old=>old.id===card.id||wordKey(old.term)===wordKey(card.term)))
    throw new Error("This word is already in your collection.");
  const next=[...existing,card];
  validateVocabularySize(next);
  return next;
}

export function addStarterVocabulary(
  existing: readonly VocabularyCard[],
  day = todayVocabularyKey(),
  blocked?: ReadonlySet<string>,
): VocabularyCard[] {
  const words = new Set(existing.map(card=>wordKey(card.term)));
  const ids = new Set(existing.map((card) => card.id));
  if (existing.length > MAX_VOCABULARY_CARDS)
    throw new Error("Your vocabulary collection has reached its limit.");
  const additions = STARTER_WORDS.filter(([term]) => !ids.has(`starter-${term}`) && !words.has(wordKey(term)) && !blocked?.has("vocabulary:"+term.toLowerCase()))
    .slice(0, MAX_VOCABULARY_CARDS - existing.length)
    .map(([term, definition, example]) =>
      createVocabularyCard(term, definition, example, `starter-${term}`, day, "starter"),
    );
  return [...existing, ...additions];
}

export function reviewVocabularyCard(
  card: VocabularyCard,
  rating: ReviewRating,
  day = todayVocabularyKey(),
): VocabularyCard {
  if (!["again", "hard", "good", "easy"].includes(rating))
    throw new Error("Invalid review response.");
  if (!isDateKey(day)) throw new Error("Invalid review date.");
  const level = rating === "again" ? 0 : Math.min(10, card.level + 1);
  const interval = rating === "again" ? 0
    : rating === "hard" ? Math.max(1, Math.round(Math.pow(1.6, card.level)))
    : rating === "good" ? Math.max(1, Math.round(Math.pow(2.3, level - 1)))
    : Math.max(3, Math.round(Math.pow(2.7, level)));
  return {
    ...card,
    level,
    dueOn: addVocabularyDays(day, Math.min(3650, interval)),
    reviews: Math.min(100000, card.reviews + 1),
    successfulReviews: Math.min(100000, card.successfulReviews + (rating === "again" ? 0 : 1)),
    lastReviewedAt: day,
  };
}

export function dueVocabularyCards(cards: readonly VocabularyCard[], day = todayVocabularyKey()): VocabularyCard[] {
  return cards.filter((card) => card.dueOn <= day)
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn) || a.term.localeCompare(b.term));
}

function normalizeCard(value: unknown): VocabularyCard | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.id !== "string" || !raw.id.trim() || raw.id.length > 100 ||
      typeof raw.term !== "string" || !raw.term.trim() || raw.term.length > 70 ||
      typeof raw.definition !== "string" || !raw.definition.trim() || raw.definition.length > 350 ||
      typeof raw.example !== "string" || raw.example.length > 300 ||
      (raw.source !== "starter" && raw.source !== "custom") ||
      !isDateKey(raw.createdAt) || !isDateKey(raw.dueOn) ||
      !Number.isInteger(raw.level) || Number(raw.level) < 0 || Number(raw.level) > 10 ||
      !Number.isInteger(raw.reviews) || Number(raw.reviews) < 0 || Number(raw.reviews) > 100000 ||
      !Number.isInteger(raw.successfulReviews) || Number(raw.successfulReviews) < 0 ||
      Number(raw.successfulReviews) > Number(raw.reviews) ||
      (raw.lastReviewedAt !== undefined && !isDateKey(raw.lastReviewedAt)))
    return null;
  return {
    id: raw.id.trim(), term: raw.term.trim(), definition: raw.definition.trim(),
    example: raw.example.trim(), source: raw.source, createdAt: raw.createdAt,
    ...(typeof raw.deck==="string" && raw.deck.trim() && raw.deck.length<=50 ? {deck:raw.deck.trim()} : {}),
    dueOn: raw.dueOn, level: Number(raw.level), reviews: Number(raw.reviews),
    successfulReviews: Number(raw.successfulReviews),
    ...(raw.lastReviewedAt ? { lastReviewedAt: raw.lastReviewedAt } : {}),
  };
}

export function validateVocabularySize(vocabulary:readonly VocabularyCard[]) {
  if (vocabulary.length > MAX_VOCABULARY_CARDS)
    throw new Error("Your collection has reached its 500-card limit.");
  if (new TextEncoder().encode(JSON.stringify(vocabulary)).byteLength > MAX_VOCABULARY_BYTES)
    throw new Error("Vocabulary backup exceeds the 320 KiB limit.");
}

export function normalizeVocabularyData(input: Record<string, unknown>): { vocabulary?: VocabularyCard[] } {
  if (!Array.isArray(input.vocabulary)) return {};
  if (input.vocabulary.length > MAX_VOCABULARY_CARDS)
    throw new Error("Vocabulary backup exceeds the 500-card limit.");
  const seen = new Set<string>();
  const vocabulary = input.vocabulary.flatMap((value): VocabularyCard[] => {
    const card = normalizeCard(value);
    if (!card || seen.has(card.id)) return [];
    seen.add(card.id);
    return [card];
  });
  validateVocabularySize(vocabulary);
  return { vocabulary };
}
