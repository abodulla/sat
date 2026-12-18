"use client";
import type {ReactNode} from "react";
type Tone="student"|"instructor"|"admin";
export function DashboardHeader({tone,eyebrow,title,description,actions,aside}:{
  tone:Tone;eyebrow:string;title:string;description:string;
  actions?:ReactNode;aside?:ReactNode;
}){
  return <section className={`dash-header dash-header--${tone}`} aria-label={title}>
    <div className="dash-header__content">
      <span className="dash-eyebrow"><span className="dash-spark" aria-hidden="true"/> {eyebrow}</span>
      <h2>{title}</h2>
      <p>{description}</p>
      {actions&&<div className="dash-header__actions">{actions}</div>}
    </div>
    {aside&&<div className="dash-header__aside">{aside}</div>}
    <span className="dash-header__halo" aria-hidden="true"/>
  </section>;
}
