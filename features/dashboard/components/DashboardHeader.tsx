import type { ReactNode } from "react";

export function DashboardHeader({
  title,
  context,
  description,
  actions,
}: {
  title: string;
  context?: ReactNode;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="dashboard-heading">
      <div>
        {context && <div className="dashboard-heading__context">{context}</div>}
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="dashboard-heading__actions">{actions}</div>}
    </header>
  );
}
