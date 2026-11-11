import {
  MATH_CATEGORIES,
  RW_CATEGORIES,
  type Data,
  type ReviewItem,
} from "./types.ts";
import type { AgentPracticeProposal } from "./agent-practice.ts";
import type { ExtraDrillProposal } from "./extra-exam-practice.ts";

export const AGENT_CATEGORIES = [
  ...RW_CATEGORIES, ...MATH_CATEGORIES, "General",
] as const;

export type AgentTurn = { role: "user" | "assistant"; content: string };
export interface AgentInput {
  goal: string;
  history: AgentTurn[];
}
export interface AgentTaskProposal {
  title: string;
  category: (typeof AGENT_CATEGORIES)[number];
  estimatedMinutes: number;
  scheduledFor?: string;
}
export interface AgentStep {
  tool: string;
  summary: string;
}
export interface AgentReply {
  message: string;
  steps: AgentStep[];
  proposedTasks: AgentTaskProposal[];
  proposedPractice: AgentPracticeProposal | null;
  proposedExtraDrill: ExtraDrillProposal | null;
}
export interface AgentToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}
export type AgentModelMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: AgentToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };
export type AgentModelResponse = {
  content: string | null;
  tool_calls?: AgentToolCall[];
};
export type AgentToolResult = {
  summary: string;
  value: unknown;
  proposedTasks?: AgentTaskProposal[];
  proposedPractice?: AgentPracticeProposal | null;
  proposedExtraDrill?: ExtraDrillProposal | null;
};
export type AgentModelCall = (
  messages: AgentModelMessage[],
  toolChoice: "required" | "auto" | "none",
) => Promise<AgentModelResponse>;
export type AgentToolExecutor = (
  toolName: string, args: Record<string, unknown>,
) => Promise<AgentToolResult>;

function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

export function normalizeAgentInput(value: unknown): AgentInput {
  const source = object(value);
  if (!source || typeof source.goal !== "string")
    throw Error("Enter a study goal for the AI agent.");
  const goal = source.goal.trim();
  if (goal.length < 3 || goal.length > 1200)
    throw Error("Study goals must contain 3–1,200 characters.");
  const raw = source.history ?? [];
  if (!Array.isArray(raw) || raw.length > 8)
    throw Error("Start a new agent run or shorten the conversation.");
  let length = goal.length;
  const history: AgentTurn[] = raw.map(item => {
    const turn = object(item);
    if (!turn || (turn.role !== "user" && turn.role !== "assistant") ||
        typeof turn.content !== "string" || !turn.content.trim() ||
        turn.content.length > 1200)
      throw Error("Invalid agent conversation history.");
    length += turn.content.length;
    return { role: turn.role, content: turn.content.trim() };
  });
  if (length > 5000) throw Error("The agent conversation is too long.");
  return { goal, history };
}

/** Validate an action proposal independently of the language model. */
export function validateAgentTasks(
  input: unknown,
  today = new Date().toISOString().slice(0, 10),
): AgentTaskProposal[] {
  const value = object(input);
  if (!value || !Array.isArray(value.tasks) ||
      value.tasks.length < 1 || value.tasks.length > 5)
    throw Error("A study plan needs between one and five tasks.");
  const start = Date.parse(today + "T12:00:00Z");
  if (!Number.isFinite(start)) throw Error("Invalid schedule date.");
  const keys = new Set<string>();
  return value.tasks.map((raw): AgentTaskProposal => {
    const item = object(raw);
    if (!item || typeof item.title !== "string" ||
        typeof item.category !== "string")
      throw Error("A proposed study task is invalid.");
    const title = item.title.trim();
    if (title.length < 8 || title.length > 120 || /[\u0000-\u001F\u007F]/.test(title))
      throw Error("Study task titles must be 8–120 characters on one line.");
    if (!AGENT_CATEGORIES.some(category => category === item.category))
      throw Error("A proposed study task has an unknown skill.");
    if (!Number.isInteger(item.estimatedMinutes) ||
        Number(item.estimatedMinutes) < 5 || Number(item.estimatedMinutes) > 75)
      throw Error("Study tasks must take 5–75 minutes.");
    let scheduledFor: string | undefined;
    if (item.scheduledFor !== undefined && item.scheduledFor !== null &&
        item.scheduledFor !== "") {
      if (typeof item.scheduledFor !== "string" ||
          !/^\d{4}-\d{2}-\d{2}$/.test(item.scheduledFor))
        throw Error("A study task needs a valid YYYY-MM-DD date.");
      const date = Date.parse(item.scheduledFor + "T12:00:00Z");
      if (!Number.isFinite(date) ||
          new Date(date).toISOString().slice(0, 10) !== item.scheduledFor ||
          date < start || date > start + 21 * 86_400_000)
        throw Error("Schedule tasks within the next 21 days.");
      scheduledFor = item.scheduledFor;
    }
    const key = (title + "|" + (scheduledFor ?? "")).toLowerCase();
    if (keys.has(key)) throw Error("The study plan has duplicate tasks.");
    keys.add(key);
    return {
      title,
      category: item.category as AgentTaskProposal["category"],
      estimatedMinutes: Number(item.estimatedMinutes),
      ...(scheduledFor ? { scheduledFor } : {}),
    };
  });
}

