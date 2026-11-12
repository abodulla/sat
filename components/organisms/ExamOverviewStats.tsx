import { BookOpen, ChartColumn, Clock3 } from "lucide-react";
import { Metric } from "@/components/molecules/MetricCard";

/** Domain-focused organism built entirely from shared metric molecules. */
export function ExamOverviewStats({
  sessions,
  accuracy,
  timedExams,
  hasActive,
}: {
  sessions: number;
  accuracy: number | null;
  timedExams: number;
  hasActive: boolean;
}) {
  return (
    <div
      className="grid"
      style={{ gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))" }}
    >
      <Metric
        title="Section practices"
        value={String(sessions)}
        foot="Saved section drills only"
        Icon={BookOpen}
      />
      <Metric
        title="Observed accuracy"
        value={accuracy === null ? "—" : `${accuracy}%`}
        foot="Drills + recent timed sections · not a predicted score"
        Icon={ChartColumn}
      />
      <Metric
        title="Recent timed exams"
        value={String(timedExams)}
        foot={hasActive ? "One session in progress" : "No active exam"}
        Icon={Clock3}
      />
    </div>
  );
}
