"use client";
import { ArrowRight, BookOpen, ClipboardList, GraduationCap } from "lucide-react";
import { RoleDashboardHero } from "@/components/molecules/RoleDashboardHero";
import { RoleDashboardStat } from "@/components/molecules/RoleDashboardStat";
import { DashboardView } from "./DashboardView";
import type { StudioViewProps } from "../useStudioController";
export function StudentOverview(props:StudioViewProps) {
  const {data,navigate,tests,completed,total}=props;
  return <div className="role-dashboard role-dashboard-student">
    <RoleDashboardHero eyebrow="STUDENT / DIGITAL SAT"
      title={`Welcome back, ${data.name || "student"}`}
      description="Your SAT preparation, results and study priorities, based on your saved progress.">
      <button type="button" className="btn primary" onClick={()=>navigate("practice")}>
        <BookOpen size={17}/> Start practice <ArrowRight size={16}/>
      </button>
      <button type="button" className="btn secondary" onClick={()=>navigate("exams")}>
        <GraduationCap size={17}/> SAT exams
      </button>
    </RoleDashboardHero>
    <div className="role-stat-grid">
      <RoleDashboardStat label="Saved SAT tests" value={tests.length}
        detail={total===null?"Log a test to see your score":`Latest score: ${total}`}
        icon={<GraduationCap size={20}/>}/>
      <RoleDashboardStat label="Practice sessions" value={data.practices.length}
        detail="Sessions saved in your workspace" icon={<BookOpen size={20}/>}/>
      <RoleDashboardStat label="Study tasks finished" value={`${completed}/${data.tasks.length}`}
        detail="From your personal plan" icon={<ClipboardList size={20}/>}/>
    </div>
    <DashboardView {...props}/>
  </div>;
}
