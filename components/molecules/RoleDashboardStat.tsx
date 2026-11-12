import type { ReactNode } from "react";
export function RoleDashboardStat({label,value,detail,icon}:{
  label:string;value:string|number;detail:string;icon:ReactNode;
}) {
  return <article className="role-stat card">
    <div className="role-stat-heading"><span>{label}</span><span className="role-stat-icon">{icon}</span></div>
    <strong>{value}</strong><p>{detail}</p>
  </article>;
}
