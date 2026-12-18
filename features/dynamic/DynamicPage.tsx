"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { createContext, useContext, type ReactNode } from "react";
import { ArrowUpRight, FileCheck2 } from "lucide-react";
import type { Page } from "@/features/studio/model";
import { localDateKey } from "@/lib/domain/study";
import type { Data } from "@/lib/core";
import "./dynamic-pages.css";

const DynamicPageContext = createContext(false);

export function useDynamicPage() {
  return useContext(DynamicPageContext);
}

type Props = {
  active: boolean;
  page: Page;
  data: Pick<Data, "activeExam">;
  navigate: (page: Page) => void;
  accountName?: string | null;
  children: ReactNode;
};

function OverviewHeading({
  accountName,
  resume,
  openExams,
}: {
  accountName?: string | null;
  resume: boolean;
  openExams: () => void;
}) {
  const { t: ui } = useInterfaceLanguage();
  const today = localDateKey();
  const date = new Date(today + "T12:00:00");
  const label = date.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  return (
    <header className="dynamic-overview-header">
      <div>
        <time dateTime={today}>{label}</time>
        <h2>{ui("Study overview")}</h2>
        {accountName && <p>{accountName}</p>}
      </div>
      <button
        type="button"
        className="btn primary dynamic-overview-exam"
        onClick={openExams}
      >
        <FileCheck2 size={17} aria-hidden="true" />
        {resume ? ui("Resume exam") : ui("Open SAT exams")}
        <ArrowUpRight size={15} aria-hidden="true" />
      </button>
    </header>
  );
}

export function DynamicPage({
  active,
  page,
  data,
  navigate,
  accountName,
  children,
}: Props) {
  const takingExam = page === "exams" && Boolean(data.activeExam);
  const layout = active ? page : undefined;

  // Keep the academic subtree in the same reconciliation slot when presentation changes.
  // Drills, open classroom views, and form drafts live in that subtree.
  return (
    <div
      className="dynamic-page"
      data-dynamic-page={layout}
      data-dynamic-exam={takingExam || undefined}
    >
      {active && page === "dashboard" && (
        <OverviewHeading
          accountName={accountName}
          resume={Boolean(data.activeExam)}
          openExams={() => navigate("exams")}
        />
      )}
      <DynamicPageContext.Provider value={active}>
        {children}
      </DynamicPageContext.Provider>
    </div>
  );
}
