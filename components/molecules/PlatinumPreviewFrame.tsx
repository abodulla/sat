import type { ReactNode } from "react";
import { Layers } from "lucide-react";
import styles from "@/components/templates/PlatinumLanding.module.css";

export function PlatinumPreviewFrame({ title, description, label = "Interactive preview", footer, children }: {
  title: string;
  description: string;
  label?: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={styles.stage} data-platinum-surface="card" aria-label={title}>
      <div className={styles.stageInner}>
        <div className={styles.windowBar}>
          <span className={styles.windowTitle}><Layers size={17} aria-hidden="true"/> SAT Studio</span>
          <span>{label}</span>
          <span className={styles.windowDots} aria-hidden="true"><i/><i/><i/></span>
        </div>
        <div className={styles.preview}>
          <h2>{title}</h2>
          <p>{description}</p>
          {children}
        </div>
        {footer && <div className={styles.previewFoot}>{footer}</div>}
      </div>
    </section>
  );
}
