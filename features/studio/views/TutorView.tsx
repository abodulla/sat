"use client";
import { TutorPanel } from "@/features/academy/TutorPanel";

import type { StudioViewProps } from "../useStudioController";
export function TutorView({
  data,
  tutorQuestion,
  tutorContext,
}: Pick<StudioViewProps, "data" | "tutorQuestion" | "tutorContext">) {
  return (
    <TutorPanel
      data={data}
      initialQuestion={tutorQuestion}
      initialContext={tutorContext}
    />
  );
}
