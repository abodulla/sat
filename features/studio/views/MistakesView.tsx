"use client";
import { MistakePanel } from "@/features/academy/MistakePanel";

import type { StudioViewProps } from "../useStudioController";
export function MistakesView({
  data,
  focusPractice,
  openTutor,
  saveBookmark,
}: Pick<
  StudioViewProps,
  "data" | "focusPractice" | "openTutor" | "saveBookmark"
>) {
  return (
    <MistakePanel
      data={data}
      onFocus={focusPractice}
      onTutor={(id) => openTutor("study", id)}
      onBookmark={saveBookmark}
    />
  );
}
