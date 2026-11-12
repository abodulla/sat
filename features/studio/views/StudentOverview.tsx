"use client";
import {DashboardView} from "./DashboardView";
import type {StudioViewProps} from "../useStudioController";
/** Reuse the original student SAT dashboard without the experimental role layout. */
export function StudentOverview(props:StudioViewProps) {
  return <DashboardView {...props}/>;
}
