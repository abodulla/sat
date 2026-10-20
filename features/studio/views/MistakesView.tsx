"use client";
import { MistakePanel } from "@/features/academy/MistakePanel";

import type { StudioViewProps } from "../useStudioController";
export function MistakesView({
  data,
  focusPractice,
  setTutorQuestion,
  navigate,
}: Pick<
  StudioViewProps,
  "data" | "focusPractice" | "setTutorQuestion" | "navigate"
>) {
  return (
    <MistakePanel
      data={data}
      onFocus={focusPractice}
      onTutor={(id) => {
        setTutorQuestion(id);
        navigate("tutor");
      }}
    />
  );
}
