"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Activity, BrainCircuit, Check, ClipboardList, GraduationCap, RefreshCcw, Target,
  Send, ShieldCheck, Sparkles,
} from "lucide-react";
import type { Data } from "@/lib/core";
import {
  validateAgentTasks,
  type AgentReply,
  type AgentTaskProposal,
  type AgentTurn,
} from "@/lib/domain/study-agent";
import { Head, Note } from "@/features/academy/shared";
import { InteractiveAgentLesson } from "@/features/academy/InteractiveAgentLesson";
import { AgentLessonFollowUp } from "@/features/academy/AgentLessonFollowUp";
import { AdaptiveLearningPathPanel } from "@/features/academy/AdaptiveLearningPathPanel";
import { validateAgentPracticeProposal, type AgentPracticeProposal } from "@/lib/domain/agent-practice";
import { EXTRA_LABELS,type ExtraExam,type ExtraSection } from "@/lib/domain/extra-exam-metadata";
import { parsePublicPublicExtraDrillProposal,type PublicPublicExtraDrillProposal } from "@/lib/domain/extra-exam-proposal-client";
import type { Mode } from "@/features/studio/model";

interface Props {
  data: Data;
  initialMistake?: {questionId: string; version: number} | null;
  mode: Mode;
  cloudConflict: string | null;
  onChange: (update: (data: Data) => Data) => void;
  onToast: (message: string, error?: boolean) => void;
  onFocus: (category: string, count?: number, freshOnly?: boolean) => void;
  onOpenExtraExam: (exam: ExtraExam, section: ExtraSection) => void;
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
    label: "Explain my adaptive learning path",
    goal: "Use get_personalized_learning_path to explain my current prioritized multi-skill route from original saved practice. Explain why the first skill is recommended, how the route changes as I practice, and what needs independent verification. Do not invent SAT scores or weaknesses.",
  },
  {
    icon: BrainCircuit,
    label: "Check results after my last AI lesson",
    goal: "Use get_recent_coaching_followup to compare my last completed AI teaching lesson with independently saved Practice Lab work after it. Keep the coaching score separate from learning evidence and recommend an appropriate next practice action.",
  },
  {
    icon: GraduationCap,
    label: "Analyze my EST I & ACT practice",
    goal: "Call get_other_exam_progress to analyze only my saved original EST I and ACT mini-drills, explain which section has enough evidence to practice next and which lacks evidence, and make no official score predictions.",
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
    goal: "Use get_mastery_recovery and inspect_mistake_reflections to check which recorded skills are still rebuilding after mistakes, and recommend fresh distinct original questions without declaring official mastery.",
  },
  {
    icon: ClipboardList,
    label: "Build my next study plan",
    goal: "Inspect my current progress and unfinished tasks, then draft three achievable study sessions with relevant skills and a reasonable duration. Ask for my approval before saving.",
  },
  {
    icon: GraduationCap,
    label: "Prepare fresh targeted practice",
    goal: "Inspect my verified mastery recovery and actual practice results, then call recommend_fresh_practice to prepare a real five-question session using recently unseen original SAT Studio questions. I want to review the setup before starting.",
  },
];

function errorMessage(value: unknown): string {
  return value instanceof Error ? value.message :
    "The agent is unavailable right now.";
}

