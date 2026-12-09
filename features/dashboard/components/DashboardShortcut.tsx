import { ArrowRight, type LucideIcon } from "lucide-react";

export function DashboardShortcut({
  icon: Icon,
  label,
  detail,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  detail?: string;
  onClick: () => void;
}) {
  return (
    <button type="button" className="dashboard-shortcut" onClick={onClick}>
      <span className="dashboard-shortcut__icon">
        <Icon size={19} aria-hidden="true" />
      </span>
      <span>
        <strong>{label}</strong>
        {detail && <small>{detail}</small>}
      </span>
      <ArrowRight size={16} aria-hidden="true" />
    </button>
  );
}