export function agentProgressSnapshot(data: Data) {
  const latest = [...data.tests]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5).map(test => ({
      date: test.date, rw: test.rw, math: test.math,
      total: test.rw + test.math,
      rwMistakesByCategory: test.mistakes,
    }));
  const stats = new Map<string, { correct: number; total: number }>();
  function record(category: string, correct: number, total: number) {
    if (!AGENT_CATEGORIES.some(value => value === category) ||
        !Number.isFinite(correct) || !Number.isFinite(total) ||
        total <= 0 || correct < 0 || correct > total) return;
    const existing = stats.get(category) ?? { correct: 0, total: 0 };
    existing.correct += correct;
    existing.total += total;
    stats.set(category, existing);
  }
  for (const practice of data.practices.slice(-25)) {
    if (practice.categoryStats && typeof practice.categoryStats === "object") {
      for (const [category, stat] of Object.entries(practice.categoryStats))
        if (stat) record(category, stat.correct, stat.total);
    } else record(practice.category, practice.correct, practice.total);
  }
  for (const exam of (data.mockExams ?? []).slice(0, 5))
    for (const module of exam.modules)
      for (const review of module.review)
        record(review.category, review.isCorrect ? 1 : 0, 1);
  const skills = [...stats.entries()].map(([category, stat]) => ({
    category, ...stat, accuracy: Math.round(100 * stat.correct / stat.total),
  })).sort((a, b) => a.accuracy - b.accuracy || b.total - a.total);
  return {
    targetScore: data.target,
    recentLoggedTests: latest,
    completedPracticeSessions: data.practices.length,
    completedMockExams: data.mockExams?.length ?? 0,
    openTasks: data.tasks.filter(task => !task.done).length,
    skillAccuracy: skills,
    note: "These are observed practice results, not official SAT score predictions.",
  };
}

/** Review only graded questions the learner can already view. */
export function agentMistakeReviews(data: Data, args: Record<string, unknown>) {
  const category = typeof args.category === "string" &&
      AGENT_CATEGORIES.some(skill => skill === args.category)
    ? args.category : undefined;
  const limit = Number.isInteger(args.limit)
    ? Math.max(1, Math.min(6, Number(args.limit))) : 4;
  const reviews: ReviewItem[] = [];
  for (const practice of data.practices.slice(-25))
    for (const q of practice.review ?? []) if (!q.isCorrect) reviews.push(q);
  for (const exam of (data.mockExams ?? []).slice(0, 8))
    for (const module of exam.modules)
      for (const q of module.review) if (!q.isCorrect) reviews.push(q);
  for (const bookmark of data.bookmarks ?? [])
    if (!bookmark.question.isCorrect) reviews.push(bookmark.question);
  const unique = new Map<string, ReviewItem>();
  for (const q of reviews.reverse()) {
    if (category && q.category !== category) continue;
    if (!unique.has(q.id)) unique.set(q.id, q);
    if (unique.size >= limit) break;
  }
  return {
    totalReviewedWrongAnswers: reviews.filter(q => !category || q.category === category).length,
    reviewed: [...unique.values()].map(q => ({
      id: q.id.slice(0, 120),
      category: q.category.slice(0, 100),
      question: q.prompt.slice(0, 350),
      explanation: q.explanation.slice(0, 650),
      selectedAnswer: q.answerType === "numeric"
        ? (q.numericResponse ?? "").slice(0, 40)
        : q.selected < 0 ? "unanswered" : (q.options[q.selected] ?? "").slice(0, 150),
      selfReportedCause: data.mistakeReasons?.[q.id] ?? "unknown",
    })),
    note: "Only submitted/reviewed questions are included. A mistake cause is not inferred from correctness.",
  };
}

