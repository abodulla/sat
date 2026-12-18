"use client";
import type {ReactNode} from "react";
export function DashboardStat({icon,label,value,detail,tone="neutral"}:{
  icon:ReactNode;label:string;value:string|number;detail:string;
  tone?:"neutral"|"lime"|"blue"|"violet"|"amber";
}){
  return <article className={`dash-stat dash-stat--${tone}`}>
    <div className="dash-stat__top">
      <span className="dash-stat__label">{label}</span>
      <span className="dash-stat__icon" aria-hidden="true">{icon}</span>
    </div>
    <strong className="dash-stat__number">{value}</strong>
    <p>{detail}</p>
  </article>;
}
