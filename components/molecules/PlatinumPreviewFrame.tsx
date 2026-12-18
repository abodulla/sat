import {useLanguage} from "@/features/studio/Language";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/atoms/HybridBrand";
import styles from "@/components/templates/PlatinumLanding.module.css";

export function PlatinumPreviewFrame({ title, description, label = "Interactive preview", footer, children }: {
  title: string;
  description: string;
  label?: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const {t: ui}=useLanguage();
  return (
    <section className={styles.stage} data-platinum-surface="card" aria-label={title}>
      <div className={styles.stageInner}>
        <div className={styles.windowBar}>
          <span className={styles.windowTitle}><BrandMark size={19} /> SAT Studio</span>
          <span>{ui(label)}</span>
          <span className={styles.windowDots} aria-hidden="true"><i/><i/><i/></span>
        </div>
        <div className={styles.preview}>
          <h2>{title}</h2>
          <p>{ui(description)}</p>
          {children}
        </div>
        {footer && <div className={styles.previewFoot}>{footer}</div>}
      </div>
    </section>
  );
}
