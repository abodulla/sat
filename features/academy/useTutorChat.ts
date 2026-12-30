"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { request } from "@/lib/client/api";
import type {
  TutorContext,
  TutorReply,
  TutorTurn,
} from "@/lib/server/tutor-guidance";

export type ChatMessage = TutorTurn & {
  id: string;
  mode?: TutorReply["mode"];
  reason?: TutorReply["reason"];
};

/** Owns the conversation; the view only renders messages and sends learner actions. */
export function useTutorChat(
  initialContext: TutorContext = "study",
  initialQuestion?: string | null,
  accountId?: string | null,
  initialDraft="",
) {
  const [context, setContext] = useState<TutorContext>(initialContext);
  const [questionId, setQuestionId] = useState(initialQuestion || "");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState(initialDraft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sending = useRef(false);
  const requestVersion = useRef(0);
  const inFlight = useRef<AbortController | null>(null);
  useEffect(() => () => {
    requestVersion.current++;
    inFlight.current?.abort();
  }, [accountId]);

  const clear = useCallback(() => {
    requestVersion.current += 1;
    inFlight.current?.abort();
    setMessages([]);
    setError("");
  }, []);
  useEffect(() => {
    setContext(initialContext);
    clear();
  }, [initialContext, clear]);
  useEffect(() => {
    setQuestionId(initialQuestion || "");
    clear();
  }, [initialQuestion, clear]);
  const chooseContext = (value: TutorContext) => {
    setContext(value);
    clear();
  };
  const chooseQuestion = (value: string) => {
    setQuestionId(value);
    clear();
  };
  const send = async (suggestion?: string) => {
    const message = (suggestion ?? draft).trim();
    if (message.length < 2 || message.length > 1500 || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    const version = requestVersion.current;
    const controller = new AbortController();
    inFlight.current = controller;
    const history = messages
      .slice(-10)
      .map(({ role, content }) => ({ role, content: content.slice(0, 1500) }));
    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: message,
    };
    setMessages((previous) => [...previous.slice(-39), userMessage]);
    setDraft("");
    try {
      const response = await request<TutorReply>("/api/tutor", "POST", {
        requestId:userMessage.id,
        message,
        context,
        ...(questionId ? { questionId } : {}),
        history,
      }, {
        accountId: accountId ?? undefined,
        fetcher: (url, init) => fetch(url, {...init, signal:AbortSignal.any([controller.signal, AbortSignal.timeout(30000)])}),
      });
      if (version !== requestVersion.current) return;
      setMessages((previous) => [
        ...previous.slice(-39),
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: response.message,
          mode: response.mode,
          reason: response.reason,
        },
      ]);
    } catch (cause) {
      if (version === requestVersion.current) {
        setError(
          cause instanceof Error && cause.name === "TimeoutError"
            ? "The tutor took too long. Your question is here if you want to retry."
            : cause instanceof TypeError
            ? "Couldn’t reach the tutor. Check your connection and send your question again."
            : cause instanceof Error
            ? cause.message
            : "Your message could not be sent.",
        );
        setDraft(message);
        setMessages((previous) =>
          previous.filter((item) => item.id !== userMessage.id),
        );
      }
    } finally {
      window.dispatchEvent(new Event("sat:study-usage"));
      inFlight.current = null;
      sending.current = false;
      setBusy(false);
    }
  };
  return {
    context,
    chooseContext,
    questionId,
    chooseQuestion,
    messages,
    draft,
    setDraft,
    busy,
    error,
    clear,
    send,
  };
}
