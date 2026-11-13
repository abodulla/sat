"use client";
import { MistakePanel } from "@/features/academy/MistakePanel";
import { MasteryPanel } from "@/features/academy/MasteryPanel";
import { RecoveryPanel } from "@/features/academy/RecoveryPanel";

import type { StudioViewProps } from "../useStudioController";
export function MistakesView({
  data,
  focusPractice,
  openTutor,
  openAgentForMistake,
  openLessonForMistake,
  saveBookmark,
  tagMistake,
}: Pick<
  StudioViewProps,
  "data" | "focusPractice" | "openTutor" | "openAgentForMistake" | "openLessonForMistake" | "saveBookmark" | "tagMistake"
>) {
  return (
    <>
    <MasteryPanel data={data} onFocus={focusPractice} />
    <RecoveryPanel data={data} onFocus={focusPractice} />
    <MistakePanel
      data={data}
      onFocus={focusPractice}
      onTutor={(id) => openTutor("study", id)}
      onAgent={openAgentForMistake}
      onLesson={openLessonForMistake}
      onBookmark={saveBookmark}
      onTag={tagMistake}
    />
    </>
  );
}
