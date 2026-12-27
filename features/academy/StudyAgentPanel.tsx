"use client";

import { useCommittedCallback } from "@/lib/client/useCommittedCallback";
import { displayDate } from "@/lib/client/format";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Activity, ArrowUpRight, BrainCircuit, Check, ClipboardList, GraduationCap, RefreshCcw, Target,
  Send, ShieldCheck, Sparkles,
} from "lucide-react";
import type { Data } from "@/lib/core";
import { latestDiagnostic } from "@/lib/domain/diagnostic";
import {
  validateAgentTasks,
  type AgentReply,
  type AgentTaskProposal,
  type AgentTurn,
} from "@/lib/domain/study-agent";
import { Head } from "@/features/academy/shared";
import { InteractiveAgentLesson } from "@/features/academy/InteractiveAgentLesson";
import { AgentLessonFollowUp } from "@/features/academy/AgentLessonFollowUp";
import { AdaptiveLearningPathPanel } from "@/features/academy/AdaptiveLearningPathPanel";
import { validateAgentPracticeProposal, type AgentPracticeProposal } from "@/lib/domain/agent-practice";
import { StudyFeatureAccess, useStudyPlanAccess } from "./StudyFeatureAccess";
import type { Mode } from "@/features/studio/model";

interface Props {
  accountId: string | null;
  data: Data;
  initialMistake?: {questionId: string; version: number} | null;
  mode: Mode;
  cloudConflict: string | null;
  onChange: (update: (data: Data) => Data) => void;
  onToast: (message: string, error?: boolean) => void;
  onOpenPlans: () => void;
  onFocus: (category: string, count?: number, freshOnly?: boolean, filters?:{section:"math"|"rw"; difficulty:"all";skill?:string}) => void;
}

type AgentStatus = {
  signedIn: boolean;
  modelConnected: boolean;
  configuredCloud: boolean;
  requiresApprovalForChanges: boolean;
};

const SUGGESTIONS = [
  {
    icon: Target,
    label: "Explain my weekly recap",
    goal: "Use get_progress_snapshot to explain my weekly recap. Compare equivalent periods using counts and matching skills only. If the recap is missing, say so. Give one practice suggestion without predicting scores.",
  },
  {
    icon: Target,
    label: "Explain my adaptive learning path",
    goal: "Use get_personalized_learning_path to explain my current prioritized multi-skill route from saved practice. Explain why the first skill is recommended, how the route changes as I practice, and what needs independent verification. Do not invent SAT scores or weaknesses.",
  },
  {
    icon: BrainCircuit,
    label: "Check results after my last AI lesson",
    goal: "Use get_recent_coaching_followup to compare my last completed AI teaching lesson with independently saved Practice Lab work after it. Keep the coaching score separate from learning evidence and recommend an appropriate next practice action.",
  },
  {
    icon: Activity,
    label: "Analyze my progress",
    goal: "Read my recorded SAT scores and practice performance. Tell me which tested skill I should prioritize next, based on real evidence.",
  },
  {
    icon: BrainCircuit,
    label: "Investigate my mistakes",
    goal: "Inspect my latest saved, graded mistakes. Identify recurring topics and help me investigate the possible reasoning mistakes without claiming you know my thought process.",
  },
  {
    icon: GraduationCap,
    label: "Verify my progress after mistakes",
    goal: "Use get_mastery_recovery and inspect_mistake_reflections to check which recorded skills are still rebuilding after mistakes, and recommend fresh distinct questions without declaring official mastery.",
  },
  {
    icon: ClipboardList,
    label: "Build my next study plan",
    goal: "Inspect my current progress and unfinished tasks, then draft three achievable study sessions with relevant skills and a reasonable duration. Ask for my approval before saving.",
  },
  {
    icon: GraduationCap,
    label: "Prepare fresh targeted practice",
    goal: "Inspect my verified mastery recovery and actual practice results, then call recommend_fresh_practice to prepare a real five-question session using recently unseen SAT Studio questions. I want to review the setup before starting.",
  },
];
const DIAGNOSTIC_SUGGESTION = {
  icon: Target,
  label: "Explain my SAT diagnostic",
  goal: "Use get_progress_snapshot to explain my latest submitted SAT diagnostic. Give the counts for each section, point out a domain worth practicing, and suggest one next step. Account for the small sample and keep this separate from any logged scaled score.",
};

