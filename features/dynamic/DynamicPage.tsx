"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Page } from "@/features/studio/model";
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
  children: ReactNode;
};

export function DynamicPage({
  active,
  page,
  data,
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
      <DynamicPageContext.Provider value={active}>
        {children}
      </DynamicPageContext.Provider>
    </div>
  );
}
