import {
  MATH_CATEGORIES,
  RW_CATEGORIES,
  type Data,
} from "./types.ts";
import { usableModelText } from "./ai-provider.ts";
import { completedMistakes } from "./completed-mistakes.ts";
import { diagnosticBreakdown, latestDiagnostic } from "./diagnostic.ts";
import { completedLearningSessions } from "./learning-evidence.ts";
import type { AgentPracticeProposal } from "./agent-practice.ts";
import { studyGoal, studyPreferences } from "./study.ts";
import type { StudyCommitment } from "./study-commitments.ts";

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
    if (!usableModelText(title)) throw Error("The AI returned an invalid study task.");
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

import { analyzeSkillMastery } from "./mastery.ts";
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
  const sessions = completedLearningSessions(data).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const recent = [
    ...sessions.filter((session) => session.source === "practice").slice(0, 25),
    ...sessions.filter((session) => session.source === "sat-exam").slice(0, 5),
  ];
  for (const session of recent)
    for (const [category, stat] of Object.entries(session.categoryStats))
      record(category, stat.correct, stat.total);
  const diagnostic = latestDiagnostic(data.practices);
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
    exactSkills: analyzeSkillMastery(sessions.flatMap(session=>session.review)).filter(s=>s.skill),
    latestDiagnostic: diagnostic ? {
      completedAt: diagnostic.date,
      correct: diagnostic.correct,
      total: diagnostic.total,
      sections: diagnosticBreakdown(diagnostic),
    } : null,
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
  // Use the same completion-only, timestamp-sorted feed as the learner's
  // Mistake Notebook. Never inspect active exam answers or promote an old
  // bookmark above a more recent submitted mistake.
  const reviewed = completedMistakes(data).filter(item=>
    !category || item.review.category===category);
  const unique = new Map<string,typeof reviewed[number]>();
  for (const item of reviewed) {
    if(!unique.has(item.review.id)) unique.set(item.review.id,item);
    if(unique.size>=limit)break;
  }
  return {
    totalReviewedWrongAnswers: reviewed.filter(item=>!item.review.isCorrect).length,
    reviewed: [...unique.values()].map(({review:q,session})=>({
      id: q.id.slice(0,120),
      category: q.category.slice(0,100),
      source: session.source,
      isCorrect: q.isCorrect,
      guessed: Boolean(q.guessed),
      assisted: Boolean(q.assisted),
      reviewRequested: Boolean(q.reviewRequested),
      completedAt: session.date,
      question: q.prompt.slice(0,350),
      explanation: q.explanation.slice(0,650),
      selectedAnswer: q.answerType==="numeric"
        ? (q.numericResponse??"").slice(0,40)
        : q.selected<0?"unanswered":(q.options[q.selected]??"").slice(0,150),
      selfReportedCause: data.mistakeReasons?.[q.id]??"unknown",
    })),
    note: "Newest submitted Practice Lab and completed SAT practice exams only; ungraded exam answers are excluded. Mistake causes are learner-reported, not inferred.",
  };
}

export function agentOpenTasks(data: Data) {
  const preferences = studyPreferences(data);
  return {
    dailyGoalMinutes: studyGoal(data),
    weeklyAvailabilityMinutes: preferences.weekdayMinutes,
    availabilitySaved: Boolean(data.studyPreferences),
    targetDate: preferences.targetDate ?? null,
    availabilityNote: "Weekly availability is Sunday through Saturday in the learner's local calendar. Confirm their timezone before time-specific scheduling. Zero means no additional study that day.",
    openTaskCount: data.tasks.filter(task => !task.done).length,
    tasks: data.tasks.filter(task => !task.done).slice(0, 20)
      .map(task => ({
        title: task.title.slice(0, 120),
        category: task.category.slice(0, 90),
        scheduledFor: task.scheduledFor ?? null,
        estimatedMinutes: task.estimatedMinutes ?? null,
        source: task.generatedPlan?.kind === "assignment" ? "classroom-assignment" : "personal-study",
        ...(task.generatedPlan?.kind === "assignment" ? {
          roomId: task.generatedPlan.roomId,
          assignmentId: task.generatedPlan.assignmentId,
        } : {}),
      })),
  };
}

