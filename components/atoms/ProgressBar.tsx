export function ProgressBar({
  value,
  max = 100,
  label,
  tone = "accent",
}: {
  value: number;
  max?: number;
  label?: string;
  tone?: "accent" | "lime" | "amber" | "rose";
}) {
  const percent =
    max > 0 ? Math.min(100, Math.max(0, Math.round((value / max) * 100))) : 0;
  return (
    <div
      className={`hybrid-progress-wrap tone-${tone}`}
      style={{ width: "100%" }}
    >
      {label && (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: "0.82rem",
            marginBottom: 4,
          }}
        >
          <span>{label}</span>
          <strong>{percent}%</strong>
        </div>
      )}
      <progress
        max={max}
        value={value}
        aria-label={label ?? `${percent}% completed`}
        style={{ width: "100%", height: 7, borderRadius: 999 }}
      />
    </div>
  );
}