function errorMessage(value: unknown): string {
  return value instanceof Error ? value.message :
    "The agent is unavailable right now.";
}

export function StudyAgentPanel({
  accountId, data, initialMistake, mode, cloudConflict, onChange, onToast, onFocus, onOpenPlans,
}: Props) {
  const { access, error: accessError, retry: retryAccess } = useStudyPlanAccess(accountId);
  const [status, setStatus] = useState<AgentStatus | null>(null);
  const [statusError, setStatusError] = useState("");
  const [statusCheck, setStatusCheck] = useState(0);
  const [history, setHistory] = useState<AgentTurn[]>([]);
  const [goal, setGoal] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<(AgentReply & { revision: string }) | null>(null);
  const [pending, setPending] = useState<AgentTaskProposal[] | null>(null);
  const [pendingPractice, setPendingPractice] = useState<AgentPracticeProposal | null>(null);
  const [teachingCategory, setTeachingCategory] = useState<string | null>(null);
  const [followupRefresh,setFollowupRefresh] = useState(0);
  const approvalLock = useRef(false);
  const [checking, setChecking] = useState(false);
  const stillCurrent = useCommittedCallback((proposal: typeof result, original: Data) =>
    result === proposal && !cloudConflict && data === original && mode === "cloud");
  const approval = useRef<AbortController | null>(null);
  useEffect(() => () => approval.current?.abort(), [accountId, initialMistake?.version]);
  const mistakeId = initialMistake?.questionId;
  useEffect(() => {
    if (!mistakeId || !/^[a-zA-Z0-9_-]{1,120}$/.test(mistakeId))
      return;
    setHistory([]);
    setPending(null);
    setPendingPractice(null);
    setTeachingCategory(null);
    setError("");
    setResult(null);
    setGoal(
      "Help me understand my mistake on completed question " +
      mistakeId +
      ". Explain the correct approach and use my reflection if I added one. " +
      "If the reason is unclear, ask me about my thinking. Suggest a different question to check my understanding.",
    );
  }, [mistakeId, initialMistake?.version]);


  useEffect(() => {
    setStatus(null);
    setStatusError("");
    let active = true;
    const controller = new AbortController();
    void fetch("/api/agent", {
      method: "GET", cache: "no-store",
      signal: controller.signal,
      headers: { "X-SAT-Request": "1", ...(accountId && { "X-SAT-Account": accountId }) },
    })
      .then(async response => {
        if (!response.ok) {
          const result = await response.json().catch(() => null);
          throw Error(result?.error || "AI agent status could not be verified.");
        }
        return await response.json() as AgentStatus;
      })
      .then(value => { if (active) setStatus(value); })
      .catch(e => { if (active) setStatusError(errorMessage(e)); });
    return () => { active = false; controller.abort(); };
  }, [accountId, mode, statusCheck]);

  const modelReady = mode === "cloud" && status?.signedIn === true && status.modelConnected === true;
  const connected = modelReady && Boolean(access?.features.agent);
  const canCoach = modelReady && Boolean(access?.features.coach);
  const reviewedMistakeCategory = initialMistake
    ? [
        ...data.practices.flatMap(p=>p.review??[]),
        ...(data.mockExams??[]).flatMap(e=>e.modules.flatMap(m=>m.review)),
      ].find(q=>q.id===initialMistake.questionId && !q.isCorrect)?.category
    : null;


  async function run(requestedGoal?: string) {
    const prompt = (requestedGoal ?? goal).trim();
    if (!accountId || !connected || busy || checking || prompt.length < 3 || prompt.length > 1200) return;
    setResult(null);
    setGoal(prompt);
    setBusy(true);
    setError("");
    setPending(null);
    setPendingPractice(null);
    setTeachingCategory(null);
    try {
      const response = await fetch("/api/agent", {
        method: "POST", cache: "no-store",
        headers: {
          "Content-Type": "application/json", "X-SAT-Request": "1", "X-SAT-Account": accountId,
        },
        body: JSON.stringify({ requestId:crypto.randomUUID(), goal: prompt, history: history.slice(-8) }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const data = payload as { error?: string };
        throw Error(data.error || "The AI agent could not finish this run.");
      }
      const output = payload as AgentReply & { revision: string };
      if (typeof output.message !== "string" ||
          !Array.isArray(output.steps) || !output.steps.length ||
          !Array.isArray(output.proposedTasks))
        throw Error("The model returned an invalid agent result.");
      const proposals = output.proposedTasks.length
        ? validateAgentTasks({ tasks: output.proposedTasks })
        : null;
      const practice = output.proposedPractice
        ? validateAgentPracticeProposal(output.proposedPractice)
        : null;
      setResult(output);
      setPending(proposals);
      setPendingPractice(practice);
      setHistory(previous => [
        ...previous.slice(-6),
        { role: "user", content: prompt },
        { role: "assistant", content: output.message.slice(0, 1200) },
      ]);
      setGoal("");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      window.dispatchEvent(new Event("sat:study-usage"));
      setBusy(false);
    }
  }

  async function review(apply: () => void) {
    if (!accountId || !result || approvalLock.current || busy || cloudConflict || mode !== "cloud") return;
    approvalLock.current = true;
    setChecking(true);
    setError("");
    const controller = new AbortController();
    approval.current = controller;
    try {
      const response = await fetch("/api/agent", {
        cache: "no-store",
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
        headers: { "X-SAT-Request": "1", "X-SAT-Account": accountId, "X-SAT-Proposal": result.revision },
      });
      const check = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok || !check.current || !stillCurrent(result, data)) {
        if (response.status === 409 || !stillCurrent(result, data)) {
          setPending(null);
          setPendingPractice(null);
          setResult(null);
        }
        throw Error(check.error || "Your work changed. Request a new proposal.");
      }
      apply();
    } catch (cause) {
      if (!controller.signal.aborted) setError(errorMessage(cause));
    } finally {
      approvalLock.current = false;
      setChecking(false);
    }
  }

  function approveTasks() {
    if (!pending?.length) return;
    void review(() => {
      const approved = validateAgentTasks({ tasks: pending });
      const now = new Date().toISOString();
      const tasks = approved.map(item => ({
        id: crypto.randomUUID(),
        title: item.title,
        category: item.category,
        estimatedMinutes: item.estimatedMinutes,
        ...(item.scheduledFor ? { scheduledFor: item.scheduledFor } : {}),
        done: false,
        createdAt: now,
      }));
      onChange(previous => {
        const existing = new Set(previous.tasks.map(item =>
          (item.title.trim().toLowerCase() + "|" + (item.scheduledFor ?? ""))));
        const newTasks = tasks.filter(item =>
          !existing.has(item.title.toLowerCase() + "|" + (item.scheduledFor ?? "")));
        return newTasks.length ? { ...previous, tasks: [...newTasks, ...previous.tasks] } : previous;
      });
      setPending(null);
      onToast("Approved tasks added to your study plan. Account save pending.");
    });
  }

  return (
    <>
      <Head
        title="AI Study Agent"
        description="Ask about a completed question, review your progress or draft a study plan."
      />
      <section className="card study-agent-panel">
        <div className="study-agent-status">
          <ShieldCheck size={19} aria-hidden="true" />
          <p className="muted">
            When you send a request, the AI provider receives relevant study details.
            Advice can be wrong. You approve tasks before they enter your planner.
          </p>
        </div>

        {mode !== "cloud" ? (
          <p className="notice" role="status">
            Sign in to use the AI agent with your saved progress.
          </p>
        ) : statusError ? (
          <div className="notice" role="alert">
            <p>{statusError}</p>
            <button type="button" className="btn secondary small" onClick={() => setStatusCheck(n => n + 1)}>
              Retry connection
            </button>
          </div>
        ) : !status ? (
          <p className="muted" role="status">Checking AI model connection…</p>
        ) : !status.signedIn ? (
          <p className="notice" role="status">
            Your session has expired. Sign in to run the study agent.
          </p>
        ) : !status.modelConnected ? (
          <p className="notice" role="status">
            AI coaching is unavailable. You can still review completed questions in Mistake-to-Mastery.
          </p>
        ) : (
          <p className="study-agent-ready" role="status">
            <Check size={15} aria-hidden="true" /> AI guidance cannot predict your official SAT score.
          </p>
        )}

        {mode === "cloud" && (error || statusError || status?.modelConnected === false || access?.features.agent === 0) &&
          <div className="study-agent-approval-actions">
            <button className="btn secondary small" type="button"
              onClick={() => onFocus(data.practices.at(-1)?.category ?? "all")}>
              Practice without AI
            </button>
            {status?.modelConnected === false && !statusError &&
              <button type="button" className="btn ghost small" onClick={() => setStatusCheck(n => n + 1)}>Retry connection</button>}
          </div>}
        {accessError && <div className="notice" role="alert">{accessError}{" "}
          <button type="button" className="btn ghost small" onClick={retryAccess}>Retry study access</button>
        </div>}
        {access && <StudyFeatureAccess feature="agent" usage={access.usage?.agent} limit={access.features.agent} onOpenPlans={onOpenPlans} />}

        {initialMistake && (
          <p className="study-agent-ready" role="status">
            <BrainCircuit size={15} /> Selected completed question: {initialMistake.questionId}.
            {connected && " Review your request below before sending it."}
          </p>
        )}
        {access?.features.agent === 0 ? null : <>
        {(connected || initialMistake || goal) && <form className="study-agent-form" onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void run();
        }}>
          <label className="field" htmlFor="study-agent-goal">
            <span>What would you like the agent to do?</span>
          </label>
          <textarea
            id="study-agent-goal"
            rows={3}
            maxLength={1200}
            minLength={3}
            value={goal}
            disabled={!connected || checking || busy}
            placeholder="Example: Use my weakest topics to draft a realistic plan for the next three study days."
            onChange={event => setGoal(event.target.value)}
          />
          <div className="study-agent-form-actions">
            <small className="muted">{goal.length}/1,200 characters</small>
            <div className="study-agent-form-buttons">
              {history.length > 0 && (
                <button className="btn ghost small" type="button" disabled={busy || checking}
                  onClick={() => {
                    setHistory([]); setResult(null); setPending(null); setPendingPractice(null); setError("");
                  }}>
                  <RefreshCcw size={15}/> New goal
                </button>
              )}
              <button className="btn primary" type="submit"
                disabled={!connected || checking || busy || goal.trim().length < 3}>
                <Send size={16}/>
                {busy ? "Analyzing your workspace…" : "Run AI agent"}
              </button>
            </div>
          </div>
        </form>}

        {checking && <p role="status">Checking your saved work and classroom deadlines…</p>}
        {error && <p className="notice" role="alert">{error}</p>}
        {busy && <p className="study-agent-loading" role="status">
          <Sparkles size={17} /> Reviewing your saved work…
        </p>}

        {result && <section className="study-agent-output" aria-label="AI agent result">
          <div className="study-agent-output-header">
            <h3><Sparkles size={19} /> What the agent found</h3>
          </div>
          <p className="study-agent-answer">{result.message}</p>
          <details className="study-agent-trace">
            <summary>How the agent answered ({result.steps.length})</summary>
            <ol>
              {result.steps.map((step, index) => (
                <li key={index}>
                  <strong>{step.summary}</strong>
                </li>
              ))}
            </ol>
          </details>
        </section>}


        {pendingPractice && <section className="study-agent-approval" aria-label="AI guided practice proposal">
          <h3><GraduationCap size={19}/> Practice proposal — review before starting</h3>
          <p className="muted">{pendingPractice.rationale}</p>
          <ul>
            <li>
              <strong>{pendingPractice.category}</strong>
              <span>{pendingPractice.section === "rw" ? "Reading & Writing" : "Math"} ·
                {pendingPractice.count} questions · {pendingPractice.freshAvailable} recently unseen questions available</span>
            </li>
          </ul>
          <p className="muted">
            Nothing has started or been graded. Practice checks availability when you begin.
            Repeated questions don’t count toward skill recovery.
          </p>
          <div className="study-agent-approval-actions">
            <button className="btn primary" type="button" disabled={busy || checking}
              onClick={() => void review(() => {
                const proposal = validateAgentPracticeProposal(pendingPractice);
                onFocus(proposal.category, proposal.count, true, {section:proposal.section,difficulty:"all",skill:proposal.skill});
                setPendingPractice(null);
              })}>
              <Check size={16}/> Review five-question practice setup
            </button>

            {canCoach && <button className="btn secondary" type="button"
              disabled={busy || checking}
              onClick={() => void review(() => {
                const proposal=validateAgentPracticeProposal(pendingPractice);
                setTeachingCategory(proposal.category);
                setPendingPractice(null);
              })}>
              <BrainCircuit size={16}/> Approve three-question interactive AI lesson
            </button>}
            <button className="btn ghost" type="button" disabled={checking} onClick={() => setPendingPractice(null)}>
              Reject practice proposal
            </button>
          </div>
        </section>}

        </>}

        {access && <StudyFeatureAccess feature="coach" usage={access.usage?.coach} limit={access.features.coach} onOpenPlans={onOpenPlans} />}
        {canCoach && !teachingCategory && (
          <button type="button" className="btn secondary"
            onClick={() => setTeachingCategory(reviewedMistakeCategory || "Algebra")}>
            <BrainCircuit size={16}/>{reviewedMistakeCategory ? "Start an AI teaching lesson for this reviewed mistake" : "Start an Algebra lesson"}
          </button>
        )}

        {teachingCategory && modelReady && accountId && (
          <InteractiveAgentLesson key={teachingCategory} accountId={accountId}
            category={teachingCategory} onClose={()=>setTeachingCategory(null)}
            onComplete={()=>setFollowupRefresh(value=>value+1)}/>
        )}

        {pending && <section className="study-agent-approval" aria-label="Proposed study plan">
          <h3><ClipboardList size={19}/> Study tasks — your approval required</h3>
          <p className="muted">
            The agent has drafted these tasks, but nothing has been saved. Review all items before adding them to your Study Calendar.
          </p>
          <ul>
            {pending.map((task, index) => (
              <li key={index}>
                <strong>{task.title}</strong>
                <span>{task.category} · {task.estimatedMinutes} minutes
                  {task.scheduledFor ? " · " + displayDate(task.scheduledFor) : " · Not scheduled"}</span>
              </li>
            ))}
          </ul>
          {cloudConflict && <p className="notice">Resolve the save conflict before adding tasks.</p>}
          <div className="study-agent-approval-actions">
            <button className="btn primary" type="button" onClick={approveTasks}
              disabled={checking || Boolean(cloudConflict)}>
              <Check size={16}/> Approve and add tasks
            </button>
            <button className="btn ghost" type="button" disabled={checking} onClick={() => { setPending(null); onToast("Proposal rejected. Your planner is unchanged."); }}>
              Reject proposal
            </button>
          </div>
        </section>}

        {result && !pendingPractice && result.proposedTasks.length === 0 && (
          <button className="btn secondary small" type="button"
            onClick={() => onFocus(data.practices.at(-1)?.category ?? "all")}>
            <GraduationCap size={15}/> Open Practice
          </button>
        )}

        {connected && <div className="study-agent-actions" role="group" aria-label="Suggested requests">
          {(latestDiagnostic(data.practices) ? [DIAGNOSTIC_SUGGESTION, ...SUGGESTIONS] : SUGGESTIONS).map(item => {
            const Icon = item.icon;
            return (
              <button type="button" className="study-agent-action" key={item.label}
                disabled={busy || checking}
                onClick={() => void run(item.goal)}>
                <Icon size={21} aria-hidden="true" />
                <strong>{item.label}</strong>
                <ArrowUpRight size={16} aria-hidden />
              </button>
            );
          })}
        </div>}

        {mode === "cloud" && status?.signedIn && (
          <AdaptiveLearningPathPanel data={data} onFocus={onFocus} canExplain={connected}/>
        )}

        {mode === "cloud" && status?.signedIn && (
          <AgentLessonFollowUp
            refreshToken={followupRefresh}
            onFocus={onFocus}
          />
        )}
      </section>
    </>
  );
}
