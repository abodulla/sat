"use client";
import { DailyPlanPanel } from "@/features/academy/DailyPlanPanel";

import type { StudioViewProps } from "../useStudioController";
export function DailyView({
  data,
  addTask,
  focusPractice,
}: Pick<StudioViewProps, "data" | "addTask" | "focusPractice">) {
  return (
    <DailyPlanPanel data={data} onAddTask={addTask} onFocus={focusPractice} />
  );
}
