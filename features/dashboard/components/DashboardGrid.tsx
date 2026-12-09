import type { ReactNode } from "react";

export function DashboardGrid({
  columns,
  className,
  label,
  children,
}: {
  columns: "split" | "halves" | "three" | "four";
  className?: string;
  label?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={className ? `dashboard-grid ${className}` : "dashboard-grid"}
      data-columns={columns}
      role={label ? "group" : undefined}
      aria-label={label}
    >
      {children}
    </div>
  );
}
