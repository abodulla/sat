"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useState } from "react";
import {
  parseReportedSatBaseline,
  type ReportedSatBaseline,
} from "@/lib/domain/reported-sat-baseline";
import { localDateKey } from "@/lib/domain/study";

export function ScoreImport({
  onUse,
  disabled,
}: {
  onUse: (score: ReportedSatBaseline) => void;
  disabled?: boolean;
}) {
  const { t: ui } = useInterfaceLanguage();
  const [preview, setPreview] = useState<ReportedSatBaseline | null>(null);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  async function read(file: File) {
    setPreview(null);
    setError("");
    setReading(true);
    try {
      if (
        !/\.json$/i.test(file.name) ||
        (file.type && file.type !== "application/json") ||
        !file.size ||
        file.size > 2048
      )
        throw Error();
      const text = new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      );
      const score = parseReportedSatBaseline(JSON.parse(text), localDateKey());
      if (!score) throw Error();
      setPreview(score);
    } catch {
      setError(
        "Choose a valid SAT result JSON file up to 2 KB, or enter your scores below.",
      );
    } finally {
      setReading(false);
    }
  }
  return (
    <details
      className="setup-import"
      onToggle={(e) => {
        if (!e.currentTarget.open) {
          setPreview(null);
          setError("");
        }
      }}
    >
      <summary>{ui("Import one result from JSON")}</summary>
      <p>
        {ui("Processed in this tab. Only confirmed fields go into your form. Use this format, up to 2 KB.")}
      </p>
      <code>
        {'{"date":"2025-06-07","source":"Official SAT","rw":650,"math":700}'}
      </code>
      <label className="field">
        {ui("Score report JSON")}
        <input
          type="file"
          accept=".json,application/json"
          disabled={disabled || reading}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void read(file);
          }}
        />
      </label>
      {reading && <p role="status">{ui("Reading result…")}</p>}
      {error && <p role="alert">{error}</p>}
      {preview && (
        <div>
          <p role="status">
            {preview.source} · {preview.date} {ui("· Reading & Writing")}{" "}
            {preview.rw} {ui("· Math")} {preview.math}
          </p>
          <button
            type="button"
            className="btn secondary"
            disabled={disabled}
            onClick={() => {
              onUse(preview);
              setPreview(null);
            }}
          >
            {ui("Use these scores")}
          </button>
          <button
            type="button"
            className="btn ghost"
            onClick={() => setPreview(null)}
          >
            {ui("Discard")}
          </button>
        </div>
      )}
    </details>
  );
}
