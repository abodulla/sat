import type { ReactNode } from "react";

export type ShowcaseMetricProps = {
  icon: ReactNode;
  label: string;
  value: string;
  description: string;
};

/** Reusable informational tile: no fabricated score or user count. */
export function ShowcaseMetric({
  icon,
  label,
  value,
  description,
}: ShowcaseMetricProps) {
  return (
    <article className="showcase-metric">
      <div className="showcase-metric__top">
        <span>{label}</span>
        <span className="showcase-metric__icon" aria-hidden="true">{icon}</span>
      </div>
      <strong>{value}</strong>
      <p>{description}</p>
    </article>
  );
}
