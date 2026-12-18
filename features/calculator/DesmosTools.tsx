"use client";

import { ExternalLink } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./DesmosTools.module.css";

const apiKey = process.env.NEXT_PUBLIC_DESMOS_API_KEY?.trim();
const tools = ["graphing", "scientific"] as const;
type Tool = (typeof tools)[number];
const titles = { graphing: "Desmos graphing", scientific: "Desmos scientific" };

function ExternalCalculator({ tool }: { tool: Tool }) {
  return (
    <a
      href={`https://www.desmos.com/testing/collegeboard/${tool}?lang=en`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={titles[tool] + " (opens in a new tab)"}
    >
      {titles[tool]} <ExternalLink size={14} aria-hidden="true" />
    </a>
  );
}

// Only the tool type and the public API key enter the isolated document.
// Never inject a question, an account identifier or a saved answer.
function calculatorDocument(tool: Tool, key: string) {
  const constructor =
    tool === "graphing" ? "GraphingCalculator" : "ScientificCalculator";
  const settings =
    tool === "graphing"
      ? {
          language: "en",
          images: false,
          folders: false,
          notes: false,
          defaultLogModeRegressions: true,
        }
      : { language: "en" };
  return `<!doctype html><html lang="en"><head>
    <meta charset="utf-8"><meta name="referrer" content="origin">
    <style>html,body,#calculator{margin:0;height:100%;width:100%;overflow:hidden}</style>
    </head><body><div id="calculator"></div><script>
    const notify = status => parent.postMessage("sat-calculator:" + status, "*");
    const script = document.createElement("script");
    script.src = "https://www.desmos.com/api/v1.13/calculator.js?apiKey=${encodeURIComponent(key)}";
    script.onerror = () => notify("error");
    script.onload = () => {
      try {
        const calculator = Desmos.${constructor}(document.getElementById("calculator"), ${JSON.stringify(settings)});
        window.addEventListener("pagehide", () => calculator.destroy(), { once: true });
        notify("ready");
      } catch { notify("error"); }
    };
    document.head.appendChild(script);
    document.addEventListener("keydown", e => {
      if (e.key === "Escape" && !e.defaultPrevented) notify("escape");
    });
    </script></body></html>`;
}

function CalculatorFrame({
  tool,
  publicKey,
  onEscape,
}: {
  tool: Tool;
  publicKey: string;
  onEscape?: () => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [attempt, retry] = useState(0);
  const escape = useRef(onEscape);
  useEffect(() => {
    escape.current = onEscape;
  }, [onEscape]);
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const timer = window.setTimeout(() => setStatus("error"), 15000);
    function receive(event: MessageEvent) {
      if (
        event.source !== frame.current?.contentWindow ||
        event.origin !== "null"
      )
        return;
      if (event.data === "sat-calculator:escape" && el?.getClientRects().length)
        escape.current?.();
      if (
        event.data !== "sat-calculator:ready" &&
        event.data !== "sat-calculator:error"
      )
        return;
      window.clearTimeout(timer);
      setStatus(event.data === "sat-calculator:ready" ? "ready" : "error");
    }
    window.addEventListener("message", receive);
    el.srcdoc = calculatorDocument(tool, publicKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("message", receive);
    };
  }, [tool, publicKey, attempt]);

  if (status === "error") {
    return (
      <div className={styles.fallback}>
        <p role="status">
          Desmos couldn’t load. Use the offline calculator or open Desmos in a
          new tab.
        </p>
        <button
          type="button"
          className="btn secondary small"
          onClick={() => {
            setStatus("loading");
            retry((n) => n + 1);
          }}
        >
          Try again
        </button>
        <ExternalCalculator tool={tool} />
      </div>
    );
  }
  return (
    <>
      {status === "loading" && <p role="status">Loading {titles[tool]}…</p>}
      <iframe
        className={styles.frame}
        ref={frame}
        title={titles[tool] + " calculator"}
        sandbox="allow-scripts"
        referrerPolicy="origin"
      />
    </>
  );
}

export function DesmosTools({
  children,
  active = true,
  onEscape,
}: {
  children: ReactNode;
  active?: boolean;
  onEscape?: () => void;
}) {
  const [mode, select] = useState<Tool | "offline">(
    apiKey ? "graphing" : "offline",
  );
  const [opened, setOpened] = useState<Tool[]>([]);
  useEffect(() => {
    if (active && mode !== "offline" && !opened.includes(mode))
      setOpened([...opened, mode]);
  }, [active, mode, opened]);
  return (
    <div className={styles.panel}>
      <div
        className={styles.choices}
        role="group"
        aria-label="Calculator options"
      >
        {apiKey ? (
          <>
            {tools.map((tool) => (
              <button
                type="button"
                key={tool}
                aria-pressed={mode === tool}
                onClick={() => select(tool)}
              >
                {titles[tool]}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={mode === "offline"}
              onClick={() => select("offline")}
            >
              Offline calculator
            </button>
          </>
        ) : (
          tools.map((tool) => <ExternalCalculator key={tool} tool={tool} />)
        )}
      </div>
      {apiKey &&
        opened.map((tool) => (
          <div key={tool} hidden={mode !== tool}>
            <CalculatorFrame
              publicKey={apiKey}
              tool={tool}
              onEscape={onEscape}
            />
          </div>
        ))}
      <div hidden={mode !== "offline"}>
        {!apiKey && (
          <p className={styles.notice}>
            Desmos opens in a new tab. The calculator below works offline.
          </p>
        )}
        {children}
      </div>
    </div>
  );
}