/** Bounded, explicit metadata whitelist for authorized classroom context. */
export function agentClassroomCommitments(items: readonly StudyCommitment[], asOf: string) {
  const now = Date.parse(asOf);
  if (!Number.isFinite(now)) throw Error("Classroom schedule time is unavailable.");
  const through = now + 21 * 86_400_000;
  const upcoming = items.filter(item => {
    if (!item.startsAt) return item.source === "assignment" && item.status === "open";
    const start = Date.parse(item.startsAt);
    if (!Number.isFinite(start) || start > through) return false;
    if (item.source === "assignment") return start >= now;
    return start >= now || Boolean(item.endsAt && Date.parse(item.endsAt) > now);
  }).sort((a, b) => (a.startsAt ?? "9999").localeCompare(b.startsAt ?? "9999") || a.id.localeCompare(b.id));
  return {
    available: true as const,
    asOf: new Date(now).toISOString(),
    horizonDays: 21,
    totalUpcoming: upcoming.length,
    truncated: upcoming.length > 12,
    commitments: upcoming.slice(0, 12).map(item => ({
      id: item.id, roomId: item.roomId, roomName: item.roomName.slice(0, 80), title: item.title.slice(0, 120),
      source: item.source, kind: item.kind, startsAt: item.startsAt, endsAt: item.endsAt,
      durationMinutes: item.durationMinutes, status: item.status,
    })),
    note: "Only approved student classrooms and this learner's submission status are included. Deadlines and session times are absolute timestamps. No questions, answers, materials, messages, grades, or other students' data are included. Nothing has been scheduled or submitted. Open the Study Calendar for the full list if truncated.",
  };
}

/**
 * Tool data may exceed the model's context budget. Never slice raw JSON:
 * that would produce a malformed tool message and break the next model turn.
 * Keep a valid, explicitly marked JSON envelope even with many escapes.
 */
export function serializeAgentToolValue(value: unknown, maxLength = 9000): string {
  const source = JSON.stringify(value ?? null) ?? "null";
  if (source.length <= maxLength) return source;
  const budget = Number.isFinite(maxLength)
    ? Math.max(256, Math.min(9000, Math.floor(maxLength)))
    : 9000;
  let previewCharacters = Math.min(source.length, budget - 200);
  while (previewCharacters >= 0) {
    const envelope = JSON.stringify({
      truncated: true,
      originalCharacters: source.length,
      note: "Tool evidence was too large. The preview is a string, not complete JSON; request a narrower skill or result limit for details.",
      preview: source.slice(0, previewCharacters),
    });
    if (envelope.length <= budget) return envelope;
    previewCharacters = Math.floor(previewCharacters * 0.7);
    if (previewCharacters < 1) previewCharacters = previewCharacters === 0 ? -1 : 0;
  }
  throw Error("Unable to prepare bounded AI evidence.");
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
  let calls = 0;
  const usedToolCallIds = new Set<string>();
  for (let iteration = 0; iteration < 3; iteration++) {
    const response = await model(messages, iteration === 0 ? "required" :
      iteration === 2 ? "none" : "auto");
    if (response.tool_calls !== undefined && !Array.isArray(response.tool_calls))
      throw Error("The AI returned malformed tool calls.");
    const toolCalls = response.tool_calls ?? [];
    if (toolCalls.length > 0) {
      if (iteration === 2 || toolCalls.length > 4 || calls + toolCalls.length > 8)
        throw Error("Agent tool limit exceeded.");
      const inThisRound = new Set<string>();
      const validCalls = toolCalls.map(call => {
        if (!call || call.type !== "function" ||
            typeof call.id !== "string" ||
            !/^[a-zA-Z0-9_-]{1,128}$/.test(call.id) ||
            !call.function ||
            typeof call.function.name !== "string" ||
            !/^[a-z][a-z0-9_]{1,70}$/.test(call.function.name) ||
            typeof call.function.arguments !== "string")
          throw Error("The AI returned an invalid tool request.");
        if (usedToolCallIds.has(call.id) || inThisRound.has(call.id))
          throw Error("The AI returned a duplicate tool call ID.");
        inThisRound.add(call.id);
        let args: unknown;
        try { args = JSON.parse(call.function.arguments); }
        catch { throw Error("The AI returned malformed tool arguments."); }
        const parsed = object(args);
        if (!parsed) throw Error("The AI returned invalid tool arguments.");
        return { ...call, parsed };
      });
      for (const call of validCalls) usedToolCallIds.add(call.id);
      messages.push({
        role: "assistant", content: response.content ?? null,
        tool_calls: toolCalls,
      });
      for (const call of validCalls) {
        const result = await execute(call.function.name, call.parsed);
        calls++;
        if (result.proposedTasks) proposedTasks = result.proposedTasks;
        if (result.proposedPractice !== undefined) proposedPractice = result.proposedPractice;
        steps.push({
          tool: call.function.name,
          summary: result.summary.slice(0, 150),
        });
        messages.push({
          role: "tool", tool_call_id: call.id,
          content: serializeAgentToolValue(result.value),
        });
      }
      continue;
    }
    const answer = response.content?.trim();
    if (!usableModelText(answer) || steps.length === 0)
      throw Error("The AI agent did not finish a valid tool-backed run.");
    return {
      message: answer.slice(0, 4000),
      steps,
      proposedTasks,
      proposedPractice,
    };
  }
  throw Error("The AI agent ran out of steps. Try a smaller goal.");
}
