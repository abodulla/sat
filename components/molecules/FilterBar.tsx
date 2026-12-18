"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { Search, X } from "lucide-react";

export type FilterOption<T extends string> = {
  id: T;
  label: string;
  count?: number;
};

export function FilterBar<T extends string>({
  query,
  onQueryChange,
  filter,
  onFilterChange,
  options,
  placeholder = "Search...",
}: {
  query: string;
  onQueryChange: (query: string) => void;
  filter: T;
  onFilterChange: (filter: T) => void;
  options: readonly FilterOption<T>[];
  placeholder?: string;
}) {
  const { t: ui } = useInterfaceLanguage();
  return (
    <div
      className="filter-bar"
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 10,
        alignItems: "center",
        marginBottom: 16,
      }}
    >
      <div
        className="search-wrap"
        style={{ position: "relative", flex: "1 1 240px", minWidth: 200 }}
      >
        <Search
          size={15}
          style={{
            position: "absolute",
            left: 12,
            top: "50%",
            transform: "translateY(-50%)",
            color: "var(--muted)",
            pointerEvents: "none",
          }}
        />
        <input
          type="text"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={placeholder}
          style={{
            width: "100%",
            paddingLeft: 34,
            paddingRight: query ? 30 : 12,
          }}
        />
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange("")}
            aria-label={ui("Clear search")}
            style={{
              position: "absolute",
              right: 8,
              top: "50%",
              transform: "translateY(-50%)",
              background: "none",
              border: "none",
              cursor: "pointer",
              color: "var(--muted)",
            }}
          >
            <X size={14} />
          </button>
        )}
      </div>
      <div
        className="filter-options"
        role="group"
        aria-label={ui("Filters")}
        style={{ display: "flex", gap: 6, flexWrap: "wrap" }}
      >
        {options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            className={`btn small ${filter === opt.id ? "primary" : "secondary"}`}
            aria-pressed={filter === opt.id}
            onClick={() => onFilterChange(opt.id)}
          >
            {opt.label}
            {typeof opt.count === "number" && (
              <span style={{ marginLeft: 5, opacity: 0.75, fontSize: "0.8em" }}>
                ({opt.count})
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