export function StudyAgentPanel({
  data, initialMistake, mode, cloudConflict, onChange, onToast, onFocus, onOpenExtraExam,
}: Props) {
  const [status, setStatus] = useState<AgentStatus | null>(null);
  const [statusError, setStatusError] = useState("");
  const [history, setHistory] = useState<AgentTurn[]>([]);
  const [goal, setGoal] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<AgentReply | null>(null);
  const [pending, setPending] = useState<AgentTaskProposal[] | null>(null);
  const [pendingPractice, setPendingPractice] = useState<AgentPracticeProposal | null>(null);
  const [pendingExtraDrill,setPendingExtraDrill]=useState<PublicExtraDrillProposal|null>(null);
  const [teachingCategory, setTeachingCategory] = useState<string | null>(null);
  const [followupRefresh,setFollowupRefresh] = useState(0);
  const approvalLock = useRef(false);
  useEffect(() => {
    if (!initialMistake || !/^[a-zA-Z0-9_-]{1,120}$/.test(initialMistake.questionId))
      return;
    setHistory([]);
    setPending(null);
    setPendingPractice(null);
    setPendingExtraDrill(null);
    setTeachingCategory(null);
    setError("");
    setResult(null);
    setGoal(
      "Investigate my already-graded missed question with ID " +
      initialMistake.questionId +
      ". First call inspect_reviewed_mistake for this exact question, " +
      "then get_mastery_recovery for that skill. Explain what the correct " +
      "approach is, use my own reflection tag only if I provided one, " +
      "ask me one diagnostic question about my reasoning if the cause is " +
      "unknown, and show how to verify progress using different original " +
      "practice questions. Do not reveal active exam answers.",
    );
  }, [initialMistake?.questionId, initialMistake?.version]);


  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    void fetch("/api/agent", {
      method: "GET", cache: "no-store",
      signal: controller.signal,
      headers: { "X-SAT-Request": "1" },
    })
      .then(async response => {
        if (!response.ok) throw Error("AI agent status could not be verified.");
        return await response.json() as AgentStatus;
      })
      .then(value => { if (active) setStatus(value); })
      .catch(e => { if (active) setStatusError(errorMessage(e)); });
    return () => { active = false; controller.abort(); };
  }, [mode]);

  const connected = mode === "cloud" && status?.signedIn === true &&
    status.modelConnected === true;
  const reviewedMistakeCategory = initialMistake
    ? [
        ...data.practices.flatMap(p=>p.review??[]),
        ...(data.mockExams??[]).flatMap(e=>e.modules.flatMap(m=>m.review)),
      ].find(q=>q.id===initialMistake.questionId && !q.isCorrect)?.category
    : null;


  async function run(requestedGoal?: string) {
    const prompt = (requestedGoal ?? goal).trim();
    if (!connected || busy || prompt.length < 3 || prompt.length > 1200) return;
    setBusy(true);
    setError("");
    setPending(null);
    setPendingPractice(null);
    setPendingExtraDrill(null);
    setTeachingCategory(null);
    try {
      const response = await fetch("/api/agent", {
        method: "POST", cache: "no-store",
        headers: {
          "Content-Type": "application/json", "X-SAT-Request": "1",
        },
        body: JSON.stringify({ goal: prompt, history: history.slice(-8) }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const data = payload as { error?: string };
        throw Error(data.error || "The AI agent could not finish this run.");
      }
      const output = payload as AgentReply;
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
      setPendingExtraDrill(output.proposedExtraDrill
        ? parsePublicExtraDrillProposal(output.proposedExtraDrill) : null);
      setHistory(previous => [
        ...previous.slice(-6),
        { role: "user", content: prompt },
        { role: "assistant", content: output.message.slice(0, 1200) },
      ]);
      setGoal("");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  function approveTasks() {
    if (!pending || !pending.length || approvalLock.current ||
        mode !== "cloud" || cloudConflict) {
      if (cloudConflict)
        onToast("Resolve the cloud sync conflict before approving study tasks.", true);
      return;
    }
    let approved: AgentTaskProposal[];
    try {
      approved = validateAgentTasks({ tasks: pending });
    } catch (e) {
      setError(errorMessage(e));
      return;
    }
    approvalLock.current = true;
    try {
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
      onToast("Approved tasks added to your study plan. Cloud sync will save the changes.");
    } finally {
      approvalLock.current = false;
    }
  }

  return (
    <>
      <Head
        title="AI Study Agent"
        description="A tool-using study assistant that reads your own progress, investigates completed mistakes, and drafts concrete study actions for your approval."
      />
      <section className="card study-agent-panel">
        <div className="card-title">
          <h3><BrainCircuit size={21} /> Your SAT study agent</h3>
          <span className="tag lime">MODEL + REAL TOOLS</span>
        </div>
        <div className="study-agent-status">
          <ShieldCheck size={19} aria-hidden="true"/>
          <div>
            <strong>Personalized, permission-based</strong>
            <p className="muted">
              Reads only your signed-in workspace. Can inspect scores, finished mistakes,
              available practice and current tasks. It cannot change grades, inspect
              hidden answers, or schedule tasks without your approval.
            </p>
          </div>
        </div>

        {mode !== "cloud" ? (
          <p className="notice" role="status">
            Sign in to a cloud account to use the AI agent with your saved progress.
            The existing SAT Tutor remains available in local/demo mode.
          </p>
        ) : statusError ? (
          <p className="notice" role="alert">{statusError}</p>
        ) : !status ? (
          <p className="muted" role="status">Checking AI model connection…</p>
        ) : !status.modelConnected ? (
          <p className="notice" role="status">
            The real AI model is not connected. An administrator must enable
            Vercel AI Gateway credentials or configure a server-side model key.
            This page does not substitute scripted chatbot answers.
          </p>
        ) : !status.signedIn ? (
          <p className="notice" role="status">
            Your session has expired. Sign in to run the study agent.
          </p>
        ) : (
          <p className="study-agent-ready" role="status">
            <Check size={15} /> Server-side model credentials detected.
            Availability and credits are verified only during a real agent run.
          </p>
        )}

        {initialMistake && (
          <p className="study-agent-ready" role="status">
            <BrainCircuit size={15} /> Selected completed question: {initialMistake.questionId}.
            Review the prepared goal, then run the agent to investigate it.
          </p>
        )}
        <div className="study-agent-actions">
          {SUGGESTIONS.map(item => {
            const Icon = item.icon;
            return (
              <button type="button" className="study-agent-action" key={item.label}
                disabled={!connected || busy}
                onClick={() => void run(item.goal)}>
                <Icon size={21} aria-hidden="true" />
                <strong>{item.label}</strong>
                <span>Run with my real SAT Studio data</span>
              </button>
            );
          })}
        </div>

        <form className="study-agent-form" onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void run();
        }}>
          <label className="field" htmlFor="study-agent-goal">
            <span>Give the agent a goal</span>
          </label>
          <textarea
            id="study-agent-goal"
            rows={3}
            maxLength={1200}
            minLength={3}
            value={goal}
            disabled={!connected || busy}
            placeholder="Example: Use my weakest topics to draft a realistic plan for the next three study days."
            onChange={event => setGoal(event.target.value)}
          />
          <div className="study-agent-form-actions">
            <small className="muted">{goal.length}/1,200 characters</small>
            <div className="study-agent-form-buttons">
              {history.length > 0 && (
                <button className="btn ghost small" type="button" disabled={busy}
                  onClick={() => {
                    setHistory([]); setResult(null); setPending(null); setPendingPractice(null); setPendingExtraDrill(null); setError("");
                  }}>
                  <RefreshCcw size={15}/> New goal
                </button>
              )}
              <button className="btn primary" type="submit"
                disabled={!connected || busy || goal.trim().length < 3}>
                <Send size={16}/>
                {busy ? "Analyzing your workspace…" : "Run AI agent"}
              </button>
            </div>
          </div>
        </form>

        {error && <p className="notice" role="alert">{error}</p>}
        {busy && <p className="study-agent-loading" role="status">
          <Sparkles size={17} /> The model is choosing tools and analyzing your saved work…
        </p>}

        {result && <section className="study-agent-output" aria-label="AI agent result">
          <div className="study-agent-output-header">
            <h3><Sparkles size={19} /> Agent findings</h3>
            <span className="tag">TOOL-BACKED</span>
          </div>
          <p className="study-agent-answer">{result.message}</p>
          <details className="study-agent-trace">
            <summary>View the tools the agent used ({result.steps.length})</summary>
            <ol>
              {result.steps.map((step, index) => (
                <li key={index}>
                  <strong>{step.summary}</strong>
                  <span className="muted"> · {step.tool}</span>
                </li>
              ))}
            </ol>
          </details>
        </section>}


        {pendingExtraDrill && <section className="study-agent-approval" aria-label="AI EST or ACT practice proposal">
          <h3><GraduationCap size={19}/> Guided EST I / ACT mini-drill — your approval required</h3>
          <p className="muted">{pendingExtraDrill.rationale}</p>
          <p><strong>{pendingExtraDrill.exam==="est-i"?"EST I":"Enhanced ACT"}</strong> ·
            {EXTRA_LABELS[pendingExtraDrill.section]} ·
            {pendingExtraDrill.available} original questions</p>
          <p className="muted">
            No attempt has started or been graded. These are short original
            exercises, not full official exam simulations or scaled scores.
          </p>
          <div className="study-agent-approval-actions">
            <button className="btn primary" type="button" disabled={busy}
              onClick={()=>{
                const proposal=parsePublicExtraDrillProposal(pendingExtraDrill);
                onOpenExtraExam(proposal.exam,proposal.section);
                setPendingExtraDrill(null);
              }}>
              <Check size={16}/> Open this practice section
            </button>
            <button className="btn ghost" type="button"
              onClick={()=>setPendingExtraDrill(null)}>
              Reject practice suggestion
            </button>
          </div>
        </section>}

        {pendingPractice && <section className="study-agent-approval" aria-label="AI guided practice proposal">
          <h3><GraduationCap size={19}/> Guided practice — review before opening</h3>
          <p className="muted">{pendingPractice.rationale}</p>
          <ul>
            <li>
              <strong>{pendingPractice.category}</strong>
              <span>{pendingPractice.section === "rw" ? "Reading & Writing" : "Math"} ·
                {pendingPractice.count} questions · {pendingPractice.freshAvailable} recently unseen questions available</span>
            </li>
          </ul>
          <p className="muted">
            Nothing has started or been graded. The Practice Lab will double-check
            fresh availability when you begin. Correct answers on repeated questions
            do not count as fresh mastery evidence.
          </p>
          <div className="study-agent-approval-actions">
            <button className="btn primary" type="button" disabled={busy}
              onClick={() => {
                const proposal = validateAgentPracticeProposal(pendingPractice);
                onFocus(proposal.category, proposal.count, true);
                setPendingPractice(null);
              }}>
              <Check size={16}/> Review five-question setup in Practice Lab
            </button>

            <button className="btn secondary" type="button"
              disabled={busy || !connected}
              onClick={()=>{
                const proposal=validateAgentPracticeProposal(pendingPractice);
                setTeachingCategory(proposal.category);
                setPendingPractice(null);
              }}>
              <BrainCircuit size={16}/> Approve three-question interactive AI lesson
            </button>
            <button className="btn ghost" type="button" onClick={() => setPendingPractice(null)}>
              Reject practice proposal
            </button>
          </div>
        </section>}

        {initialMistake && reviewedMistakeCategory && connected && !teachingCategory && (
          <button type="button" className="btn secondary"
            onClick={()=>setTeachingCategory(reviewedMistakeCategory)}>
            <BrainCircuit size={16}/> Start an AI teaching lesson for this reviewed mistake
          </button>
        )}

        {teachingCategory && connected && (
          <InteractiveAgentLesson key={teachingCategory}
            category={teachingCategory} onClose={()=>setTeachingCategory(null)}
            onComplete={()=>setFollowupRefresh(value=>value+1)}/>
        )}

        {pending && <section className="study-agent-approval" aria-label="Proposed study plan">
          <h3><ClipboardList size={19}/> Proposed changes — approval required</h3>
          <p className="muted">
            The agent has drafted these tasks, but nothing has been saved.
            Review all items before adding them to your Study Calendar.
          </p>
          <ul>
            {pending.map((task, index) => (
              <li key={index}>
                <strong>{task.title}</strong>
                <span>{task.category} · {task.estimatedMinutes} minutes
                  {task.scheduledFor ? " · " + task.scheduledFor : " · Not scheduled"}</span>
              </li>
            ))}
          </ul>
          {cloudConflict && <p className="notice">Resolve your cloud sync conflict first.</p>}
          <div className="study-agent-approval-actions">
            <button className="btn primary" type="button" onClick={approveTasks}
              disabled={Boolean(cloudConflict)}>
              <Check size={16}/> Approve and add tasks
            </button>
            <button className="btn ghost" type="button" onClick={() => setPending(null)}>
              Reject proposal
            </button>
          </div>
        </section>}

        {result && !pendingPractice && result.proposedTasks.length === 0 && (
          <button className="btn secondary small" type="button"
            onClick={() => onFocus(data.practices.at(-1)?.category ?? "all")}>
            <GraduationCap size={15}/> Open Practice Lab
          </button>
        )}

        {mode === "cloud" && status?.signedIn && (
          <AdaptiveLearningPathPanel data={data} onFocus={onFocus}/>
        )}

        {mode === "cloud" && status?.signedIn && (
          <AgentLessonFollowUp
            refreshToken={followupRefresh}
            onFocus={onFocus}
          />
        )}

        <Note>
          This is a bounded, on-demand AI agent—not a background worker or an official
          SAT scoring service. A real model connection is required; model-generated
          study guidance can make mistakes. You decide whether proposed actions are saved.
          Only the study details needed for your request are sent to the model provider.
        </Note>
      </section>
    </>
  );
}
