import type { LucideIcon } from "lucide-react";

export type PublicFeatureCardProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  label?: string;
};

/** A single source for recurring feature previews on the public homepage. */
export function PublicFeatureCard({
  icon: Icon,
  title,
  description,
  label,
}: PublicFeatureCardProps) {
  return (
    <article className="public-feature-card">
      <div className="public-feature-card__icon" aria-hidden="true">
        <Icon size={22} />
      </div>
      {label && <span className="public-feature-card__label">{label}</span>}
      <h3>{title}</h3>
      <p>{description}</p>
    </article>
  );
}
