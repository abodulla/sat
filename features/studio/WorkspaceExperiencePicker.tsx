"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { BrandMark } from "@/components/atoms/HybridBrand";
import { createContext, useContext, useId } from "react";
import {
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  LayoutGrid,
} from "lucide-react";
import type { WorkspaceExperience } from "@/lib/domain/workspace-experience";
import styles from "./WorkspaceExperiencePicker.module.css";

export const WorkspaceEligibility = createContext<
  Record<WorkspaceExperience, boolean>
>({ ai: true, dynamic: true });
const experiences = [
  {
    id: "ai",
    name: "AI Workspace",
    description:
      "Your study dashboard with a next-focus panel and grouped navigation.",
  },
  {
    id: "dynamic",
    name: "Dynamic Workspace",
    description:
      "Section-based navigation with compact lists and task-focused layouts.",
  },
] as const satisfies ReadonlyArray<{
  id: WorkspaceExperience;
  name: string;
  description: string;
}>;

type Props = {
  value: WorkspaceExperience;
  onChange: (value: WorkspaceExperience) => void;
  disabled?: boolean;
  dark?: boolean;
  name?: string;
};

function ExperiencePreview({
  experience,
}: {
  experience: WorkspaceExperience;
}) {
  const { t: ui } = useInterfaceLanguage();
  const dynamic = experience === "dynamic";
  return (
    <span
      className={styles.preview}
      data-layout={experience}
      aria-hidden="true"
    >
      <span className={styles.previewNav}>
        <span className={styles.previewBrand}>
          <BrandMark size={9} /> SAT Studio
        </span>
        {dynamic ? (
          <span className={styles.previewTabs}>
            <b>{ui("Study")}</b>
            <span>{ui("Plan")}</span>
          </span>
        ) : (
          <span className={styles.previewNavLabel}>{ui("Workspace")}</span>
        )}
        <span className={styles.previewSelected}>
          <LayoutGrid /> {ui("Overview")}
        </span>
        <span className={styles.previewLink}>{ui("SAT Exams")}</span>
        <span className={styles.previewLink}>{ui("Practice")}</span>
      </span>
      <span className={styles.previewMain}>
        <span className={styles.previewBar}>
          <span>{dynamic ? ui("Preview · Study") : ui("Preview · Overview")}</span>
          <span className={styles.previewAvatar} />
        </span>
        {dynamic ? (
          <span className={styles.previewLedger}>
            <span className={styles.previewLedgerHeading}>
              <strong className={styles.previewTitle}>{ui("Study overview")}</strong>
              <span className={styles.previewExamLink}>{ui("Open SAT exams")}</span>
            </span>
            <span className={styles.previewLedgerRow}>
              <BookOpen /> {ui("Take a practice test")} <ArrowUpRight />
            </span>
            <span className={styles.previewLedgerRow}>
              <CalendarDays /> {ui("Continue study plan")} <ArrowUpRight />
            </span>
            <span className={styles.previewLedgerRow}>
              <LayoutGrid /> {ui("Continue learning")} <ArrowUpRight />
            </span>
          </span>
        ) : (
          <span className={styles.previewDashboard}>
            <span className={styles.previewFocus}>
              <span>
                <strong>{ui("Your next focus")}</strong>
                <span className={styles.previewCta}>
                  {ui("Open practice")} <ChevronRight />
                </span>
              </span>
              <span className={styles.previewRing} />
            </span>
            <span className={styles.previewPanels}>
              <span>{ui("Today’s study plan")}</span>
              <span>{ui("Skill performance")}</span>
            </span>
          </span>
        )}
      </span>
    </span>
  );
}

export function WorkspaceExperiencePicker({
  value,
  onChange,
  disabled,
  dark,
  name,
}: Props) {
  const { t: ui } = useInterfaceLanguage();
  const id = useId();
  const eligible = useContext(WorkspaceEligibility);

  return (
    <fieldset
      className={styles.picker}
      disabled={disabled}
      data-preview-dark={dark}
    >
      <legend className={styles.srOnly}>{ui("Student workspace design")}</legend>
      {experiences.map((experience) => {
        const titleId = `${id}-${experience.id}-title`;
        const descriptionId = `${id}-${experience.id}-description`;
        return (
          <label key={experience.id} className={styles.option}>
            <input
              className={styles.srOnly}
              type="radio"
              name={name ?? id}
              value={experience.id}
              disabled={!eligible[experience.id]}
              checked={value === experience.id}
              aria-labelledby={titleId}
              aria-describedby={descriptionId}
              onChange={() => onChange(experience.id)}
            />
            <ExperiencePreview experience={experience.id} />
            <span className={styles.optionBody}>
              <span className={styles.optionHeading}>
                <strong id={titleId}>{ui(experience.name)}</strong>
                <span className={styles.indicator} aria-hidden="true">
                  <Check />
                </span>
              </span>
              <span className={styles.optionDescription} id={descriptionId}>
                {eligible[experience.id]
                  ? ui(experience.description)
                  : ui("Unavailable on your current plan.")}
              </span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
