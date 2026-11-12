"use client";
import {StudentDashboard} from "@/features/dashboard/StudentDashboard";
import type {StudioViewProps} from "../useStudioController";
/** Reuse the original student SAT dashboard without the experimental role layout. */
export function StudentOverview(props:StudioViewProps) {
  return <StudentDashboard {...props}/>;
}
