"use client";
import { TutorPanel } from "@/features/academy/TutorPanel";

import type { StudioViewProps } from "../useStudioController";
export function TutorView({
  data,
  tutorQuestion,
}: Pick<StudioViewProps, "data" | "tutorQuestion">) {
  return <TutorPanel data={data} initialQuestion={tutorQuestion} />;
}
