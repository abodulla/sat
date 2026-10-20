"use client";
import { InsightsPanel } from "@/features/academy/InsightsPanel";

import type { StudioViewProps } from "../useStudioController";
export function InsightsView({
  data,
  focusPractice,
}: Pick<StudioViewProps, "data" | "focusPractice">) {
  return <InsightsPanel data={data} onFocus={focusPractice} />;
}
