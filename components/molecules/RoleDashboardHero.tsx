import type { ReactNode } from "react";
export function RoleDashboardHero({eyebrow,title,description,children}:{
  eyebrow:string;title:string;description:string;children?:ReactNode;
}) {
  return <section className="role-hero">
    <div className="role-hero-copy">
      <span className="role-hero-eyebrow">{eyebrow}</span>
      <h2>{title}</h2>
      <p>{description}</p>
    </div>
    {children&&<div className="role-hero-actions">{children}</div>}
  </section>;
}