export function agentOpenTasks(data: Data) {
  return {
    dailyGoalMinutes: data.studyGoalMinutes ?? 30,
    openTaskCount: data.tasks.filter(task => !task.done).length,
    tasks: data.tasks.filter(task => !task.done).slice(0, 20)
      .map(task => ({
        title: task.title.slice(0, 120),
        category: task.category.slice(0, 90),
        scheduledFor: task.scheduledFor ?? null,
        estimatedMinutes: task.estimatedMinutes ?? null,
      })),
  };
}

/**
 * The model must use real user-scoped tools. It cannot call arbitrary names,
 * forge system turns, persist changes, or run an unbounded reasoning loop.
 */
export async function runStudyAgent(
  input: AgentInput,
  systemInstruction: string,
  model: AgentModelCall,
  execute: AgentToolExecutor,
): Promise<AgentReply> {
  const messages: AgentModelMessage[] = [
    { role: "system", content: systemInstruction },
    ...input.history,
    { role: "user", content: input.goal },
  ];
  const steps: AgentStep[] = [];
  let proposedTasks: AgentTaskProposal[] = [];
  let proposedPractice: AgentPracticeProposal | null = null;
  let proposedExtraDrill: ExtraDrillProposal | null = null;
  let calls = 0;
  for (let iteration = 0; iteration < 3; iteration++) {
    const response = await model(messages, iteration === 0 ? "required" :
      iteration === 2 ? "none" : "auto");
    const toolCalls = response.tool_calls ?? [];
    if (toolCalls.length > 0) {
      if (iteration === 2 || toolCalls.length > 4 || calls + toolCalls.length > 8)
        throw Error("Agent tool limit exceeded.");
      const validCalls = toolCalls.map(call => {
        if (call.type !== "function" ||
            !/^[a-zA-Z0-9_-]{1,128}$/.test(call.id) ||
            !/^[a-z][a-z0-9_]{1,70}$/.test(call.function.name))
          throw Error("The AI returned an invalid tool request.");
        let args: unknown;
        try { args = JSON.parse(call.function.arguments); }
        catch { throw Error("The AI returned malformed tool arguments."); }
        const parsed = object(args);
        if (!parsed) throw Error("The AI returned invalid tool arguments.");
        return { ...call, parsed };
      });
      messages.push({
        role: "assistant", content: response.content ?? null,
        tool_calls: toolCalls,
      });
      for (const call of validCalls) {
        const result = await execute(call.function.name, call.parsed);
        calls++;
        if (result.proposedTasks) proposedTasks = result.proposedTasks;
        if (result.proposedPractice !== undefined) proposedPractice = result.proposedPractice;
        if (result.proposedExtraDrill !== undefined) proposedExtraDrill = result.proposedExtraDrill;
        steps.push({
          tool: call.function.name,
          summary: result.summary.slice(0, 150),
        });
        const json = JSON.stringify(result.value);
        messages.push({
          role: "tool", tool_call_id: call.id,
          content: json.length > 9000 ? json.slice(0, 9000) : json,
        });
      }
      continue;
    }
    const answer = response.content?.trim();
    if (!answer || steps.length === 0)
      throw Error("The AI agent did not finish a valid tool-backed run.");
    return {
      message: answer.slice(0, 4000),
      steps,
      proposedTasks,
      proposedPractice,
      proposedExtraDrill,
    };
  }
  throw Error("The AI agent ran out of steps. Try a smaller goal.");
}
