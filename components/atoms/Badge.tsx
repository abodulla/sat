import type { ReactNode } from "react";

export type BadgeTone = "blue" | "lime" | "amber" | "rose" | "violet" | "slate";

export function Badge({
  tone = "blue",
  children,
  icon,
}: {
  tone?: BadgeTone;
  children: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <span
      className={`tag tag--${tone}`}
      style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
    >
      {icon && (
        <span className="tag-icon" aria-hidden="true">
          {icon}
        </span>
      )}
      {children}
    </span>
  );
}
