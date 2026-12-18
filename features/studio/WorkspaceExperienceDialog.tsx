"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useEffect, useRef, useState } from "react";
import { WorkspaceExperiencePicker } from "./WorkspaceExperiencePicker";
import type { WorkspaceExperience } from "@/lib/domain/workspace-experience";
import styles from "./WorkspaceExperienceDialog.module.css";

type Props = {
  value: WorkspaceExperience;
  busy: boolean;
  error: string;
  dark: boolean;
  onApply: (value: WorkspaceExperience) => Promise<void>;
  onDismiss: () => void;
};

export function WorkspaceExperienceDialog({ value, busy, error, dark, onApply, onDismiss }: Props) {
  const { t: ui } = useInterfaceLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(value);
  const [submitted, setSubmitted] = useState<WorkspaceExperience | null>(null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    if (submitted !== null && !busy && submitted === value) onDismiss();
  }, [busy, onDismiss, submitted, value]);

  return (
    <dialog ref={dialog} className={styles.dialog} data-dark={dark} aria-labelledby="workspace-experience-title"
      onCancel={event => { event.preventDefault(); if (!busy) onDismiss(); }}>
      <form onSubmit={event => {
        event.preventDefault();
        if (!busy && draft !== value) {
          setSubmitted(draft);
          void onApply(draft);
        }
      }}>
        <h2 id="workspace-experience-title">{ui("Switch workspace")}</h2>
        <p>{ui("Choose how your student workspace looks and feels. Your studies stay with your account.")}</p>
        <WorkspaceExperiencePicker value={draft} onChange={setDraft} disabled={busy}
          dark={dark} name="quick-workspace-experience" />
        {submitted !== null && error && <p className={styles.error} role="alert">{error}</p>}
        <div className={styles.actions}>
          <button className="btn secondary" type="button" disabled={busy} onClick={onDismiss}>{ui("Cancel")}</button>
          <button className="btn primary" type="submit" disabled={busy || draft === value}>
            {busy ? ui("Saving…") : ui("Apply workspace")}
          </button>
        </div>
      </form>
    </dialog>
  );
}
