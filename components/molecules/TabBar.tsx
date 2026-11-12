"use client";

type TabOption<T extends string> = { id: T; label: string };

/** Accessible shared navigation for page tabs and filter buttons. */
export function TabBar<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  mode = "filter",
  className = "tab-row",
}: {
  items: readonly TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  mode?: "tab" | "filter";
  className?: string;
}) {
  const isTab = mode === "tab";
  return (
    <div className={className} role={isTab ? "tablist" : "group"} aria-label={ariaLabel}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role={isTab ? "tab" : undefined}
          aria-selected={isTab ? item.id === value : undefined}
          aria-pressed={isTab ? undefined : item.id === value}
          className={`filter-btn ${item.id === value ? "selected" : ""}`}
          onClick={() => onChange(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
