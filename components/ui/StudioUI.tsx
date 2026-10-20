"use client";
import { ArrowRight, Sparkles, TrendingUp } from "lucide-react";
import type { ReactNode } from "react";
export function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark">S</span>
      <span>
        SAT<span className="brand-dot">.</span>STUDIO
      </span>
    </div>
  );
}
export function Toast({ message, error }: { message: string; error: boolean }) {
  return (
    <div role="status" className={`toast-react ${error ? "error" : ""}`}>
      {message}
    </div>
  );
}
export function SectionHeading({
  title,
  description,
  action,
}: {
  title: ReactNode;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="section-head">
      <div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}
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
export function Empty({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="empty-state">
      <Sparkles
        size={27}
        style={{ margin: "0 auto 10px", color: "var(--lime)" }}
      />
      <strong>{title}</strong>
      <p>{detail}</p>
    </div>
  );
}
export const buttonIcon = (Icon: typeof ArrowRight) => (
  <Icon className="button-icon" size={15} />
);
