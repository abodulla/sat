"use client";
import type {ReactNode} from "react";
export function DashboardPanel({title,detail,action,children,className=""}:{
  title:string;detail?:string;action?:ReactNode;children:ReactNode;className?:string;
}){
  return <section className={`dash-panel ${className}`}>
    <div className="dash-panel__head">
      <div><h3>{title}</h3>{detail&&<p>{detail}</p>}</div>
      {action}
    </div>
    {children}
  </section>;
}
