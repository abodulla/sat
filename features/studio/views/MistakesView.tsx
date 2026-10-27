"use client";
import { MistakePanel } from "@/features/academy/MistakePanel";
import { MasteryPanel } from "@/features/academy/MasteryPanel";
import { RecoveryPanel } from "@/features/academy/RecoveryPanel";

import type { StudioViewProps } from "../useStudioController";
export function MistakesView({
  data,
  focusPractice,
  openTutor,
  saveBookmark,
  tagMistake,
}: Pick<
  StudioViewProps,
  "data" | "focusPractice" | "openTutor" | "saveBookmark" | "tagMistake"
>) {
  return (
    <>
    <MasteryPanel data={data} onFocus={focusPractice} />
    <RecoveryPanel data={data} onFocus={focusPractice} />
    <MistakePanel
      data={data}
      onFocus={focusPractice}
      onTutor={(id) => openTutor("study", id)}
      onBookmark={saveBookmark}
      onTag={tagMistake}
    />
    </>
  );
}
