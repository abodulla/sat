import { TrendingUp } from "lucide-react";

export function Metric({
  title,
  value,
  foot,
  Icon,
  color = "",
}: {
  title: string;
  value: string;
  foot: string;
  Icon: typeof TrendingUp;
  color?: string;
}) {
  return (
    <article className="card stat">
      <div className={`stat-icon ${color}`}>
        <Icon />
      </div>
      <div className="stat-label">{title}</div>
      <div className="stat-number">{value}</div>
      <div className="stat-note">{foot}</div>
    </article>
  );
}
