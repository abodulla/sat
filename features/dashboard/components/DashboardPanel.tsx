import { useId, type ReactNode } from "react";

export function DashboardPanel({
  title,
  detail,
  action,
  children,
  className = "",
}: {
  title: string;
  detail?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const headingId = useId();

  return (
    <section className={`dash-panel ${className}`} aria-labelledby={headingId}>
      <div className="dash-panel__head">
        <div>
          <h3 id={headingId}>{title}</h3>
          {detail && <p>{detail}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
