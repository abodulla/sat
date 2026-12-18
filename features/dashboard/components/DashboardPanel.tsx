"use client";
import { useLanguage } from "@/features/studio/Language";
import type {ReactNode} from "react";
export function DashboardPanel({title,detail,action,children,className=""}:{
  title:string;detail?:string;action?:ReactNode;children:ReactNode;className?:string;
}){
  const { t: ui }=useLanguage();
  return <section className={`dash-panel ${className}`}>
    <div className="dash-panel__head">
      <div><h3>{ui(title)}</h3>{detail&&<p>{ui(detail)}</p>}</div>
      {action}
    </div>
    {children}
  </section>;
}
