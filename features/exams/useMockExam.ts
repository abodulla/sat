"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Data } from "@/lib/core";
import { pruneMockExamHistory } from "@/lib/domain/mock-exams";
import { examAnswerSaveConfirmed, findExamRecoveryCandidates, updateExamAnswerDraft, unansweredExamQuestionIndexes, timedExamSubmitRetryDelay, type ExamAnswerDraft, type ExamRecoveryCandidate } from "@/lib/domain/exam-answer-progress";
import type { ExamFormat, MockExamView, MockExamResult, PublishedSatAttempt } from "@/lib/domain/exam-types";

type Props = {
  accountId:string|null;
  data: Data;
  onChange: (update: (previous: Data) => Data) => void;
  onToast: (message: string, error?: boolean) => void;
};
async function examRequest<T>(
  url: string,
  token?: string,
  payload?: unknown,
  accountId?:string|null,
): Promise<T> {
  const response = await fetch(url, {
    method: payload === undefined ? "GET" : "POST",
    cache: "no-store",
    // Prevent a stalled request from blocking all subsequent autosaves or submission.
    signal: AbortSignal.timeout(20_000),
    headers: {
      "X-SAT-Request": "1",
      ...(accountId?{"X-SAT-Account":accountId}:{}),
      ...(token ? { "X-Exam-Token": token } : {}),
      ...(payload === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
  });
  const result = await response.json();
  if (!response.ok)
    throw Error(result.error ?? "Unable to contact the exam service.");
  return result as T;
}
export function useMockExam({ accountId,data, onChange, onToast }: Props) {
  const [reload, setReload] = useState(0);
  const retryConnection = useCallback(() => setReload(value => value + 1), []);
  const [exam, setExam] = useState<MockExamView | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [now, setNow] = useState(Date.now()),
    [selectedResult, setSelectedResult] = useState<MockExamResult | null>(null),
    [timeoutRetry, setTimeoutRetry] = useState({ attempts: 0, retryAt: 0 }),
    [saveState,setSaveState] = useState<{pending:number;failed:number;lastConfirmedAt:number|null}>({
      pending:0,failed:0,lastConfirmedAt:null,
    }),
    [recovery, setRecovery] = useState<{examId:string; moduleIndex:number;items:ExamRecoveryCandidate[]}|null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const current = useRef({ data, onChange, onToast });
  current.current = { data, onChange, onToast };
  const offset = useRef(0),
    answerDraft = useRef<ExamAnswerDraft | null>(null),
    queue = useRef<Promise<unknown>>(Promise.resolve()),
    failedAnswers = useRef(new Map<string,number|string>()),
    starting = useRef(false),
    confirmedAnswers = useRef<Record<string,number|string>>({}),
    submitting = useRef(false),
    timeoutSubmitted = useRef("");
  const active = data.activeExam;
  const receive = useCallback((response: MockExamView, preserveBrowserCopy = false) => {
    if (!mounted.current || current.current.data.activeExam?.id !== response.id) return;
    offset.current = Date.parse(response.serverNow) - Date.now();
    setNow(Date.now() + offset.current);
    setExam(response);
    setRecovery(null);
    setTimeoutRetry({ attempts: 0, retryAt: 0 });
    // Only a trusted server transition replaces the current module's draft.
    confirmedAnswers.current={...response.module?.answers};
    answerDraft.current = response.module ? {
      examId: response.id,
      moduleIndex: response.moduleIndex,
      answers: { ...response.module.answers },
    } : null;
    failedAnswers.current.clear();
    setSaveState({pending:0,failed:0,lastConfirmedAt:null});
    setError("");
    if (response.result) {
      setSelectedResult(response.result);
      current.current.onChange((d) =>
        d.activeExam?.id !== response.id
          ? d
          : {
              ...d,
              activeExam: undefined,
              mockExams: pruneMockExamHistory([
                response.result!,
                ...(d.mockExams ?? []).filter(
                  (result) => result.id !== response.id,
                ),
              ]),
            },
      );
    } else
      current.current.onChange((d) =>
        // Don't overwrite the browser copy or trigger a cloud save before
        // the learner chooses recovery vs. server state.
        preserveBrowserCopy && d.activeExam?.id === response.id &&
          (d.activeExam.moduleIndex??0)===response.moduleIndex
          ? d
          : d.activeExam?.id === response.id
          ? {
              ...d,
              activeExam: {
                ...d.activeExam,
                answers: response.module?.answers ?? {},
                flaggedQuestionIds:
                  (d.activeExam.moduleIndex ?? response.moduleIndex) === response.moduleIndex
                    ? (d.activeExam.flaggedQuestionIds ?? [])
                    : [],
                questionIndex:
                  (d.activeExam.moduleIndex ?? response.moduleIndex) ===
                  response.moduleIndex
                    ? d.activeExam.questionIndex
                    : 0,
                moduleIndex: response.moduleIndex,
              },
            }
          : d,
      );
  }, []);
  const attemptId = active?.id;
  const attemptToken = active?.accessToken;
  useEffect(() => {
    if (!attemptId || !attemptToken) {
      setExam(null);
      return;
    }
    let live = true;
    setBusy(true);
    setError("");
    examRequest<MockExamView>(`/api/exams/${attemptId}`, attemptToken, undefined, accountId)
      .then((response) => {
        if (!live || response.id !== attemptId || current.current.data.activeExam?.id !== attemptId) return;
        const local=current.current.data.activeExam;
        const candidates=local?.id===response.id && response.module &&
          (local.moduleIndex??0)===response.moduleIndex &&
          Date.parse(response.module.deadline)>Date.parse(response.serverNow)
          ? findExamRecoveryCandidates(
              response.module.questions,response.module.answers,local.answers,
            )
          : [];
        receive(response,candidates.length>0);
        if (candidates.length)
          setRecovery({
            examId:response.id,moduleIndex:response.moduleIndex,items:candidates,
          });
      })
      .catch((error) => {
        if (live) setError((error as Error).message);
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [attemptId, attemptToken, receive, reload, accountId]);
  useEffect(() => {
    // Losing the first GET must not force a learner to discard the attempt.
    // An active module retries only its failed answers via the save queue below.
    if (!attemptId || busy || !error || exam?.module || exam?.breakUntil) return;
    window.addEventListener("online", retryConnection);
    return () => window.removeEventListener("online", retryConnection);
  }, [attemptId, busy, error, exam?.module, exam?.breakUntil, retryConnection]);
  useEffect(() => {
    if (!exam?.module?.deadline && !exam?.breakUntil) return;
    const tick=()=>setNow(Date.now()+offset.current);
    const timer = setInterval(tick, 1000);
    document.addEventListener("visibilitychange",tick);
    window.addEventListener("pageshow",tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange",tick);
      window.removeEventListener("pageshow",tick);
    };
  }, [exam?.module?.deadline, exam?.breakUntil]);
  const remaining = exam?.module
    ? Math.max(0, Math.ceil((Date.parse(exam.module.deadline) - now) / 1000))
    : 0;
  const breakRemaining = exam?.breakUntil
    ? Math.max(0, Math.ceil((Date.parse(exam.breakUntil) - now) / 1000))
    : 0;
  const start = async (format: ExamFormat = "compact",publishedForm?:PublishedSatAttempt) => {
    if (!accountId || starting.current || active) return false;
    starting.current=true;

    setBusy(true);
    setError("");
    try {
      const result = await examRequest<{
        accessToken: string;
        exam: MockExamView;
      }>("/api/exams", undefined, { action: "start", format, ...(publishedForm?{formId:publishedForm.form.id,formModuleIndex:publishedForm.moduleIndex,formSection:publishedForm.section}:{}) },accountId);
      if (!mounted.current) return false;
      setSelectedResult(null);
      queue.current = Promise.resolve();
      failedAnswers.current.clear();
      setSaveState({pending:0,failed:0,lastConfirmedAt:null});
      timeoutSubmitted.current = "";
      setTimeoutRetry({ attempts: 0, retryAt: 0 });
      answerDraft.current = null;
      current.current.onChange((d) => ({
        ...d,
        activeExam: {
          id: result.exam.id,
          accessToken: result.accessToken,
          answers: {},
          questionIndex: 0,
          moduleIndex: 0,
          flaggedQuestionIds: [],
        },
      }));
      offset.current=Date.parse(result.exam.serverNow)-Date.now();
      setNow(Date.parse(result.exam.serverNow));
      setExam(result.exam);
      return true;
    } catch (error) {
      setError((error as Error).message);
      current.current.onToast((error as Error).message, true);
      return false;
    } finally {
      starting.current=false;
      setBusy(false);
    }
  };
  /** Server-confirmed per-question writes, serialized to avoid racing edits. */
  const queueAnswerSave = (
    session:{id:string;accessToken:string},
    moduleIndex:number,
    id:string,
    value:number|string,
  ) => {
    setSaveState(state=>({...state,pending:state.pending+1}));
    const next=queue.current.catch(()=>{}).then(()=>{
      // If the learner typed a newer value while this request was queued,
      // skip the obsolete write instead of sending it after the latest one.
      const draft=answerDraft.current;
      if(draft?.examId!==session.id || draft.moduleIndex!==moduleIndex ||
         draft.answers[id]!==value)
        return null;
      return examRequest<MockExamView>(
        `/api/exams/${session.id}`,session.accessToken,{
          action:"save-one",moduleIndex,questionId:id,answer:value,
          expectedAnswer:confirmedAnswers.current[id]??null,
        }, accountId,
      );
    });
    queue.current=next;
    void next.then((saved)=>{
      if(!mounted.current||current.current.data.activeExam?.id!==session.id)return;
      const draft=answerDraft.current;
      // A late autosave response from an old module must not reset the
      // next module's status, clock or answers.
      if (draft?.examId !== session.id || draft.moduleIndex !== moduleIndex) return;
      if (saved?.id === session.id && saved.moduleIndex > moduleIndex) {
        receive(saved);
        return;
      }
      const currentValue=draft.answers[id]===value;
      // The server returns HTTP 200 even for late, ignored saves.
      const confirmed=Boolean(saved && examAnswerSaveConfirmed(
        saved,session.id,moduleIndex,id,value,
      ));
      if (confirmed && saved?.module) {
        confirmedAnswers.current[id]=value;
        // Another device can extend the active module. Keep pending local
        // edits, but adopt its effective deadline and our acknowledgement.
        const snapshot = saved.module;
        setExam(previous => {
          if (previous?.id !== session.id || previous.moduleIndex !== moduleIndex || !previous.module)
            return previous;
          const answeredAt = { ...previous.module.answeredAt };
          if (snapshot.answeredAt?.[id]) answeredAt[id] = snapshot.answeredAt[id];
          else delete answeredAt[id];
          return { ...previous, module: {
            ...previous.module, answeredAt,
            ...(snapshot.extended ? {
              extended: true, deadline: snapshot.deadline, durationSeconds: snapshot.durationSeconds,
            } : {}),
          }};
        });
      }
      if(currentValue){
        if(confirmed)failedAnswers.current.delete(id);
        else failedAnswers.current.set(id,value);
      }
      setSaveState(state=>({
        pending:Math.max(0,state.pending-1),
        failed:failedAnswers.current.size,
        lastConfirmedAt:currentValue && confirmed && saved
          ? Date.parse(saved.module?.answeredAt?.[id] ?? saved.serverNow)
          : state.lastConfirmedAt,
      }));
      if(currentValue&&!confirmed)current.current.onToast(
        "This answer was not confirmed by the exam server. Retry before the module deadline.",true,
      );
    }).catch(()=>{
      if(!mounted.current||current.current.data.activeExam?.id!==session.id)return;
      if (answerDraft.current?.examId !== session.id || answerDraft.current.moduleIndex !== moduleIndex) return;
      const currentValue=answerDraft.current.answers[id]===value;
      if(currentValue)failedAnswers.current.set(id,value);
      setSaveState(state=>({...state,
        pending:Math.max(0,state.pending-1),
        failed:failedAnswers.current.size,
      }));
      if(currentValue)current.current.onToast(
        "An answer could not reach the exam server. Retry unsaved answers before the timer ends.",true,
      );
      // Preserve the browser-only answer for explicit recovery after reload.
    });
  };
  const retryUnsavedAnswers = () => {
    const session=current.current.data.activeExam;
    if(!session||!exam?.module||recovery||busy||submitting.current||remaining<=0)return;
    const moduleIndex=exam.moduleIndex;
    const assigned=new Set(exam.module.questions.map(question=>question.id));
    for(const id of [...failedAnswers.current.keys()]){
      if(!assigned.has(id))continue;
      const draft=answerDraft.current;
      const value=draft?.examId===session.id && draft.moduleIndex===moduleIndex
        ? draft.answers[id] : undefined;
      if(typeof value!=="number"&&typeof value!=="string")continue;
      queueAnswerSave(session,moduleIndex,id,value);
    }
  };
  useEffect(()=>{
    if(!saveState.failed||saveState.pending||busy||recovery||remaining<=0)return;
    const retry=()=>retryUnsavedAnswers();
    window.addEventListener("online",retry);
    return ()=>window.removeEventListener("online",retry);
  });
  const extend = async () => {
    if(!active||busy||!exam?.module||remaining<=0||recovery||exam.module.extended)return;
    setBusy(true);
    try{
      const saved=await examRequest<MockExamView>("/api/exams/"+active.id,active.accessToken,
        {action:"extend",moduleIndex:exam.moduleIndex},accountId);
      if(!mounted.current||current.current.data.activeExam?.id!==saved.id)return;
      if(saved.moduleIndex!==exam.moduleIndex||!saved.module)return receive(saved);
      offset.current=Date.parse(saved.serverNow)-Date.now();
      setNow(Date.parse(saved.serverNow));
      setExam(prev=>prev?.module&&prev.id===saved.id&&prev.moduleIndex===saved.moduleIndex
        ? {...saved,module:{...saved.module!,answers:prev.module.answers}}:prev);
    }catch(e){current.current.onToast((e as Error).message,true);}
    finally{setBusy(false);}
  };
  const answer = (id: string, value: number | string) => {
    const session = current.current.data.activeExam;
    if (!session || !exam?.module || remaining <= 0 || submitting.current ||
        busy || recovery)
      return;
    if (!exam.module.questions.some(question => question.id === id)) return;
    const moduleIndex = exam.moduleIndex;
    const draft = updateExamAnswerDraft(
      answerDraft.current, session.id, moduleIndex,
      session.answers, id, value,
    );
    // Read/write synchronously, before React re-renders, so fast inputs
    // cannot accidentally discard earlier answers from this module.
    answerDraft.current = draft;
    const answers = draft.answers;
    current.current.onChange((d) =>
      d.activeExam?.id === session.id
        ? { ...d, activeExam: { ...d.activeExam, answers } }
        : d,
    );
    setExam((previous) =>
      previous?.id === session.id && previous.moduleIndex === moduleIndex &&
      previous.module
        ? { ...previous, module: { ...previous.module, answers } }
        : previous,
    );
    // Never claim an answer is saved until the exam server confirms it.
    queueAnswerSave(session,moduleIndex,id,value);
  };
  const submit = useCallback(
    async (auto = false, reviewed = false) => {
      const session = current.current.data.activeExam;
      // An expired module must still auto-submit saved server answers even if
      // the browser had unresolved recovery differences.
      if (!session || !exam?.module || submitting.current || (recovery && !auto)) return;
      if (
        !auto && !reviewed &&
        unansweredExamQuestionIndexes(exam.module.questions,
          answerDraft.current?.examId === session.id &&
          answerDraft.current?.moduleIndex === exam.moduleIndex
            ? answerDraft.current.answers : session.answers).length > 0 &&
        !window.confirm("Some questions are unanswered. Submit this module?")
      )
        return;
      submitting.current = true;
      setBusy(true);
      setError("");
      try {
        if (!auto) await queue.current.catch(() => {});
        const response = await examRequest<MockExamView>(
          `/api/exams/${session.id}`,
          session.accessToken,
          {
            action: "submit",auto,
            expectedAnswers:confirmedAnswers.current,
            moduleIndex: exam.moduleIndex,
            answers: Object.entries(
              answerDraft.current?.examId === session.id &&
              answerDraft.current.moduleIndex === exam.moduleIndex
                ? answerDraft.current.answers
                : current.current.data.activeExam?.answers ?? session.answers,
            ).map(([id, answer]) => ({ id, answer })),
          }, accountId,
        );
        if(auto && response.module && response.moduleIndex===exam.moduleIndex){
          timeoutSubmitted.current="";
          offset.current=Date.parse(response.serverNow)-Date.now();
          setNow(Date.parse(response.serverNow));
          setExam(prev=>prev?.module?{...response,module:{...response.module!,answers:prev.module.answers}}:prev);
          return;
        }
        receive(response);
      } catch (error) {
        const message=(error as Error).message;
        if (auto && mounted.current) {
          // Never mark an expired module as submitted until the server
          // confirms it. Retry with bounded backoff while this view exists.
          timeoutSubmitted.current = "";
          setTimeoutRetry(previous => {
            const attempts = previous.attempts + 1;
            return {
              attempts,
              retryAt: Date.now() + timedExamSubmitRetryDelay(attempts),
            };
          });
          setError("Timed submission could not reach the exam server. SAT Studio will retry automatically; answers saved before time expired remain on the server. " + message);
        } else {
          setError(message);
          current.current.onToast(message,true);
        }
      } finally {
        submitting.current = false;
        setBusy(false);
      }
    },
    [accountId, exam, receive, recovery],
  );
  useEffect(() => {
    if (!attemptId || !exam?.module || remaining !== 0 || busy) return;
    const key = `${attemptId}:${exam.moduleIndex}`;
    if (timeoutSubmitted.current === key) return;
    if (timeoutRetry.retryAt > Date.now()) {
      const retryTimer = setTimeout(
        () => setTimeoutRetry(previous => ({
          ...previous, retryAt: 0,
        })),
        timeoutRetry.retryAt - Date.now(),
      );
      return () => clearTimeout(retryTimer);
    }
    timeoutSubmitted.current = key;
    void submit(true);
  }, [attemptId, exam?.module, exam?.moduleIndex, remaining, busy, submit, timeoutRetry]);
  const restoreBrowserAnswers=async()=>{
    const session=current.current.data.activeExam;
    if (!session || !recovery || !exam?.module || busy ||
      session.id!==recovery.examId || exam.moduleIndex!==recovery.moduleIndex)
      return;
    if (Date.now()+offset.current>=Date.parse(exam.module.deadline)){
      setRecovery(null);
      setError("The module deadline has passed. Browser-only answers cannot be restored after time expires.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await queue.current.catch(()=>{});
      for(const item of recovery.items){
        const hadSavedAnswer = Object.hasOwn(exam.module.answers, item.questionId);
        await examRequest<MockExamView>(
          `/api/exams/${session.id}`,session.accessToken,{
            action:"recover-one",moduleIndex:recovery.moduleIndex,
            questionId:item.questionId,answer:item.answer,
            ...(hadSavedAnswer
              ? {expectedAnswer:exam.module.answers[item.questionId]}
              : {}),
          }, accountId,
        );
      }
      const latest=await examRequest<MockExamView>(
        `/api/exams/${session.id}`,session.accessToken,undefined,accountId,
      );
      if(latest.moduleIndex!==recovery.moduleIndex || !latest.module ||
        recovery.items.some(item=>latest.module?.answers[item.questionId]!==item.answer))
        throw Error("Not every browser answer was accepted. Check your saved exam state before continuing.");
      receive(latest);
      current.current.onToast("Recovered browser answers were confirmed on the exam server.");
    }catch(error){
      const message=(error as Error).message;
      // Conditional recovery can partially succeed before another tab edits
      // the server. Refresh the preview without silently losing the local copy.
      try {
        const latest=await examRequest<MockExamView>(
          `/api/exams/${session.id}`,session.accessToken,undefined,accountId,
        );
        const local=current.current.data.activeExam;
        const candidates=local?.id===latest.id && latest.module &&
          (local.moduleIndex??0)===latest.moduleIndex &&
          Date.parse(latest.module.deadline)>Date.parse(latest.serverNow)
          ? findExamRecoveryCandidates(
              latest.module.questions,latest.module.answers,local.answers,
            )
          : [];
        receive(latest,candidates.length>0);
        if(candidates.length)
          setRecovery({examId:latest.id,moduleIndex:latest.moduleIndex,items:candidates});
      } catch {
        // If offline, leave the recovery prompt and browser data intact.
      }
      setError(message);
    }finally{
      setBusy(false);
    }
  };
  const keepServerAnswers=async()=>{
    const session=current.current.data.activeExam;
    if (!recovery || !session || busy || session.id!==recovery.examId)return;
    setBusy(true);setError("");
    try{
      // Always fetch the latest server view rather than committing a stale
      // GET response from the time the recovery prompt was first displayed.
      const latest=await examRequest<MockExamView>(
        `/api/exams/${session.id}`,session.accessToken,undefined,accountId,
      );
      receive(latest);
    }catch(error){
      setError((error as Error).message);
    }finally{
      setBusy(false);
    }
  };
  const resumeAfterBreak = async () => {
    const session = current.current.data.activeExam;
    if (!session || !exam?.breakUntil || exam.module || breakRemaining > 0 || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await examRequest<MockExamView>(
        `/api/exams/${session.id}`, session.accessToken,
        { action: "resume", moduleIndex: exam.moduleIndex }, accountId,
      );
      receive(response);
    } catch (error) {
      setError((error as Error).message);
      current.current.onToast((error as Error).message, true);
    } finally {
      setBusy(false);
    }
  };
  const move = (questionIndex: number) =>
    current.current.onChange((d) =>
      d.activeExam
        ? { ...d, activeExam: { ...d.activeExam, questionIndex } }
        : d,
    );
  const markGuess = async (id:string,guessed:boolean) => {
    if(!active || !exam?.module || busy || recovery || remaining<=0)return;
    setBusy(true);
    try {
      const saved=await examRequest<MockExamView>("/api/exams/"+active.id,active.accessToken,
        {action:"mark-guess",moduleIndex:exam.moduleIndex,questionId:id,guessed},accountId);
      if(saved.moduleIndex!==exam.moduleIndex || !saved.module || Boolean(saved.module.guessedIds?.includes(id))!==guessed)
        throw Error("Guess marker could not be saved before the deadline.");
      setExam(previous=>previous?.id===saved.id && previous.module && previous.moduleIndex===saved.moduleIndex ?
        {...previous,module:{...previous.module,guessedIds:saved.module?.guessedIds}} : previous);
    } catch(error){current.current.onToast((error as Error).message,true);}
    finally{setBusy(false);}
  };
  const toggleFlag = (id: string) => {
    if (!exam?.module || remaining <= 0 || !exam.module.questions.some((q) => q.id === id)) return;
    current.current.onChange((d) => {
      if (d.activeExam?.id !== exam.id ||
          (d.activeExam.moduleIndex ?? exam.moduleIndex) !== exam.moduleIndex) return d;
      const flags = d.activeExam.flaggedQuestionIds ?? [];
      return {
        ...d,
        activeExam: {
          ...d.activeExam,
          flaggedQuestionIds: flags.includes(id)
            ? flags.filter((flag) => flag !== id)
            : [...flags, id],
        },
      };
    });
  };
  const discard = () => {
    if (busy || submitting.current) return;
    if (
      window.confirm(
        "Leave this mock exam? Its current attempt will no longer be shown in your workspace.",
      )
    ) {
      current.current.onChange((d) => ({ ...d, activeExam: undefined }));
      setExam(null);
      answerDraft.current = null;
      failedAnswers.current.clear();
      setSaveState({pending:0,failed:0,lastConfirmedAt:null});
      setRecovery(null);
      setError("");
    }
  };
  return {
    exam, retryConnection,
    busy,
    error,
    saveState,
    retryUnsavedAnswers,extend,
    remaining,
    breakRemaining,
    recovery,
    restoreBrowserAnswers,
    keepServerAnswers,
    resumeAfterBreak,
    start,
    answer,
    submit,
    move,
    toggleFlag,
    markGuess,
    discard,
    selectedResult,
    setSelectedResult,
  };
}
